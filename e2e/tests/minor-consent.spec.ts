import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, request, test, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

// Full Chromium exposes PDF blob navigation in the popup.
test.use({ channel: 'chromium' })

const fixture = (name: string) => join(__dirname, '../fixtures/minor-consent', `${name}.pdf`)

async function signIn(page: Page, account: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(`${account}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
}

async function tokenFor(page: Page, account: string) {
  const response = await page.context().request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' }, data: { email: `${account}@example.test`, password: fixturePassword },
  })
  expect(response.ok()).toBeTruthy()
  const body = await response.json()
  return { token: body.access_token as string, userId: body.user.id as string }
}

test('minor consent remains private and accessible to the owner and staff while payment awaits review', async ({ browser }, testInfo) => {
  test.setTimeout(180000)
  const { tournament_id: id, owner_id: ownerId } = fixtureData().minor_consent
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext({ baseURL: 'http://localhost:5174' })))
  const [owner, staff, unrelated] = await Promise.all(contexts.map(context => context.newPage()))
  const anonymous = await request.newContext()
  try {
    await signIn(owner, 'minor-owner')
    await owner.goto(`/tournaments/registration?tournament_id=${id}`)
    const form = owner.getByRole('form', { name: 'Formulário de inscrição' })
    await form.getByRole('radio', { name: /Minor consent entry/ }).check()
    const birthYear = new Date().getUTCFullYear() - 15
    for (const [label, value] of [
      ['Nome completo *', 'Fixture Minor'], ['Telefone *', '+55 11 9999-0000'],
      ['Número do documento *', 'E2E-MINOR'], ['Data de nascimento *', `${birthYear}-06-15`],
      ['País *', 'Brasil'], ['Cidade *', 'São Paulo'], ['Tempo de prática em HEMA', '3 anos'],
      ['Torneios anteriores *', '0'], ['Contato de emergência *', 'Fixture Contact'],
      ['Telefone de emergência *', '+55 11 9999-0001'],
    ]) await form.getByLabel(label, { exact: true }).fill(value)
    await form.getByLabel('Documento *', { exact: true }).selectOption('passport')
    await form.getByLabel('Termo de responsabilidade assinado *').setInputFiles(fixture('parental-term'))
    const declarations = form.getByRole('checkbox')
    await expect(declarations).toHaveCount(7)
    for (const box of await declarations.all()) await box.check()
    await form.getByRole('button', { name: 'Enviar minha inscrição' }).click()
    const registration = owner.getByRole('region', { name: 'Sua inscrição' })
    await expect(registration.getByText('Aguardando pagamento', { exact: true })).toBeVisible()
    const number = await registration.locator('strong').innerText()
    expect(number).toMatch(/^T\d+-\d+-\d+$/)
    await owner.reload()
    await expect(registration.getByText(number)).toBeVisible()
    await expect(registration.getByText('Aguardando pagamento', { exact: true })).toBeVisible()
    const credentials = await tokenFor(owner, 'minor-owner')
    expect(credentials.userId).toBe(ownerId)
    const ownerHeaders = { Authorization: `Bearer ${credentials.token}` }
    const registrationResponse = await contexts[0].request.get(`/api/tournaments/${id}/registrations/${number}`, { headers: ownerHeaders })
    expect(registrationResponse.ok()).toBeTruthy()
    const registrationData = await registrationResponse.json()
    expect(registrationData.parental_consent_required).toBe(false)
    expect(registrationData.parental_consent_form_available).toBe(true)
    expect(registrationData.registration_status).toBe('awaiting_payment')
    const popupPromise = owner.waitForEvent('popup', { timeout: 15000 })
    const urlPromise = owner.waitForResponse(response => response.url().endsWith(`/registrations/${number}/parental-consent-form`) && response.request().method() === 'GET', { timeout: 15000 })
    const storagePromise = owner.waitForResponse(response => response.url().includes('localhost:4567') && response.request().method() === 'GET', { timeout: 15000 })
    await owner.getByRole('button', { name: 'Consultar termo assinado (abre em outra aba)' }).click()
    const [popup, ownerUrlResponse, ownerDownload] = await Promise.all([popupPromise, urlPromise, storagePromise])
    let ownerUrl: string
    let ownerBytes: Buffer
    try {
      expect(ownerUrlResponse.ok()).toBeTruthy()
      ownerUrl = (await ownerUrlResponse.json()).download_url as string
      expect(ownerDownload.url()).toBe(ownerUrl)
      expect(ownerDownload.ok()).toBeTruthy()
      ownerBytes = await ownerDownload.body()
      expect(ownerBytes).toEqual(readFileSync(fixture('parental-term')))
      await expect.poll(() => popup.url()).toMatch(/^blob:/)
    } finally {
      await popup.close()
    }
    await capture(owner, testInfo, '01-minor-registration-reloaded-awaiting-payment')
    await owner.setViewportSize({ width: 390, height: 844 })
    await expect(owner.getByRole('button', { name: 'Consultar termo assinado (abre em outra aba)' })).toBeVisible()
    await capture(owner, testInfo, '02-mobile-minor-consent')
    await owner.setViewportSize({ width: 1280, height: 720 })

    await owner.getByRole('form', { name: 'Comprovante de pagamento' }).getByLabel('Comprovante de pagamento').setInputFiles(fixture('payment-proof'))
    await owner.getByRole('button', { name: 'Enviar comprovante' }).click()
    await expect(registration.getByText('Aguardando confirmação do pagamento')).toBeVisible()
    await owner.reload()
    await expect(registration.getByText('Aguardando confirmação do pagamento')).toBeVisible()
    await expect(registration.getByText('Confirmada', { exact: true })).toHaveCount(0)
    await expect(owner.getByRole('region', { name: 'Pagamento da inscrição' }).getByRole('status')).toContainText('Nenhuma vaga foi reservada')
    await capture(owner, testInfo, '03-proof-persisted-awaiting-review')

    await signIn(staff, 'minor-staff')
    await staff.goto('/staff/payment-reviews')
    const row = staff.getByRole('row').filter({ hasText: number })
    await expect(row).toContainText('E2E Minor Consent')
    await row.getByRole('button', { name: `Revisar ${number}` }).click()
    await expect(staff.getByRole('heading', { name: 'Conferir pagamento e participação' })).toBeVisible()
    const capacity = staff.getByRole('complementary')
    await expect(capacity.locator('dt').filter({ hasText: /^Vagas ocupadas$/ }).locator('xpath=following-sibling::dd[1]')).toHaveText('0')
    await expect(capacity.locator('dt').filter({ hasText: /^Capacidade$/ }).locator('xpath=following-sibling::dd[1]')).toHaveText('1')
    const term = staff.getByRole('listitem').filter({ hasText: 'parental-term.pdf' })
    await expect(term).toBeVisible()
    const detailResponse = staff.waitForResponse(response => response.url().includes(`/payment-reviews/${number}/documents/`) && response.url().endsWith('/download-url'))
    await term.getByRole('button', { name: 'Abrir documento' }).click()
    const issued = await detailResponse
    expect(issued.ok()).toBeTruthy()
    const match = issued.url().match(/\/documents\/(\d+)\/download-url$/)
    expect(match).not.toBeNull()
    const documentId = match![1]
    const termLink = term.getByRole('link', { name: /Consultar documento · parental-term.pdf/ })
    await expect(termLink).toBeVisible()
    const staffUrl = await termLink.getAttribute('href')
    expect(staffUrl).toBeTruthy()
    const staffDownload = await contexts[1].request.get(staffUrl!)
    expect(staffDownload.ok()).toBeTruthy()
    expect(await staffDownload.body()).toEqual(ownerBytes)
    await capture(staff, testInfo, '04-staff-parental-term-awaiting-review')

    await signIn(unrelated, 'minor-unrelated')
    const other = await tokenFor(unrelated, 'minor-unrelated')
    const otherHeaders = { Authorization: `Bearer ${other.token}` }
    const deniedOwner = await contexts[2].request.get(`/api/tournaments/${id}/registrations/${number}/parental-consent-form`, { headers: otherHeaders })
    expect(deniedOwner.status()).toBe(404)
    expect(await deniedOwner.json()).not.toHaveProperty('download_url')
    const deniedStaff = await contexts[2].request.get(`/api/staff/tournaments/payment-reviews/${number}/documents/${documentId}/download-url`, { headers: otherHeaders })
    expect(deniedStaff.status()).toBe(403)
    expect(await deniedStaff.json()).not.toHaveProperty('download_url')
    const unsigned = new URL(ownerUrl)
    unsigned.search = ''
    const deniedObject = await anonymous.get(unsigned.toString())
    const leakedFixture = (await deniedObject.body()).equals(ownerBytes)
    expect(deniedObject.ok(), `Unsigned object returned HTTP ${deniedObject.status()}; body matched the term: ${leakedFixture}`).toBeFalsy()
  } finally {
    await anonymous.dispose()
    await Promise.all(contexts.map(context => context.close()))
  }
})
