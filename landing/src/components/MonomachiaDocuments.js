import { useEffect, useState } from 'react';
import {
  fetchDocumentDownloadUrl,
  fetchPublicDocuments,
  findMonomachiaDocuments,
} from '../api/tournamentDocuments';

const DOCUMENT_KEYS = ['rules', 'visitorManual'];

/**
 * Lists the Monomachia rules and visitor manual that staff made public.
 * Each file opens through a fresh signed URL because those links expire.
 */
const MonomachiaDocuments = ({ applicationBaseUrl, copy }) => {
  const [status, setStatus] = useState('loading');
  const [documents, setDocuments] = useState({ rules: null, visitorManual: null });
  const [failedOpen, setFailedOpen] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicDocuments(applicationBaseUrl, controller.signal)
      .then((items) => {
        setDocuments(findMonomachiaDocuments(items));
        setStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('failed');
      });
    return () => controller.abort();
  }, [applicationBaseUrl]);

  const openDocument = async (key, document) => {
    // Opening the tab before the request keeps it tied to the click, so popup blockers allow it.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const url = await fetchDocumentDownloadUrl(applicationBaseUrl, document.document_id);
      if (tab) {
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch {
      tab?.close();
      setFailedOpen((current) => ({ ...current, [key]: true }));
    }
  };

  return (
    <nav className="monomachia-documents" aria-label={copy.documentsLabel}>
      <ul>
        {DOCUMENT_KEYS.map((key) => {
          const name = copy[`${key}Document`];
          const document = documents[key];
          if (status === 'loading') {
            return (
              <li key={key}>
                <span className="monomachia-document is-pending">
                  {name}
                  <small>{copy.documentLoading}</small>
                </span>
              </li>
            );
          }
          if (!document || failedOpen[key]) {
            return (
              <li key={key}>
                <span className="monomachia-document is-unavailable" role="status">
                  {name}
                  <small>{copy.documentUnavailable}</small>
                </span>
              </li>
            );
          }
          return (
            <li key={key}>
              <button
                type="button"
                className="monomachia-document"
                onClick={() => openDocument(key, document)}
                aria-label={`${name} (${copy.newTab})`}
              >
                {name} <span aria-hidden="true">↗</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default MonomachiaDocuments;
