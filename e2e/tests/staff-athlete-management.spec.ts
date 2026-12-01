import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

test.use({ trace: 'off' })
const api = 'http://localhost:5174/api'

async function token(request: APIRequestContext, role: string) {
  const response = await request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' },
    data: { email: `athlete-management-${role}@example.test`, password: fixturePassword },
  })
  expect(response.status()).toBe(200)
  return (await response.json()).access_token as string
}

async function signIn(page: Page, role: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(`athlete-management-${role}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
}

test('staff corrections and tag changes preserve confirmed registration evidence and tournament scope', async ({ browser, request }, testInfo) => {
  test.setTimeout(120000)
  const data = fixtureData().staff_athlete_management
  const { tournament_id: id, registration_number: number } = data
  const staffToken = await token(request, 'staff')
  const ownerToken = await token(request, 'owner')
  const headers = (value: string) => ({ Authorization: `Bearer ${value}` })
  const path = `${api}/tournaments/${id}/registrations/${number}`
  const otherPath = `${api}/tournaments/${data.other_tournament_id}/registrations/${data.other_registration_number}`
  async function read(path: string, auth = staffToken) {
    const response = await request.get(path, { headers: headers(auth) })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const before = await read(path)
  expect(before.user_id).toBe(data.owner_id)
  expect(before.registration_status).toBe('confirmed')
  expect(before.rules_version_id).not.toBeNull()
  expect(before.cancellation_policy_version_id).not.toBeNull()
  const fields = ['id', 'user_id', 'tournament_id', 'registration_number', 'registration_status', 'product_name', 'product_description',
    'declares_truthful_information', 'declares_has_required_equipment', 'declares_physically_fit', 'accepts_rules',
    'accepts_data_processing', 'acknowledges_inherent_risks', 'accepts_cancellation_policy', 'accepted_at', 'accepted_from_ip',
    'rules_version_id', 'cancellation_policy_version_id', 'created_at']
  const evidence = (registration: Record<string, unknown>) => Object.fromEntries(fields.map(field => [field, registration[field]]))
  const paymentBefore = await read(`${path}/payment`, ownerToken)
  expect(paymentBefore.registration_fee_amount).toBeTruthy()
  const otherBefore = await read(otherPath)
  const staffTags = (tournament: number, registration: string) => `${api}/staff/tournaments/${tournament}/registrations/${registration}/tags`
  const otherDefinitions = await read(`${api}/tournaments/${data.other_tournament_id}/tags`)
  const otherTags = await read(staffTags(data.other_tournament_id, data.other_registration_number))
  expect(otherTags.map((tag: { id: number }) => tag.id)).toEqual([data.other_tag_id])
  const contexts = await Promise.all([browser.newContext({ baseURL: 'http://localhost:5174' }), browser.newContext({ baseURL: 'http://localhost:5174' })])
  const [staff, owner] = await Promise.all(contexts.map(context => context.newPage()))
  try {
    await signIn(staff, 'staff')
    await signIn(owner, 'owner')
    await staff.goto(`/staff/tournaments/${id}`)
    await staff.getByRole('button', { name: 'Adicionar tag' }).click()
    await staff.getByLabel('Nome', { exact: true }).last().fill('Fixture eligibility')
    await staff.getByLabel('Descrição de elegibilidade').fill('Synthetic eligibility description')
    const create = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}/tags`) && response.request().method() === 'POST')
    await staff.getByRole('button', { name: 'Salvar tag', exact: true }).click()
    const created = await create
    expect(created.status()).toBe(201)
    const tagId = (await created.json()).id
    await staff.getByRole('link', { name: 'Gerenciar atletas' }).click()
    await staff.getByLabel('Buscar por nome ou número da inscrição').fill(number)
    const rows = staff.getByRole('table').filter({ has: staff.getByRole('columnheader', { name: 'Atleta', exact: true }) }).locator('tbody tr')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText(number)
    await rows.first().getByRole('link', { name: 'Gerenciar inscrição' }).click()
    await staff.getByLabel('Nome completo *').fill('Fixture Athlete Corrected')
    await staff.getByRole('checkbox', { name: /Fixture eligibility/ }).check()
    const detailsSave = staff.waitForResponse(response => response.url().endsWith(`/tournaments/${id}/registrations/${number}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar alterações' }).click()
    expect((await detailsSave).status()).toBe(200)
    expect(await read(staffTags(id, number))).toEqual([])
    const saveTags = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}/registrations/${number}/tags`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar tags' }).click()
    expect((await saveTags).status()).toBe(200)
    await staff.goto(`/staff/tournaments/${id}/athletes`)
    await staff.reload()
    await staff.getByLabel('Buscar por nome ou número da inscrição').fill(number)
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Fixture Athlete Corrected')
    await expect(rows.first()).toContainText('Fixture eligibility')
    await capture(staff, testInfo, '01-corrected-staff-roster')
    await owner.goto(`/tournaments/registration?tournament_id=${id}&registration_number=${number}`)
    await owner.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await owner.reload()
    await owner.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await expect(owner.getByLabel('Nome completo *')).toHaveValue('Fixture Athlete Corrected')
    await expect(owner.getByRole('checkbox', { name: /Fixture eligibility/ })).toBeChecked()
    await expect(owner.getByText('Synthetic eligibility description')).toBeVisible()
    await capture(owner, testInfo, '02-owner-correction-and-selection')

    await staff.goto(`/staff/tournaments/${id}`)
    const definition = staff.locator('.tag-definition').filter({ hasText: 'Fixture eligibility' })
    await definition.getByRole('button', { name: 'Editar' }).click()
    await staff.getByLabel('Nome', { exact: true }).last().fill('Fixture renamed')
    const rename = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}/tags/${tagId}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar tag', exact: true }).click()
    expect((await rename).status()).toBe(200)
    expect((await read(staffTags(id, number))).map((tag: { id: number }) => tag.id)).toEqual([tagId])
    await expect(staff.locator('.tag-definition').filter({ hasText: 'Fixture renamed' })).toBeVisible()
    await capture(staff, testInfo, '03-renamed-tag')
    await staff.getByRole('checkbox', { name: 'Inscrições encerradas' }).check()
    const close = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar torneio' }).click()
    expect((await close).status()).toBe(200)
    await staff.goto(`/staff/tournaments/${id}/athletes/${number}`)
    const choice = staff.getByRole('checkbox', { name: /Fixture renamed/ })
    await choice.uncheck()
    await staff.getByRole('button', { name: 'Salvar tags' }).click()
    await expect.poll(async () => (await read(staffTags(id, number))).length).toBe(0)
    await choice.check()
    await staff.getByRole('button', { name: 'Salvar tags' }).click()
    await expect.poll(async () => (await read(staffTags(id, number))).map((tag: { id: number }) => tag.id)).toEqual([tagId])
    await staff.reload()
    await expect(choice).toBeChecked()
    await capture(staff, testInfo, '04-staff-selection-after-closure')
    await owner.reload()
    await owner.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await expect(owner.getByRole('checkbox', { name: /Fixture renamed/ })).toBeChecked()
    await expect(owner.getByRole('checkbox', { name: /Fixture renamed/ })).toBeDisabled()
    await expect(owner.getByRole('button', { name: 'Salvar tags' })).toHaveCount(0)
    await capture(owner, testInfo, '05-owner-selection-closed')
    expect((await request.put(`${path}/tags`, { headers: headers(ownerToken), data: { tag_ids: [] } })).status()).toBe(400)
    expect((await read(staffTags(id, number))).map((tag: { id: number }) => tag.id)).toEqual([tagId])
    await staff.goto(`/staff/tournaments/${id}`)
    const renamed = staff.locator('.tag-definition').filter({ hasText: 'Fixture renamed' })
    await renamed.getByRole('button', { name: 'Excluir tag' }).click()
    const deletion = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}/tags/${tagId}`) && response.request().method() === 'DELETE')
    await renamed.getByRole('button', { name: 'Confirmar exclusão' }).click()
    expect((await deletion).status()).toBe(409)
    await expect(staff.getByText('Esta tag está em uso por uma inscrição e não pode ser excluída.')).toBeVisible()
    await capture(staff, testInfo, '06-referenced-tag-deletion-blocked')
    expect((await read(staffTags(id, number))).map((tag: { id: number }) => tag.id)).toEqual([tagId])
    expect(evidence(await read(path))).toEqual(evidence(before))
    expect(await read(`${path}/payment`, ownerToken)).toEqual(paymentBefore)
    await staff.goto(`/staff/tournaments/${id}/athletes/${number}`)
    await staff.reload()
    await expect(staff.getByRole('checkbox', { name: /Fixture renamed/ })).toBeChecked()
    await owner.reload()
    await owner.getByRole('button', { name: 'Editar dados da inscrição' }).click()
    await expect(owner.getByRole('checkbox', { name: /Fixture renamed/ })).toBeChecked()
    expect(await read(otherPath)).toEqual(otherBefore)
    expect(await read(`${api}/tournaments/${data.other_tournament_id}/tags`)).toEqual(otherDefinitions)
    expect(await read(staffTags(data.other_tournament_id, data.other_registration_number))).toEqual(otherTags)
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
