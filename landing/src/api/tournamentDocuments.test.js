import {
  fetchDocumentDownloadUrl,
  fetchPublicDocuments,
  findMonomachiaDocuments,
} from './tournamentDocuments';

const doc = (overrides) => ({
  document_id: 1,
  tournament_id: 3,
  tournament_name: 'Monomachia Karlbrüder 2027',
  title: 'Regulamento',
  purpose: 'rules',
  ...overrides,
});

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

afterEach(() => {
  delete global.fetch;
});

describe('findMonomachiaDocuments', () => {
  test('picks the rules policy and the visitor manual of Monomachia 2027', () => {
    const rules = doc({ document_id: 1 });
    const manual = doc({ document_id: 2, purpose: null, title: 'Manual do Visitante' });
    const found = findMonomachiaDocuments([
      doc({ document_id: 9, purpose: 'cancellation_policy', title: 'Política de cancelamento' }),
      rules,
      manual,
    ]);

    expect(found).toEqual({ rules, visitorManual: manual });
  });

  test('finds the rules when the title includes the tournament name', () => {
    const rules = doc({ title: 'Regulamento do Torneio - Momonaquia 2027' });
    const manual = doc({ document_id: 2, purpose: null, title: 'Manual do Visitante' });

    expect(findMonomachiaDocuments([rules, manual])).toEqual({ rules, visitorManual: manual });
  });

  test('matches a rules title with leading whitespace and different case', () => {
    const rules = doc({ title: '  REGULAMENTO: Torneio 2027' });

    expect(findMonomachiaDocuments([rules]).rules).toBe(rules);
  });

  test('matches the regulamento fragment anywhere in a rules title', () => {
    const rules = doc({ title: 'Torneio 2027 — Regulamento técnico' });

    expect(findMonomachiaDocuments([rules]).rules).toBe(rules);
  });

  test('matches titles and tournament names regardless of case and accents', () => {
    const manual = doc({
      purpose: null,
      title: 'MANUAL DO VISITANTE – Monomachia',
      tournament_name: 'MONOMACHIA KARLBRUDER 2027',
    });

    expect(findMonomachiaDocuments([manual]).visitorManual).toBe(manual);
  });

  test('finds documents by title when the tournament name has no year', () => {
    const rules = doc({ tournament_name: 'Monomachia' });
    const manual = doc({ document_id: 2, tournament_name: 'Monomachia', purpose: null, title: 'Manual do Visitante' });
    expect(findMonomachiaDocuments([rules, manual, doc({ title: 'Mapa do local' })]))
      .toEqual({ rules, visitorManual: manual });
  });

  test('returns nothing when two tournaments could be Monomachia 2027', () => {
    const found = findMonomachiaDocuments([
      doc({ tournament_id: 3 }),
      doc({ document_id: 2, tournament_id: 7, purpose: null, title: 'Manual do visitante' }),
    ]);

    expect(found).toEqual({ rules: null, visitorManual: null });
  });

  test('takes the first matching manual in API order', () => {
    const first = doc({ document_id: 2, purpose: null, title: 'Manual do visitante' });
    const second = doc({ document_id: 5, purpose: null, title: 'Manual do visitante v2' });

    expect(findMonomachiaDocuments([first, second]).visitorManual).toBe(first);
  });
});

describe('fetchPublicDocuments', () => {
  test('follows offsets until it has read every document without sending credentials', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => doc({ document_id: index + 1 }));
    global.fetch = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ items: firstPage, total: 101, limit: 100, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [doc({ document_id: 101 })], total: 101, limit: 100, offset: 100 }));

    const items = await fetchPublicDocuments('http://localhost:5173/');

    expect(items).toHaveLength(101);
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:5173/api/tournament-documents?limit=100&offset=0',
      expect.objectContaining({ credentials: 'omit' }),
    );
    expect(global.fetch.mock.calls[1][0]).toBe('http://localhost:5173/api/tournament-documents?limit=100&offset=100');
  });

  test('stops when a page is empty before total is reached', async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ items: [], total: 5, limit: 100, offset: 0 }));

    await expect(fetchPublicDocuments('https://app.karlbruder.com')).resolves.toEqual([]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('rejects a failed or malformed list response', async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ detail: 'error' }, 500));
    await expect(fetchPublicDocuments('https://app.karlbruder.com')).rejects.toThrow();

    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ unexpected: true }));
    await expect(fetchPublicDocuments('https://app.karlbruder.com')).rejects.toThrow();
  });
});

describe('fetchDocumentDownloadUrl', () => {
  test('returns the signed URL of the current file', async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({
      download_url: 'https://files.example/rules.pdf',
      content_type: 'application/pdf',
      expires_in_seconds: 900,
    }));

    await expect(fetchDocumentDownloadUrl('https://app.karlbruder.com', 12))
      .resolves.toBe('https://files.example/rules.pdf');
    expect(global.fetch.mock.calls[0][0])
      .toBe('https://app.karlbruder.com/api/tournament-documents/12/download-url');
  });

  test('rejects with the HTTP status when the document is no longer public', async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ detail: 'Not found' }, 404));

    await expect(fetchDocumentDownloadUrl('https://app.karlbruder.com', 12))
      .rejects.toMatchObject({ status: 404 });
  });
});
