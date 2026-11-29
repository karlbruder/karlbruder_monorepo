import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { fixtureData } from '../fixture-data'
import { capture } from '../visual-evidence'

// Auth responses and API requests contain session tokens.
test.use({ trace: 'off' })

const replacementPassword = 'E2e-password-recovery-replacement-2026!'

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  const grant = page.waitForResponse(response => response.url().includes('/token?grant_type=password') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  return grant
}

async function checkIdentity(page: Page, accountId: string) {
  const result = await page.evaluate(async id => {
    const modulePath = '/src/lib/api-client.ts'
    const { apiFetch } = await import(modulePath)
    const response = await apiFetch('/users/me', {}, { authentication: 'required', expectedAccountId: id })
    return { status: response.status, id: response.ok ? (await response.json()).id : null }
  }, accountId)
  expect(result).toEqual({ status: 200, id: accountId })
}

test('password changes persist while recovery requests and sessionless reset respect their boundaries', async ({ browser }, testInfo) => {
  test.setTimeout(120000)
  const data = fixtureData().password_recovery
  const contexts: BrowserContext[] = []
  async function newPage() {
    const context = await browser.newContext({ baseURL: 'http://localhost:5174' })
    contexts.push(context)
    return context.newPage()
  }
  try {
    const page = await newPage()
    expect((await signIn(page, data.email, data.password)).status()).toBe(200)
    await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
    await page.goto('/account/password')
    await page.getByLabel('Nova senha', { exact: true }).fill(replacementPassword)
    await page.getByLabel('Repita a nova senha').fill(replacementPassword)
    const update = page.waitForResponse(response => response.url().includes('/auth/v1/user') && response.request().method() === 'PUT')
    await page.getByRole('button', { name: 'Atualizar senha' }).click()
    expect((await update).status()).toBe(200)
    await expect(page).toHaveURL('http://localhost:5174/')
    await page.goto('/registrations')
    await page.reload()
    await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
    await checkIdentity(page, data.id)
    await capture(page, testInfo, '01-protected-view-after-password-change')
    await page.getByRole('button', { name: /conta/i }).first().click()
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await expect(page).toHaveURL(/\/account\/sign-in/)

    const oldPasswordPage = await newPage()
    expect((await signIn(oldPasswordPage, data.email, data.password)).status()).toBe(400)
    await expect(oldPasswordPage.getByRole('alert')).toContainText('E-mail ou senha incorretos. Tente novamente.')
    await oldPasswordPage.goto('/registrations')
    await expect(oldPasswordPage).toHaveURL(/\/account\/sign-in/)
    await oldPasswordPage.context().close()

    const newPasswordPage = await newPage()
    expect((await signIn(newPasswordPage, data.email, replacementPassword)).status()).toBe(200)
    await expect(newPasswordPage.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
    await newPasswordPage.goto('/registrations')
    await checkIdentity(newPasswordPage, data.id)
    await newPasswordPage.context().close()

    const recovery = await newPage()
    await recovery.goto('/account/recover')
    await recovery.getByLabel('E-mail', { exact: true }).fill(data.email)
    const recover = recovery.waitForResponse(response => response.url().includes('/auth/v1/recover') && response.request().method() === 'POST')
    await recovery.getByRole('button', { name: 'Enviar link de recuperação' }).click()
    expect((await recover).ok()).toBeTruthy()
    await expect(recovery.getByRole('status')).toContainText('Enviamos as instruções de verificação')
    await capture(recovery, testInfo, '02-recovery-instructions')
    await recovery.context().close()

    const reset = await newPage()
    const updates: string[] = []
    reset.on('request', request => {
      if (request.url().includes('/auth/v1/user') && request.method() === 'PUT') updates.push(request.method())
    })
    await reset.goto('/account/new-password')
    await expect(reset.getByText('Sua sessão expirou', { exact: true })).toBeVisible()
    const signInLink = reset.getByRole('link', { name: 'Voltar para entrar' })
    await expect(signInLink).toHaveAttribute('href', '/account/sign-in')
    await expect(reset.getByLabel('Nova senha', { exact: true })).toHaveCount(0)
    await expect(reset.getByRole('button', { name: 'Atualizar senha' })).toHaveCount(0)
    await capture(reset, testInfo, '03-sessionless-reset-guard')
    await signInLink.click()
    await expect(reset).toHaveURL(/\/account\/sign-in/)
    expect(updates).toHaveLength(0)
    expect((await signIn(reset, data.email, replacementPassword)).status()).toBe(200)
    await expect(reset.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
    await checkIdentity(reset, data.id)
    expect(updates).toHaveLength(0)
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
