import { expect, test } from '@playwright/test'
import { fixtureData } from '../fixture-data'
import { capture } from '../visual-evidence'

// Auth responses and API requests contain session tokens.
test.use({ trace: 'off' })

const password = 'E2e-sign-up-code-2026!'
const subject = 'Seu código de verificação Karlbrüder'
const mailpit = 'http://localhost:8026'

test('A new account verifies the emailed code and continues registration signed in', async ({ page, request }, testInfo) => {
  const { registration_tournament_id: tournamentId } = fixtureData()
  const email = `sign-up-code-${Date.now()}@example.test`

  await page.goto(`/tournaments/registration?tournament_id=${tournamentId}`)
  await expect(page.getByRole('heading', { name: 'E2E Registration' })).toBeVisible()
  await page.getByRole('link', { name: 'Criar conta' }).click()
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Criar minha conta' }).click()

  await expect(page).toHaveURL(/\/account\/check-email/)
  await expect(page.getByText('Enviamos um código para seu e-mail')).toBeVisible()
  const codeField = page.getByLabel('Código de verificação')
  await expect(codeField).toBeVisible()
  await capture(page, testInfo, '01-sign-up-code-screen')

  async function findMessageId() {
    const inbox = await (await request.get(`${mailpit}/api/v1/messages`)).json()
    const found = inbox.messages.find(
      (message: { Subject: string; To: { Address: string }[] }) =>
        message.Subject === subject && message.To.some(to => to.Address === email),
    )
    return found?.ID as string | undefined
  }
  await expect.poll(findMessageId, { timeout: 30000 }).toBeTruthy()
  const message = await (await request.get(`${mailpit}/api/v1/message/${await findMessageId()}`)).json()
  expect(message.Text).toContain('Use este código')
  expect(message.HTML).toContain('Use este código')
  expect(message.HTML).not.toContain('/verify?')
  const code = /\b(\d{6})\b/.exec(message.Text)?.[1]
  expect(code).toBeDefined()

  await codeField.fill('000000')
  await page.getByRole('button', { name: 'Verificar e-mail' }).click()
  await expect(page.getByRole('alert')).toContainText('Código incorreto ou expirado. Tente novamente.')

  const visited: string[] = []
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) visited.push(frame.url())
  })
  await codeField.fill(code!)
  await page.getByRole('button', { name: 'Verificar e-mail' }).click()

  await expect(page).toHaveURL(new RegExp(`/tournaments/registration\\?tournament_id=${tournamentId}$`))
  await expect(page.getByRole('heading', { name: 'E2E Registration' })).toBeVisible()
  await expect(page.getByRole('form', { name: 'Formulário de inscrição' })).toBeVisible()
  expect(visited.filter(url => url.includes('/account/sign-in'))).toEqual([])
  await capture(page, testInfo, '02-registration-signed-in-after-code')
})
