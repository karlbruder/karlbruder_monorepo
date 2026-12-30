import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

// The headless shell does not expose PDF blob navigation in the popup.
test.use({ channel: 'chromium' })

const fixture = (name: string) => join(__dirname, '../fixtures/tournament-documents', `${name}.pdf`)

async function signIn(page: Page, account: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(`${account}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Início' })).toBeVisible()
}

async function openFile(page: Page, button: Locator, name: string) {
  const popupPromise = page.waitForEvent('popup')
  const urlPromise = page.waitForResponse(response => response.url().includes('/download-url') && response.request().method() === 'GET')
  const storagePromise = page.waitForResponse(response => response.url().includes('localhost:4567') && response.request().method() === 'GET')
  await button.click()
  const [popup, urlResponse, storage] = await Promise.all([popupPromise, urlPromise, storagePromise])
  try {
    expect(urlResponse.ok()).toBeTruthy()
    expect(storage.url()).toBe((await urlResponse.json()).download_url)
    expect(storage.ok()).toBeTruthy()
    expect(await storage.body()).toEqual(readFileSync(fixture(name)))
    await expect.poll(() => popup.url()).toMatch(/^blob:/)
  } finally {
    await popup.close()
  }
}

async function fillForm(page: Page, name: string) {
  const form = page.getByRole('form', { name: 'Formulário de inscrição' })
  await expect(form).toBeVisible()
  await form.getByRole('radio', { name: /Documents entry/ }).check()
  for (const [label, value] of [
    ['Nome completo *', `Fixture ${name}`], ['Telefone *', '+55 11 9999-0000'],
    ['Número do documento *', `E2E-${name}`], ['Data de nascimento *', '2000-01-01'],
    ['País *', 'Brasil'], ['Cidade *', 'São Paulo'], ['Tempo de prática em HEMA', '3 anos'],
    ['Torneios anteriores *', '0'], ['Contato de emergência *', 'Fixture Contact'],
    ['Telefone de emergência *', '+55 11 9999-0001'],
  ]) await form.getByLabel(label, { exact: true }).fill(value)
  await form.getByLabel('Documento *', { exact: true }).selectOption('passport')
  const boxes = form.getByRole('checkbox')
  await expect(boxes).toHaveCount(7)
  for (const box of await boxes.all()) await box.check()
  return form
}

async function publish(page: Page, heading: string, name: string, replacement = false) {
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: heading, exact: true }) }).last()
  await section.getByRole('button', { name: heading === 'Documentos adicionais' ? 'Adicionar documento' : replacement ? 'Substituir' : 'Enviar arquivo' }).click()
  if (heading === 'Documentos adicionais') await section.getByLabel('Título do documento').fill('Referência adicional')
  await section.getByLabel('Arquivo', { exact: true }).setInputFiles(fixture(name))
  await section.getByRole('button', { name: heading === 'Documentos adicionais' ? 'Adicionar arquivo' : 'Publicar documento' }).click()
  await expect(section.getByText('Documento publicado.')).toBeVisible()
  await expect(section.getByText(`${name}.pdf`)).toBeVisible()
}

async function tokenFor(page: Page, account: string) {
  const login = await page.context().request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' }, data: { email: `${account}@example.test`, password: fixturePassword },
  })
  expect(login.ok()).toBeTruthy()
  return (await login.json()).access_token as string
}

async function registration(page: Page, id: number, number: string, account: string) {
  const token = await tokenFor(page, account)
  const response = await page.context().request.get(`/api/tournaments/${id}/registrations/${number}`, { headers: { Authorization: `Bearer ${token}` } })
  expect(response.ok()).toBeTruthy()
  return response.json()
}

function assertAcceptedDeclarations(registration: Record<string, unknown>) {
  expect(registration).toMatchObject({
    declares_truthful_information: true,
    declares_has_required_equipment: true,
    declares_physically_fit: true,
    accepts_rules: true,
    accepts_data_processing: true,
    acknowledges_inherent_risks: true,
    accepts_cancellation_policy: true,
  })
  expect(typeof registration.accepted_at).toBe('string')
  expect(Date.parse(registration.accepted_at as string)).not.toBeNaN()
}

test('document visibility controls guest downloads while accepted versions survive replacement', async ({ browser }, testInfo) => {
  test.setTimeout(180000)
  const id = fixtureData().tournament_documents.tournament_id
  const contexts = await Promise.all(Array.from({ length: 5 }, () => browser.newContext({ baseURL: 'http://localhost:5174' })))
  const [staff, a, b, observer, guest] = await Promise.all(contexts.map(context => context.newPage()))
  try {
    await signIn(staff, 'document-staff')
    await staff.goto(`/staff/tournaments/${id}`)
    await publish(staff, 'Regulamento', 'rules-a')
    await publish(staff, 'Política de cancelamento', 'cancellation-a')
    const token = await tokenFor(staff, 'document-staff')
    const tournament = async () => {
      const response = await staff.context().request.get(`/api/tournaments/${id}`, { headers: { Authorization: `Bearer ${token}` } })
      expect(response.ok()).toBeTruthy()
      return response.json()
    }
    const policiesBeforeAdditional = await tournament()
    await publish(staff, 'Documentos adicionais', 'additional')
    const policiesAfterAdditional = await tournament()
    expect(policiesAfterAdditional.acceptance_tokens).toEqual(policiesBeforeAdditional.acceptance_tokens)
    expect(policiesAfterAdditional.acceptance_content).toEqual(policiesBeforeAdditional.acceptance_content)
    await capture(staff, testInfo, '01-staff-published-documents')

    const policyResponse = await staff.context().request.get(`/api/tournaments/${id}/policy-documents`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(policyResponse.ok()).toBeTruthy()
    const rulesId = (await policyResponse.json()).rules.document_id
    const publicDownload = `/api/tournament-documents/${rulesId}/download-url`
    const publicRulesIds = async () => {
      const response = await guest.context().request.get('/api/tournament-documents?name=Rules&limit=100')
      expect(response.ok()).toBeTruthy()
      return (await response.json()).items.map((item: { document_id: number }) => item.document_id)
    }
    const assertPublicFile = async (name: string) => {
      const response = await guest.context().request.get(publicDownload)
      expect(response.ok()).toBeTruthy()
      const file = await guest.context().request.get((await response.json()).download_url)
      expect(file.ok()).toBeTruthy()
      expect(await file.body()).toEqual(readFileSync(fixture(name)))
    }

    // CAT-AC-022: staff visibility governs fresh anonymous links, including replacements.
    const visibilityRow = staff.getByRole('region', { name: 'Regulamento', exact: true })
    const visibility = visibilityRow.getByRole('checkbox', { name: 'Visível ao público' })
    await expect(visibility).not.toBeChecked()
    expect(await publicRulesIds()).not.toContain(rulesId)
    expect((await guest.context().request.get(publicDownload)).status()).toBe(404)
    await visibility.click()
    await expect(visibilityRow.getByText('Documento agora é público.')).toBeVisible()
    await staff.reload()
    await expect(visibility).toBeChecked()
    expect(await publicRulesIds()).toContain(rulesId)
    await assertPublicFile('rules-a')
    await capture(staff, testInfo, '01a-staff-rules-public')
    await staff.setViewportSize({ width: 390, height: 844 })
    await expect(visibility).toBeVisible()
    await expect(visibilityRow.getByText(/Qualquer pessoa pode abrir/)).toBeVisible()
    await capture(staff, testInfo, '01b-phone-rules-public')
    await staff.setViewportSize({ width: 1280, height: 720 })

    await signIn(a, 'document-owner-a')
    await a.goto(`/tournaments/${id}/registration`)
    const entryForm = a.getByRole('form', { name: 'Formulário de inscrição' })
    const personal = entryForm.getByRole('region', { name: /Dados pessoais/ })
    const safety = entryForm.getByRole('region', { name: /Segurança e participação/ })
    await personal.getByLabel('Nome completo *').fill('Fixture preserved')
    await personal.locator('summary').click()
    await safety.locator('summary').click()
    await expect(entryForm.getByRole('button', { name: 'Enviar minha inscrição' })).toBeEnabled()
    await entryForm.getByRole('button', { name: 'Enviar minha inscrição' }).click()
    await expect(personal.getByLabel('Nome completo *')).toHaveValue('Fixture preserved')
    await expect(personal.getByLabel('Telefone *')).toHaveAttribute('aria-invalid', 'true')
    await expect(safety.getByLabel('Contato de emergência *')).toBeVisible()
    await capture(a, testInfo, '01c-registration-validation-expanded')
    const form = await fillForm(a, 'Owner A')
    await expect(form.locator('[aria-invalid="true"]')).toHaveCount(0)
    await expect(form.getByText('Revise os campos indicados antes de enviar.')).toHaveCount(0)
    const formValues = await form.evaluate(node => Array.from(new FormData(node as HTMLFormElement).entries()))
    const assertFormPreserved = async () => {
      expect(await form.evaluate(node => Array.from(new FormData(node as HTMLFormElement).entries()))).toEqual(formValues)
      for (const box of await form.getByRole('checkbox').all()) await expect(box).toBeChecked()
    }
    const documentCard = a.getByRole('region', { name: 'Documentos do torneio' })
    for (const [label, name] of [['Rules', 'rules-a'], ['Cancellation policy', 'cancellation-a'], ['Referência adicional', 'additional']]) {
      await openFile(a, documentCard.getByRole('button', { name: new RegExp(label) }), name)
      await assertFormPreserved()
    }
    await openFile(a, form.getByRole('button', { name: /^Rules \(abre/ }), 'rules-a')
    await assertFormPreserved()
    await openFile(a, form.getByRole('button', { name: /^Cancellation policy \(abre/ }), 'cancellation-a')
    await assertFormPreserved()
    await capture(a, testInfo, '02-owner-form-preserved')
    await form.getByRole('button', { name: 'Enviar minha inscrição' }).click()
    const region = a.getByRole('region', { name: 'Sua inscrição' })
    await expect(region.getByText('Aguardando pagamento')).toBeVisible()
    const editActionScreenshot = testInfo.outputPath('02a-registration-edit-action.png')
    await region.screenshot({ path: editActionScreenshot })
    await testInfo.attach('02a-registration-edit-action', { path: editActionScreenshot, contentType: 'image/png' })
    const numberA = await region.locator('strong').innerText()
    const before = await registration(a, id, numberA, 'document-owner-a')
    assertAcceptedDeclarations(before)
    expect(before.rules_version_id).toEqual(expect.any(Number))
    expect(before.cancellation_policy_version_id).toEqual(expect.any(Number))
    expect(before.rules_version_id).toBe(policiesAfterAdditional.acceptance_content.pt.policies.rules.document.version_id)
    expect(before.cancellation_policy_version_id).toBe(policiesAfterAdditional.acceptance_content.pt.policies.cancellation_policy.document.version_id)

    await publish(staff, 'Regulamento', 'rules-b', true)
    await expect(visibility).toBeChecked()
    await assertPublicFile('rules-b')
    await visibility.click()
    await expect(visibilityRow.getByText('Documento não é mais público.')).toBeVisible()
    await staff.reload()
    await expect(visibility).not.toBeChecked()
    expect(await publicRulesIds()).not.toContain(rulesId)
    expect((await guest.context().request.get(publicDownload)).status()).toBe(404)
    await capture(staff, testInfo, '02a-staff-rules-private-again')

    await a.reload()
    await a.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await a.getByText('Rever minhas declarações').click()
    await expect(a.getByText('Regulamento: Aceita')).toBeVisible()
    await openFile(a, a.getByRole('button', { name: /regulamento aceito/ }), 'rules-a')
    await openFile(a, a.getByRole('button', { name: /política de cancelamento aceita/ }), 'cancellation-a')
    expect(await registration(a, id, numberA, 'document-owner-a')).toEqual(before)
    await capture(a, testInfo, '03-owner-recorded-versions-retained')

    const rulesRow = staff.getByRole('region', { name: 'Regulamento', exact: true })
    await rulesRow.getByRole('button', { name: 'Editar título' }).click()
    await rulesRow.getByLabel('Título do documento').fill('Regras especiais')
    await rulesRow.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(rulesRow.getByText('Regras especiais', { exact: true })).toBeVisible()
    const listDocuments = async () => {
      const response = await staff.context().request.get(`/api/tournaments/${id}/documents`, { headers: { Authorization: `Bearer ${token}` } })
      expect(response.ok()).toBeTruthy()
      return response.json()
    }
    const additionalBefore = (await listDocuments())[0]
    const additionalRow = staff.getByRole('region', { name: 'Referência adicional', exact: true })
    await additionalRow.getByRole('button', { name: 'Substituir' }).click()
    await additionalRow.getByLabel('Arquivo', { exact: true }).setInputFiles(fixture('rules-b'))
    await additionalRow.getByRole('button', { name: 'Publicar documento' }).click()
    await expect(additionalRow.getByText('rules-b.pdf')).toBeVisible()
    const additionalAfter = await listDocuments()
    expect(additionalAfter).toHaveLength(1)
    expect(additionalAfter[0].document_id).toBe(additionalBefore.document_id)
    expect(additionalAfter[0].id).not.toBe(additionalBefore.id)
    await capture(staff, testInfo, '04-staff-managed-documents')

    await signIn(b, 'document-owner-b')
    await b.goto(`/tournaments/${id}/registration`)
    const formB = await fillForm(b, 'Owner B')
    const cardB = b.getByRole('region', { name: 'Documentos do torneio' })
    await openFile(b, cardB.getByRole('button', { name: /Regras especiais/ }), 'rules-b')
    await openFile(b, cardB.getByRole('button', { name: /Cancellation policy/ }), 'cancellation-a')
    await openFile(b, cardB.getByRole('button', { name: /Referência adicional/ }), 'rules-b')
    await capture(b, testInfo, '05-athlete-updated-titles')
    await b.setViewportSize({ width: 390, height: 844 })
    await expect(cardB.getByRole('button', { name: /Regras especiais/ })).toBeVisible()
    expect(await b.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
    await capture(b, testInfo, '05a-athlete-phone-documents')
    await b.setViewportSize({ width: 1280, height: 720 })
    await formB.getByRole('button', { name: 'Enviar minha inscrição' }).click()
    const regionB = b.getByRole('region', { name: 'Sua inscrição' })
    await expect(regionB.getByText('Aguardando pagamento')).toBeVisible()
    const numberB = await regionB.locator('strong').innerText()
    const after = await registration(b, id, numberB, 'document-owner-b')
    assertAcceptedDeclarations(after)
    const current = await tournament()
    expect(after.rules_version_id).toBe(current.acceptance_content.pt.policies.rules.document.version_id)
    expect(after.rules_version_id).toEqual(expect.any(Number))
    expect(after.rules_version_id).not.toBe(before.rules_version_id)
    expect(after.cancellation_policy_version_id).toBe(before.cancellation_policy_version_id)

    await signIn(observer, 'authorization-other')
    await observer.goto(`/tournaments/${id}/registration`)
    await expect(observer.getByRole('region', { name: 'Documentos do torneio' }).getByRole('button', { name: /Regras especiais/ })).toBeVisible()
    await rulesRow.getByRole('button', { name: 'Remover', exact: true }).click()
    await rulesRow.getByRole('button', { name: 'Confirmar remoção' }).click()
    await expect(rulesRow.getByText('Nenhum arquivo publicado.')).toBeVisible()
    await observer.reload()
    const observerCard = observer.getByRole('region', { name: 'Documentos do torneio' })
    await expect(observerCard.getByText(/Regulamento: conteúdo ainda não disponível/)).toBeVisible()
    await expect(observerCard.getByRole('button', { name: /Regras especiais/ })).toHaveCount(0)
    await capture(observer, testInfo, '06-athlete-policy-removed')
    await a.reload()
    await a.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await a.getByText('Rever minhas declarações').click()
    await openFile(a, a.getByRole('button', { name: /regulamento aceito/ }), 'rules-a')
    expect(await registration(a, id, numberA, 'document-owner-a')).toEqual(before)
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
