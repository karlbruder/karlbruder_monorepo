const PAGE_SIZE = 100;

async function readJson(response) {
  if (!response.ok) {
    const error = new Error(`Request failed with status ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

/**
 * Lists every public tournament document, following pages until `total` is read.
 * The API has no tournament filter, so the caller picks the documents it needs.
 */
export async function fetchPublicDocuments(applicationBaseUrl, signal) {
  const items = [];
  let total = Infinity;
  while (items.length < total) {
    const url = new URL('/api/tournament-documents', applicationBaseUrl);
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('offset', String(items.length));
    const page = await readJson(await fetch(url.href, { credentials: 'omit', signal }));
    if (!Array.isArray(page?.items) || typeof page.total !== 'number') {
      throw new Error('Unexpected document list response');
    }
    items.push(...page.items);
    total = page.total;
    // An empty page before reaching total would otherwise loop forever.
    if (page.items.length === 0) break;
  }
  return items;
}

/** Returns a short-lived signed URL for the current file of a public document. */
export async function fetchDocumentDownloadUrl(applicationBaseUrl, documentId) {
  const url = new URL(`/api/tournament-documents/${encodeURIComponent(documentId)}/download-url`, applicationBaseUrl);
  const body = await readJson(await fetch(url.href, { credentials: 'omit' }));
  if (typeof body?.download_url !== 'string' || !body.download_url) {
    throw new Error('Unexpected download response');
  }
  return body.download_url;
}

function normalize(text) {
  return (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Picks the Monomachia 2027 rules and visitor manual from the public document list.
 * Matching documents from more than one tournament are treated as ambiguous, so neither is
 * returned, as WEB-003 does for an edition it cannot identify.
 *
 * @example findMonomachiaDocuments(items) // { rules: {...} | null, visitorManual: {...} | null }
 */
export function findMonomachiaDocuments(items) {
  const isRules = (item) => item.purpose === 'rules';
  const isVisitorManual = (item) => item.purpose === null
    && normalize(item.title).includes('manual do visitante');
  const matches = items.filter((item) => {
    const tournament = normalize(item.tournament_name);
    return tournament.includes('monomachia') && tournament.includes('2027')
      && (isRules(item) || isVisitorManual(item));
  });

  if (new Set(matches.map((item) => item.tournament_id)).size > 1) {
    return { rules: null, visitorManual: null };
  }
  // The API orders by tournament start, tournament ID, then document ID, so the first wins.
  return {
    rules: matches.find(isRules) || null,
    visitorManual: matches.find(isVisitorManual) || null,
  };
}
