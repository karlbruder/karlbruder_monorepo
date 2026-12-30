import { useEffect, useState } from 'react';
import { FiArrowRight, FiFileText } from 'react-icons/fi';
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
  const [documents, setDocuments] = useState({ rules: null, visitorManual: null });
  // 'gone' hides a document the API no longer serves. 'retry' keeps it after a passing failure.
  const [openFailures, setOpenFailures] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicDocuments(applicationBaseUrl, controller.signal)
      .then((items) => {
        setDocuments(findMonomachiaDocuments(items));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [applicationBaseUrl]);

  const openDocument = async (key, document) => {
    // Opening the tab before the request keeps it tied to the click, so popup blockers allow it.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setOpenFailures((current) => ({ ...current, [key]: undefined }));
    try {
      const url = await fetchDocumentDownloadUrl(applicationBaseUrl, document.document_id);
      if (tab) {
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch (error) {
      tab?.close();
      // A 404 means staff made the document private or removed it after the page loaded.
      const failure = error?.status === 404 ? 'gone' : 'retry';
      setOpenFailures((current) => ({ ...current, [key]: failure }));
    }
  };

  const availableKeys = DOCUMENT_KEYS.filter((key) => documents[key] && openFailures[key] !== 'gone');
  if (availableKeys.length === 0) return null;

  return (
    <nav className="monomachia-documents" aria-label={copy.documentsLabel}>
      <span className="monomachia-documents-prompt">
        {copy.documentsPrompt} <FiArrowRight aria-hidden="true" />
      </span>
      <ul>
        {availableKeys.map((key) => {
          const name = copy[`${key}Document`];
          const document = documents[key];
          return (
            <li key={key}>
              <button
                type="button"
                className="monomachia-document"
                onClick={() => openDocument(key, document)}
                aria-label={`${name} (${copy.newTab})`}
              >
                <FiFileText aria-hidden="true" /> {name}
              </button>
              {openFailures[key] === 'retry' && (
                <small className="monomachia-document-error" role="alert">
                  {copy.documentRetry}
                </small>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default MonomachiaDocuments;
