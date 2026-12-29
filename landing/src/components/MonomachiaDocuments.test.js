import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MonomachiaDocuments from './MonomachiaDocuments';
import translations from './Translations';

const ptCopy = translations.pt.monomachia;
const baseUrl = 'https://app.karlbruder.com';

const rules = {
  document_id: 1,
  tournament_id: 3,
  tournament_name: 'Monomachia Karlbrüder 2027',
  title: 'Regulamento',
  purpose: 'rules',
};
const manual = { ...rules, document_id: 2, title: 'Manual do Visitante', purpose: null };

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

const listResponse = (items) => jsonResponse({ items, total: items.length, limit: 100, offset: 0 });

const originalOpen = window.open;

afterEach(() => {
  delete global.fetch;
  window.open = originalOpen;
});

test('shows loading text, then buttons for the public rules and visitor manual', async () => {
  global.fetch = jest.fn().mockResolvedValue(listResponse([rules, manual]));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  expect(screen.getAllByText('Carregando…')).toHaveLength(2);
  expect(await screen.findByRole('button', { name: 'Regulamento (abre em uma nova aba)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Manual do visitante (abre em uma nova aba)' })).toBeInTheDocument();
});

test('marks both documents unavailable when the list request fails', async () => {
  global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  expect(await screen.findAllByText('Indisponível no momento')).toHaveLength(2);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('marks only the missing document unavailable', async () => {
  global.fetch = jest.fn().mockResolvedValue(listResponse([rules]));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  expect(await screen.findByRole('button', { name: /regulamento/i })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Manual do visitanteIndisponível no momento');
});

test('opens the signed file URL in a new tab without an opener', async () => {
  const tab = { opener: 'page', location: { href: '' }, close: jest.fn() };
  window.open = jest.fn().mockReturnValue(tab);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(listResponse([rules, manual]))
    .mockResolvedValueOnce(jsonResponse({ download_url: 'https://files.example/rules.pdf' }));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  fireEvent.click(await screen.findByRole('button', { name: /regulamento/i }));

  expect(window.open).toHaveBeenCalledWith('', '_blank');
  await waitFor(() => expect(tab.location.href).toBe('https://files.example/rules.pdf'));
  expect(tab.opener).toBeNull();
  expect(global.fetch.mock.calls[1][0]).toBe(`${baseUrl}/api/tournament-documents/1/download-url`);
});

test('closes the new tab and shows unavailable when the document was made private', async () => {
  const tab = { opener: null, location: { href: '' }, close: jest.fn() };
  window.open = jest.fn().mockReturnValue(tab);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(listResponse([rules, manual]))
    .mockResolvedValueOnce(jsonResponse({ detail: 'Not found' }, 404));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  fireEvent.click(await screen.findByRole('button', { name: /manual do visitante/i }));

  await waitFor(() => expect(tab.close).toHaveBeenCalled());
  expect(screen.getByRole('status')).toHaveTextContent('Manual do visitanteIndisponível no momento');
  expect(screen.getByRole('button', { name: /regulamento/i })).toBeInTheDocument();
});

test('keeps the button and asks to retry when opening fails for a network reason', async () => {
  const tab = { opener: null, location: { href: '' }, close: jest.fn() };
  window.open = jest.fn().mockReturnValue(tab);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(listResponse([rules, manual]))
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(jsonResponse({ download_url: 'https://files.example/rules.pdf' }));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  const button = await screen.findByRole('button', { name: /regulamento/i });
  button.focus();
  fireEvent.click(button);

  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível abrir. Tente novamente.');
  expect(tab.close).toHaveBeenCalled();
  expect(document.activeElement).toBe(button);
  expect(screen.queryByText('Indisponível no momento')).not.toBeInTheDocument();

  fireEvent.click(button);

  await waitFor(() => expect(tab.location.href).toBe('https://files.example/rules.pdf'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('asks to retry when the server fails with an error other than 404', async () => {
  window.open = jest.fn().mockReturnValue({ opener: null, location: { href: '' }, close: jest.fn() });
  global.fetch = jest.fn()
    .mockResolvedValueOnce(listResponse([rules]))
    .mockResolvedValueOnce(jsonResponse({ detail: 'Unavailable' }, 503));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  fireEvent.click(await screen.findByRole('button', { name: /regulamento/i }));

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /regulamento/i })).toBeInTheDocument();
});

test('does not throw when the browser blocks the new tab', async () => {
  window.open = jest.fn().mockReturnValue(null);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(listResponse([rules]))
    .mockResolvedValueOnce(jsonResponse({ detail: 'Not found' }, 404));
  render(<MonomachiaDocuments applicationBaseUrl={baseUrl} copy={ptCopy} />);

  fireEvent.click(await screen.findByRole('button', { name: /regulamento/i }));

  await waitFor(() => expect(screen.getAllByText('Indisponível no momento')).toHaveLength(2));
});
