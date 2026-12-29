import { acceptanceEvidence } from "@/testing/acceptance-evidence";
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from '@supabase/supabase-js'
import AppRouter from '@/app/router'
import AppProvider from '@/app/provider'
import { supabase } from '@/lib/supabase-client'


vi.mock('@/lib/supabase-client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithOAuth: vi.fn(),
      signOut: vi.fn(),
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      verifyOtp: vi.fn(),
      resend: vi.fn(),
    },
  },
}))

function App() {
  return <AppProvider><AppRouter /></AppProvider>
}

function CurrentLocation() {
  const location = useLocation()
  return <output data-testid="current-location">{location.pathname}{location.search}</output>
}

const signedInSession = {
  access_token: 'test-token',
  user: { id: 'athlete-uuid', email: 'athlete@example.test', user_metadata: {} },
} as Session

const tournament = {
  id: 42,
  name: 'Monomachia Karlbrüder 2027',
  slug: 'monomachia-2027',
  starts_at: '2027-01-17T12:00:00Z',
  location: null,
  registration_opens_on: '2026-11-01',
  registration_closes_on: '2026-12-31',
  is_registration_closed: false,
  ...acceptanceEvidence,
  equipment_requirements: null,
}

let authStateListener: ((event: AuthChangeEvent, session: Session | null) => void) | undefined

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  window.localStorage.clear()
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  authStateListener = undefined
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null }, error: null })
  vi.mocked(supabase.auth.onAuthStateChange).mockImplementation((callback) => {
    authStateListener = callback
    return {
      data: { subscription: { unsubscribe: vi.fn() } },
    } as unknown as ReturnType<typeof supabase.auth.onAuthStateChange>
  })
  vi.mocked(supabase.auth.signUp).mockResolvedValue({
    data: { user: { id: 'new-user' } as Session['user'], session: null },
    error: null,
  })
  vi.mocked(supabase.auth.signInWithPassword).mockImplementation(async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    authStateListener?.('SIGNED_IN', signedInSession)
    return { data: { session: signedInSession, user: signedInSession.user }, error: null }
  })
  vi.mocked(supabase.auth.resetPasswordForEmail).mockResolvedValue({ data: {}, error: null })
  vi.mocked(supabase.auth.verifyOtp).mockImplementation(async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    authStateListener?.('SIGNED_IN', signedInSession)
    return { data: { session: signedInSession, user: signedInSession.user }, error: null }
  })
  vi.mocked(supabase.auth.resend).mockResolvedValue({ data: {}, error: null } as Awaited<ReturnType<typeof supabase.auth.resend>>)
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('Public tournament routes', () => {
  it('keeps the signed-in desktop sidebar collapsible on the tournament catalog', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [], total: 0 }) }))
    const { container } = render(<MemoryRouter initialEntries={['/tournaments']}><App /></MemoryRouter>)
    await screen.findByRole('link', { name: 'Minhas inscrições' })
    const toggle = await screen.findByRole('button', { name: 'Ocultar navegação' })
    expect(container.querySelector('.application-shell')).toHaveClass('application-shell-sidebar')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(toggle)
    expect(container.querySelector('.application-shell')).toHaveClass('sidebar-collapsed')
    expect(screen.getByRole('button', { name: 'Mostrar navegação' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('link', { name: 'Torneios' })).toHaveAttribute('href', '/tournaments')
  })

  it('offers public tournament browsing and sign-in in the guest sidebar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [], total: 0 }) }))
    const { container } = render(<MemoryRouter initialEntries={['/tournaments']}><App /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument()
    expect(container.querySelector('.application-shell')).toHaveClass('application-shell-sidebar')
    expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/account/sign-in')
  })

  it('opens the tournament catalog and links to tournament details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ ...tournament, starts_at: '2099-01-17T12:00:00Z', ends_at: null }], total: 1 }),
    }))
    render(<MemoryRouter initialEntries={['/tournaments']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Chaves de torneio' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Torneios futuros' })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Monomachia Karlbrüder/ })).toHaveAttribute('href', '/tournaments/42')
  })

  it('opens tournament details for a tournament ID', async () => {
    render(<MemoryRouter initialEntries={['/tournaments/0']}><App /></MemoryRouter>)

    expect(await screen.findByRole('alert')).toHaveTextContent('Torneio inválido.')
  })

  it('keeps registration distinct from tournament details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => tournament,
    }))
    render(<MemoryRouter initialEntries={['/tournaments/42/registration']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Inscrição pessoal' })).toBeInTheDocument()
    expect(screen.queryByText('Torneio inválido.')).not.toBeInTheDocument()
  })

  it('opens the next tournament from the signed-in home page', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/tournaments/registrations') ? [] : ({ items: [{ ...tournament, id: 1, name: 'Monomachia', starts_at: '2099-01-16T03:00:00Z', ends_at: null }], total: 1 }),
    })))
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)

    expect(await screen.findByRole('link', { name: /Ver torneio/ })).toHaveAttribute('href', '/tournaments/1')
  })

  it('sends the old registration entry to the tournament list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ ...tournament, starts_at: '2099-01-17T12:00:00Z', ends_at: null }], total: 1 }),
    }))
    render(<MemoryRouter initialEntries={['/tournaments/registration']}><App /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Inscrição pessoal' })).not.toBeInTheDocument()
  })
})

describe('Public legal documents', () => {
  it.each([
    ['/terms-of-service', 'Termos de Uso', '8 de novembro de 2026', '2026-11-08'],
    ['/privacy-policy', 'Política de Privacidade', '14 de novembro de 2026', '2026-11-14'],
  ])('opens %s in Portuguese without a session', (path, title, dateLabel, dateTime) => {
    window.localStorage.setItem('registrationLanguage', 'en')
    render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

    const heading = screen.getByRole('heading', { name: title, level: 1 })
    expect(heading.closest('[lang]')).toHaveAttribute('lang', 'pt-BR')
    expect(screen.getByText(dateLabel)).toHaveAttribute('datetime', dateTime)
    fireEvent.click(screen.getByRole('button', { name: /^Language/ }))
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    expect(heading.closest('[lang]')).toHaveAttribute('lang', 'pt-BR')
  })

  it.each(['/account/sign-in', '/account/sign-up'])('links both documents from %s before sign-in', (path) => {
    render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

    expect(screen.getByRole('link', { name: 'Termos de Uso' })).toHaveAttribute('href', '/terms-of-service')
    expect(screen.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacy-policy')
  })
})

describe('Account email auth flows', () => {
  it.each(['/account/sign-in', '/account/sign-up', '/account/check-email'])(
    'does not show registration context on %s without a return path',
    (path) => {
      render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
      expect(screen.queryByText('Você está continuando sua inscrição no torneio.')).not.toBeInTheDocument()
    },
  )

  it.each(['/account/sign-in', '/account/sign-up', '/account/check-email'])(
    'shows registration context on %s only for a registration return path',
    (path) => {
      const renderRoute = (returnTo: string) => render(
        <MemoryRouter initialEntries={[`${path}?returnTo=${encodeURIComponent(returnTo)}`]}><App /></MemoryRouter>,
      )
      const view = renderRoute('/staff/tournaments')
      expect(screen.queryByText('Você está continuando sua inscrição no torneio.')).not.toBeInTheDocument()
      view.unmount()
      renderRoute('/tournaments/42/registration')
      expect(screen.getByText('Você está continuando sua inscrição no torneio.')).toBeInTheDocument()
      expect(screen.queryByText('Monomachia Karlbrüder 2027')).not.toBeInTheDocument()
    },
  )

  it('shows PT and EN on sign-in while signed out and switches visible copy to English', async () => {
    render(
      <MemoryRouter initialEntries={['/account/sign-in']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByRole('button', { name: /^Idioma/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('heading', { name: 'Boas-vindas de volta.' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Idioma/ }))
    fireEvent.click(screen.getByRole('button', { name: 'English' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back.' })).toBeInTheDocument()
  })

  it('remembers the selected appearance and keeps the current form draft', () => {
    const renderSignIn = () => render(<MemoryRouter initialEntries={['/account/sign-in']}><App /></MemoryRouter>)
    const view = renderSignIn()
    const email = screen.getByRole('textbox', { name: 'E-mail' })
    fireEvent.change(email, { target: { value: 'athlete@example.test' } })
    const appearance = screen.getByRole('button', { name: 'Aparência' })

    fireEvent.click(appearance)
    fireEvent.click(screen.getByRole('button', { name: 'Escuro' }))

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(email).toHaveValue('athlete@example.test')
    expect(appearance).toHaveFocus()
    view.unmount()

    renderSignIn()
    fireEvent.click(screen.getByRole('button', { name: 'Aparência' }))
    expect(screen.getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('calls signUp from sign-up and shows the check-your-email screen', async () => {
    render(
      <MemoryRouter initialEntries={['/account/sign-up']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar minha conta' }))

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.test',
      password: 'ValidPass1!',
    }))
    expect(await screen.findByText('Enviamos um código para seu e-mail')).toBeInTheDocument()
    expect(screen.getByText('new@example.test')).toBeInTheDocument()
    expect(screen.getByLabelText('Código de verificação')).toBeInTheDocument()
  })

  async function signUpToVerification(returnTo = '/') {
    render(
      <MemoryRouter initialEntries={[`/account/sign-up?returnTo=${encodeURIComponent(returnTo)}`]}>
        <App />
        <CurrentLocation />
      </MemoryRouter>,
    )
    const english = window.localStorage.getItem('registrationLanguage') === 'en'
    fireEvent.change(screen.getByLabelText(english ? 'Email' : 'E-mail'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText(english ? 'Password' : 'Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: english ? 'Create my account' : 'Criar minha conta' }))
    return screen.findByLabelText(english ? 'Verification code' : 'Código de verificação')
  }

  it('AUTH-AC-009 verifies the emailed code and returns to the preserved registration route', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => tournament,
    }))
    const field = await signUpToVerification('/tournaments/42/registration?source=landing')

    fireEvent.change(field, { target: { value: ' 123 456 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar e-mail' }))

    await waitFor(() => expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'new@example.test',
      token: '123456',
      type: 'email',
    }))
    expect(await screen.findByRole('heading', { name: 'Inscrição pessoal' })).toBeInTheDocument()
    expect(screen.getByTestId('current-location')).toHaveTextContent('/tournaments/42/registration?source=landing')
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it.each([
    ['pt', 'Código incorreto ou expirado. Tente novamente.'],
    ['en', 'Incorrect or expired code. Please try again.'],
  ])('shows the %s expired-code message, hides the raw message, and keeps the typed code', async (language, message) => {
    window.localStorage.setItem('registrationLanguage', language)
    vi.mocked(supabase.auth.verifyOtp).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('Token has expired or is invalid', 403, 'otp_expired'),
    } as Awaited<ReturnType<typeof supabase.auth.verifyOtp>>)
    const field = await signUpToVerification()

    fireEvent.change(field, { target: { value: '999999' } })
    fireEvent.click(screen.getByRole('button', { name: language === 'en' ? 'Verify email' : 'Verificar e-mail' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText(/Token has expired/)).not.toBeInTheDocument()
    expect(field).toHaveValue('999999')
    await waitFor(() => expect(field).toHaveFocus())
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(message)
  })

  it('clears the invalid code association when resending succeeds', async () => {
    vi.mocked(supabase.auth.verifyOtp).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('invalid', 403, 'otp_expired'),
    })
    const field = await signUpToVerification()
    fireEvent.change(field, { target: { value: '999999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar e-mail' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))
    expect(await screen.findByText('Se houver um cadastro pendente para este e-mail, enviamos um novo código.')).toBeInTheDocument()
    expect(field).not.toHaveAttribute('aria-invalid')
    expect(field).not.toHaveAttribute('aria-describedby')
    expect(field).toHaveValue('999999')
  })

  it.each([
    ['/account/sign-up', 'signUp', 'weak_password', 'Senha', 'Criar minha conta'],
    ['/account/sign-up', 'signUp', 'email_address_invalid', 'E-mail', 'Criar minha conta'],
    ['/account/sign-in', 'signInWithPassword', 'email_address_invalid', 'E-mail', 'Entrar'],
    ['/account/recover', 'resetPasswordForEmail', 'email_address_invalid', 'E-mail', 'Enviar link de recuperação'],
  ] as const)('associates %s %s %s errors with %s and focuses it', async (route, method, code, label, button) => {
    const result = {
      data: { user: null, session: null },
      error: new AuthApiError('provider detail', 422, code),
    }
    if (method === 'signUp') vi.mocked(supabase.auth.signUp).mockResolvedValue(result)
    else if (method === 'signInWithPassword') vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(result)
    else vi.mocked(supabase.auth.resetPasswordForEmail).mockResolvedValue({ data: null, error: result.error })
    render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.test' } })
    if (route !== '/account/recover') fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    screen.getByRole('button', { name: button }).focus()
    fireEvent.click(screen.getByRole('button', { name: button }))
    const error = await screen.findByRole('alert')
    const field = screen.getByLabelText(label)
    await waitFor(() => expect(field).toHaveFocus())
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(error.textContent!)
  })

  it('focuses ambiguous credential errors as a form alert without blaming either field', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('invalid', 400, 'invalid_credentials'),
    })
    render(<MemoryRouter initialEntries={['/account/sign-in']}><App /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
    expect(screen.getByLabelText('E-mail')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText('Senha')).not.toHaveAttribute('aria-invalid')
  })

  it('resends the sign-up code and words the confirmation as conditional', async () => {
    await signUpToVerification()

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))

    await waitFor(() => expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'new@example.test' }))
    expect(await screen.findByText('Se houver um cadastro pendente para este e-mail, enviamos um novo código.')).toBeInTheDocument()
  })

  it('shows sign-in and password recovery links that keep the return path on the code screen', async () => {
    const returnTo = '/tournaments/42/registration?source=landing'
    await signUpToVerification(returnTo)

    const hrefs = (name: string) => screen.getAllByRole('link', { name }).map((link) => link.getAttribute('href'))
    expect(hrefs('Entrar')).toContain(`/account/sign-in?returnTo=${encodeURIComponent(returnTo)}`)
    expect(hrefs('Esqueci minha senha')).toContain(`/account/recover?returnTo=${encodeURIComponent(returnTo)}`)
  })

  it('disables resend and ignores its click while a code verification is pending', async () => {
    vi.mocked(supabase.auth.verifyOtp).mockReturnValue(new Promise(() => {}) as ReturnType<typeof supabase.auth.verifyOtp>)
    const field = await signUpToVerification()

    fireEvent.change(field, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar e-mail' }))

    const resendButton = screen.getByRole('button', { name: 'Reenviar código' })
    await waitFor(() => expect(resendButton).toBeDisabled())
    fireEvent.click(resendButton)
    expect(supabase.auth.resend).not.toHaveBeenCalled()
  })

  it('disables verification and ignores its click while a resend is pending', async () => {
    vi.mocked(supabase.auth.resend).mockReturnValue(new Promise(() => {}) as ReturnType<typeof supabase.auth.resend>)
    const field = await signUpToVerification()

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))

    const verifyButton = screen.getByRole('button', { name: 'Verificar e-mail' })
    await waitFor(() => expect(verifyButton).toBeDisabled())
    fireEvent.change(field, { target: { value: '123456' } })
    fireEvent.click(verifyButton)
    expect(supabase.auth.verifyOtp).not.toHaveBeenCalled()
  })

  it('shows the rate-limit message when resend is limited and keeps verification enabled', async () => {
    vi.mocked(supabase.auth.resend).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('rate limited', 429, 'over_email_send_rate_limit'),
    } as Awaited<ReturnType<typeof supabase.auth.resend>>)
    await signUpToVerification()

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Aguarde alguns minutos antes de tentar novamente.')
    expect(screen.getByRole('button', { name: 'Verificar e-mail' })).toBeEnabled()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
    expect(screen.getByLabelText('Código de verificação')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText('Código de verificação')).not.toHaveAttribute('aria-describedby')
  })

  it('goes straight to the return route when sign-up already returns a session', async () => {
    vi.mocked(supabase.auth.signUp).mockResolvedValue({
      data: { user: signedInSession.user, session: signedInSession },
      error: null,
    })
    render(
      <MemoryRouter initialEntries={[`/account/sign-up?returnTo=${encodeURIComponent('/account/password')}`]}>
        <App />
        <CurrentLocation />
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar minha conta' }))

    await waitFor(() => expect(screen.getByTestId('current-location')).toHaveTextContent('/account/password'))
    expect(screen.queryByLabelText('Código de verificação')).not.toBeInTheDocument()
  })

  it('asks to create the account again when check-email has no email', () => {
    render(<MemoryRouter initialEntries={['/account/check-email']}><App /></MemoryRouter>)

    expect(screen.queryByLabelText('Código de verificação')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para criar conta' })).toBeInTheDocument()
  })

  it('shows the unavailable notice when code verification hits a retryable network error', async () => {
    vi.mocked(supabase.auth.verifyOtp).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthRetryableFetchError('Failed to fetch', 0),
    } as Awaited<ReturnType<typeof supabase.auth.verifyOtp>>)
    const field = await signUpToVerification()

    fireEvent.change(field, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar e-mail' }))

    expect(await screen.findByText('Serviço temporariamente indisponível')).toBeInTheDocument()
  })

  it('calls signInWithPassword from registration and returns to that route and query string', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => url.endsWith('/registrations') || url.endsWith('/documents') || url.endsWith('/products') ? [] : tournament,
    })))
    render(
      <MemoryRouter initialEntries={['/tournaments/42/registration?source=landing']}>
        <App />
        <CurrentLocation />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('link', { name: 'Entrar com e-mail' }))
    expect(screen.getByRole('heading', { name: 'Boas-vindas de volta.' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'athlete@example.test' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'athlete@example.test',
      password: 'ValidPass1!',
    }))
    expect(await screen.findByText(/Você está conectado como athlete@example.test/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Inscrição pessoal' })).toBeInTheDocument()
    expect(screen.getByTestId('current-location')).toHaveTextContent('/tournaments/42/registration?source=landing')
  })

  it('shows WF-03 unavailable when sign-in receives a retryable network error from Supabase', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthRetryableFetchError('Failed to fetch', 0),
    } as Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>)

    render(
      <MemoryRouter initialEntries={['/account/sign-in']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'athlete@example.test' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Serviço temporariamente indisponível')).toBeInTheDocument()
  })

  it('shows the mapped expired-link message when recovery opens with otp_expired and no session', async () => {
    window.history.replaceState(
      {},
      '',
      `/account/new-password#error=access_denied&error_code=otp_expired`,
    )

    render(
      <MemoryRouter initialEntries={['/account/new-password']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este link expirou ou já foi usado. Solicite um novo link.',
    )
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute('href', '/account/recover')
  })

  it('shows Google initiation errors on the account sign-in screen', async () => {
    vi.mocked(supabase.auth.signInWithOAuth).mockResolvedValue({
      data: { provider: 'google', url: null },
      error: new Error('offline'),
    } as Awaited<ReturnType<typeof supabase.auth.signInWithOAuth>>)

    render(
      <MemoryRouter initialEntries={['/account/sign-in']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Continuar com Google' }))

    await waitFor(() => expect(supabase.auth.signInWithOAuth).toHaveBeenCalled())
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível entrar com Google')
  })

  it('carries returnTo in the recovery email redirect when recover opened with a destination', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          `/account/recover?returnTo=${encodeURIComponent('/tournaments/42/registration?source=landing')}`,
        ]}
      >
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'athlete@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de recuperação' }))

    await waitFor(() => expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalled())
    const redirectTo = vi.mocked(supabase.auth.resetPasswordForEmail).mock.calls[0][1]?.redirectTo ?? ''
    expect(redirectTo).toContain('returnTo=')
    expect(redirectTo).toContain(encodeURIComponent('/tournaments/42/registration?source=landing'))
  })

  it('calls resetPasswordForEmail from the recovery screen', async () => {
    render(
      <MemoryRouter initialEntries={['/account/recover']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'athlete@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de recuperação' }))

    await waitFor(() => expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('athlete@example.test', {
      redirectTo: `${window.location.origin}/account/new-password?returnTo=${encodeURIComponent('/account/sign-in')}`,
    }))
    expect(await screen.findByText('Enviamos as instruções de verificação')).toBeInTheDocument()
  })

  it('shows an expired recovery session on the new-password screen without a session', async () => {
    render(
      <MemoryRouter initialEntries={['/account/new-password']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Sua sessão expirou')).toBeInTheDocument()
    expect(supabase.auth.updateUser).not.toHaveBeenCalled()
  })
})

describe('Account password updates', () => {
  it('changes appearance and language from the account menu', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [], total: 0 }) }))
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)
    const account = await screen.findByRole('button', { name: /Minha conta/ })
    fireEvent.click(account)
    const menu = within(document.getElementById(account.getAttribute('aria-controls')!)!)
    fireEvent.click(menu.getByRole('button', { name: 'Escuro' }))
    expect(window.localStorage.getItem('karlbruder.appearance')).toBe('dark')
    expect(menu.getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(menu.getByRole('button', { name: 'English' }))
    expect(window.localStorage.getItem('registrationLanguage')).toBe('en')
  })
  beforeEach(() => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })
    vi.mocked(supabase.auth.updateUser).mockResolvedValue({ data: { user: signedInSession.user }, error: null })
  })

  it('marks the repeated password invalid and focuses it when passwords differ', async () => {
    render(<MemoryRouter initialEntries={['/account/password']}><App /></MemoryRouter>)
    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.change(screen.getByLabelText('Repita a nova senha'), { target: { value: 'DifferentPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('As senhas precisam ser iguais.')
    await waitFor(() => expect(screen.getByLabelText('Repita a nova senha')).toHaveFocus())
    expect(screen.getByLabelText('Repita a nova senha')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Repita a nova senha')).toHaveAccessibleDescription('As senhas precisam ser iguais.')
    expect(screen.getByLabelText('Nova senha')).not.toHaveAttribute('aria-invalid')
    expect(supabase.auth.updateUser).not.toHaveBeenCalled()
  })

  it('keeps the same admin account menu through navigation and falls back to initials if the Google photo fails', async () => {
    const photo = 'https://lh3.googleusercontent.com/sample-avatar'
    const admin = {
      ...signedInSession,
      user: {
        ...signedInSession.user,
        app_metadata: { provider: 'google', karlbruder_role: 'admin' },
        user_metadata: { full_name: 'Ana Maria Exemplo', avatar_url: photo },
      },
    }
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: admin }, error: null })
    vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
      authStateListener?.('SIGNED_OUT', null)
      return { error: null }
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], total: 0 }),
    }))
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)

    const menu = await screen.findByRole('button', { name: 'Minha conta' })
    const avatar = menu.querySelector('img')!
    expect(avatar).toHaveAttribute('src', photo)
    expect(avatar).toHaveAttribute('referrerpolicy', 'no-referrer')
    fireEvent.error(avatar)
    expect(menu.querySelector('.account-avatar')).toHaveTextContent(/^AE$/)
    fireEvent.click(menu)
    expect(within(document.getElementById(menu.getAttribute('aria-controls')!)!).getByText('Ana Maria Exemplo', { exact: true })).toBeVisible()
    expect(screen.getByText('athlete@example.test')).toBeVisible()

    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
    fireEvent.click(menu)
    fireEvent.click(screen.getByRole('link', { name: 'Alterar senha' }))
    expect(await screen.findByLabelText('Nova senha')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Minha conta · AE' })).toBe(menu)
    expect(screen.getByRole('link', { name: 'Administração' })).toHaveAttribute('href', '/staff/tournaments')

    fireEvent.click(menu)
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument()
    expect(screen.getByText('Sessão encerrada.')).toHaveAttribute('role', 'status')
    expect(supabase.auth.signOut).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /Minha conta/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administração' })).not.toBeInTheDocument()
  })

  it('opens public tournaments with a warning when remote sign-out fails after local sign-out', async () => {
    vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
      authStateListener?.('SIGNED_OUT', null)
      return { error: new Error('offline') } as Awaited<ReturnType<typeof supabase.auth.signOut>>
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [], total: 0 }) }))
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /Minha conta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('não foi possível confirmar a saída remota')
    expect(screen.queryByText('Sessão encerrada.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Minha conta/ })).not.toBeInTheDocument()
  })

  it('calls updateUser from the signed-in change-password screen and keeps the session on success', async () => {
    render(
      <MemoryRouter initialEntries={['/account/password']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.change(screen.getByLabelText('Repita a nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }))

    await waitFor(() => expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'ValidPass1!' }))
    await screen.findByRole('heading', { name: 'Início' })
    fireEvent.click(await screen.findByRole('button', { name: 'Minha conta · A' }))
    expect(screen.getByRole('link', { name: 'Alterar senha' })).toBeInTheDocument()
    expect(supabase.auth.signOut).not.toHaveBeenCalled()
  })

  it('calls updateUser from the recovery new-password screen when a session exists', async () => {
    render(
      <MemoryRouter initialEntries={['/account/new-password']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.change(screen.getByLabelText('Repita a nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }))

    await waitFor(() => expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'ValidPass1!' }))
    await screen.findByRole('heading', { name: 'Início' })
    fireEvent.click(await screen.findByRole('button', { name: 'Minha conta · A' }))
    expect(screen.getByRole('link', { name: 'Alterar senha' })).toBeInTheDocument()
  })

  it('returns to registration with its query string after a successful password reset', async () => {
    const destination = '/tournaments/42/registration?source=landing'
    render(
      <MemoryRouter initialEntries={[`/account/new-password?returnTo=${encodeURIComponent(destination)}`]}>
        <App />
        <CurrentLocation />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.change(screen.getByLabelText('Repita a nova senha'), { target: { value: 'ValidPass1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }))

    await waitFor(() => expect(screen.getByTestId('current-location')).toHaveTextContent(destination))
  })

  it('keeps the signed-in session when updateUser fails on the change-password screen', async () => {
    vi.mocked(supabase.auth.updateUser).mockResolvedValue({
      data: { user: null },
      error: new AuthWeakPasswordError('Password should contain at least one character of each', 422, ['characters']),
    } as Awaited<ReturnType<typeof supabase.auth.updateUser>>)

    render(
      <MemoryRouter initialEntries={['/account/password']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('Nova senha'), { target: { value: 'weak' } })
    fireEvent.change(screen.getByLabelText('Repita a nova senha'), { target: { value: 'weak' } })
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar senha' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Use uma senha com pelo menos 8 caracteres, com letras maiúsculas e minúsculas, números e símbolos.',
    )
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'weak' })
    await waitFor(() => expect(screen.getByLabelText('Nova senha')).toHaveFocus())
    expect(screen.getByLabelText('Nova senha')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(screen.getByRole('alert').textContent!)
    expect(screen.getByRole('heading', { name: 'Alterar senha' })).toBeInTheDocument()
    expect(supabase.auth.signOut).not.toHaveBeenCalled()
  })
})

describe('Session route guard', () => {
  it('shows session loading on home and does not redirect before auth restoration finishes', () => {
    vi.mocked(supabase.auth.getSession).mockImplementation(() => new Promise(() => {}))

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(screen.getByText('Carregando sua sessão...')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Boas-vindas de volta.' })).not.toBeInTheDocument()
  })

  it('sends a guest from home to sign-in after session restoration finishes', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Boas-vindas de volta.' })).toBeInTheDocument()
    expect(screen.queryByText('Sua sessão expirou')).not.toBeInTheDocument()
  })

  it('shows the expired-session notice when sign-in opens with sessionExpired=1', async () => {
    render(
      <MemoryRouter initialEntries={[`/account/sign-in?returnTo=%2F&sessionExpired=1`]}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Sua sessão expirou')).toBeInTheDocument()
  })

  it('sends a guest from the change-password route to sign-in without the expired-session notice', async () => {
    render(
      <MemoryRouter initialEntries={['/account/password']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Boas-vindas de volta.' })).toBeInTheDocument()
    expect(screen.queryByText('Sua sessão expirou')).not.toBeInTheDocument()
  })

  it('shows the signed-in home at slash when a session exists', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: signedInSession }, error: null })

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Minha conta · A' }))
    expect(screen.getByRole('link', { name: 'Alterar senha' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Minha conta · A' }).querySelector('.account-avatar')).toHaveTextContent('A')
  })

  it('still renders sign-in without a session when opened directly', async () => {
    render(
      <MemoryRouter initialEntries={['/account/sign-in']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Boas-vindas de volta.' })).toBeInTheDocument()
  })
})
