import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { monomachiaSponsors } from './data/monomachiaSponsors';

const originalApplicationUrl = process.env.REACT_APP_APPLICATION_URL;

beforeEach(() => {
  localStorage.setItem('lang', 'pt');
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ items: [], total: 0, limit: 100, offset: 0 }),
  });
});

// The page loads documents after the first render. Waiting avoids updates after a test ends.
const documentsSettled = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

afterEach(() => {
  delete global.fetch;
  if (originalApplicationUrl === undefined) {
    delete process.env.REACT_APP_APPLICATION_URL;
  } else {
    process.env.REACT_APP_APPLICATION_URL = originalApplicationUrl;
  }
});

test('shows the championship page and links registration to the app, with no form on this site', async () => {
  delete process.env.REACT_APP_APPLICATION_URL;
  window.history.pushState({}, '', '/monomachia');
  render(<App />);
  await documentsSettled();

  expect(
    screen.getByRole('heading', { name: /monomachia/i })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Inscrições até 30 de dezembro, 16 e 17 de janeiro de 2027')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /ver o anúncio/i })).not.toBeInTheDocument();
  expect(within(screen.getByRole('navigation', { name: /navegação da página monomachia/i }))
    .queryByRole('link', { name: /chaves/i })).not.toBeInTheDocument();
  expect(screen.getAllByText(/são carlos, sp/i).length).toBeGreaterThan(0);
  for (const sponsor of [/manzini swordmaker/i, /canto do aço/i, /flèche brasil/i,
    /sparring gloves/i, /sigi forge/i, /spes historical fencing gear/i]) {
    expect(screen.getByRole('link', { name: sponsor })).toBeInTheDocument();
  }
  expect(screen.getByRole('link', { name: /golpe de estado/i }))
    .toHaveAttribute('href', 'https://www.instagram.com/_golpedeestado_');
  expect(screen.queryByRole('link', { name: /faits d'armes/i })).not.toBeInTheDocument();
  expect(monomachiaSponsors).toHaveLength(13);
  for (const sponsor of monomachiaSponsors) {
    expect(screen.getByRole('img', { name: `${sponsor.name} logo` }))
      .toHaveAttribute('src', sponsor.logo);
  }
  expect(screen.queryByRole('link', { name: /wukusi/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Inscreva-se no Monomachia' }))
    .toHaveAttribute('href', 'https://app.karlbruder.com/tournaments?lang=pt');
  expect(screen.getByText(/Social: R\$ 50 · Plena: R\$ 100 · Plus: R\$ 200/)).toBeInTheDocument();
  expect(screen.queryByRole('form')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /english/i }));
  expect(screen.getByText(/historical fencing championship/i)).toBeInTheDocument();
  expect(within(screen.getByRole('navigation', { name: /monomachia page navigation/i }))
    .queryByRole('link', { name: '' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Registration until December 30, January 16–17, 2027')).toBeInTheDocument();
  expect(screen.getByText(/Social: R\$ 50 · Full: R\$ 100 · Plus: R\$ 200/)).toBeInTheDocument();
  expect(screen.getByText(/term has echoed through history/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Register for Monomachia' }))
    .toHaveAttribute('href', 'https://app.karlbruder.com/tournaments?lang=en');

  fireEvent.click(screen.getByRole('button', { name: /português/i }));
  expect(screen.getByRole('link', { name: 'Inscreva-se no Monomachia' }))
    .toHaveAttribute('href', 'https://app.karlbruder.com/tournaments?lang=pt');
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
});

test('shows both Faits D\'Armes and Golpe de Estado as homepage partners', () => {
  window.history.pushState({}, '', '/');
  render(<App />);

  expect(screen.getByText('Inscrições até 30 de dezembro')).toBeInTheDocument();

  const banner = screen.getByRole('link', { name: /monomachia karlbrüder.*são carlos/i });
  expect(banner.querySelectorAll('.banner-sponsor-logo img')).toHaveLength(13);
  expect(banner.querySelector('a')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /faits d'armes/i })).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /wukusi/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /golpe de estado/i }))
    .toHaveAttribute('href', 'https://www.instagram.com/_golpedeestado_');
});

test('forwards registration to a locally configured application URL', async () => {
  process.env.REACT_APP_APPLICATION_URL = 'http://localhost:5173/';
  window.history.pushState({}, '', '/monomachia');
  render(<App />);
  await documentsSettled();

  expect(screen.getByRole('link', { name: 'Inscreva-se no Monomachia' }))
    .toHaveAttribute('href', 'http://localhost:5173/tournaments?lang=pt');
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
});

test('keeps the Monomachia page and registration usable when documents cannot load', async () => {
  delete process.env.REACT_APP_APPLICATION_URL;
  global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  window.history.pushState({}, '', '/monomachia');
  render(<App />);

  await documentsSettled();
  expect(screen.queryByRole('navigation', { name: /documentos/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Inscreva-se no Monomachia' }))
    .toHaveAttribute('href', 'https://app.karlbruder.com/tournaments?lang=pt');
  expect(global.fetch.mock.calls[0][0])
    .toBe('https://app.karlbruder.com/api/tournament-documents?limit=100&offset=0');
});
