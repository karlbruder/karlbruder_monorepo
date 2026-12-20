import { expect, test, type Page, type Response } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

function dateOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function tournamentPage(page: Page, offset: number) {
  return page.waitForResponse(response => response.url().includes(`/api/staff/tournaments?limit=20&offset=${offset}`) && response.request().method() === 'GET')
}

// Matching every name proves the list rendered this response and not cached rows from an earlier fetch.
async function showTournamentPage(page: Page, response: Promise<Response>) {
  const result: { items: { name: string }[] } = await (await response).json()
  await expect(page.locator('.st-card h3')).toHaveText(result.items.map(item => item.name))
}

// Start waiting for the first page before opening the list. The list shows cached rows while it refetches.
// Searching those rows can miss a renamed tournament and page past it.
async function findTournament(page: Page, name: string, firstPage: Promise<Response>) {
  const link = page.getByRole('link', { name, exact: true })
  const next = page.getByRole('button', { name: /Próxima/ })
  await showTournamentPage(page, firstPage)
  if (await link.count() > 0) return link
  await expect(next).toBeVisible()
  let offset = 0
  while (await link.count() === 0 && await next.isEnabled()) {
    offset += 20
    const response = tournamentPage(page, offset)
    await next.click()
    await showTournamentPage(page, response)
  }
  await expect(link).toBeVisible()
  return link
}

test('staff persist tournament edits without changing another tournament and delete an empty tournament', async ({ page }, testInfo) => {
  const sentinelId = fixtureData().tournament_administration.sentinel_tournament_id
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('link', { name: 'Administração', exact: true }).click()
  await page.getByRole('link', { name: 'Criar torneio' }).click()
  await page.getByLabel('Nome do torneio', { exact: true }).fill('E2E Administration Original')
  await page.getByLabel('Descrição').fill('Original description')
  await page.getByLabel('Data de início', { exact: true }).fill(dateOffset(30))
  await page.getByLabel('Data de término', { exact: true }).fill(dateOffset(31))
  await page.getByLabel('Capacidade máxima de participantes').fill('8')
  await page.getByLabel('Abertura das inscrições').fill(dateOffset(-2))
  await page.getByLabel('Encerramento das inscrições').fill(dateOffset(10))
  await page.getByText(/^Selecionar modalidades\s*\(0\)$/).click()
  await page.getByLabel('Espada longa', { exact: true }).check()
  const create = page.waitForResponse(response => response.url().endsWith('/staff/tournaments') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Criar torneio' }).click()
  const created = await create
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`))
  await page.getByLabel('Chave Pix').fill('administration-original@example.test')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  await expect(page.getByText('Alterações do torneio salvas.')).toBeVisible()
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await page.getByRole('link', { name: 'E2E Administration Original' }).click()
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`))
  const start = dateOffset(35)
  const end = dateOffset(36)
  const opens = dateOffset(-1)
  const closes = dateOffset(12)
  for (const [label, value] of [
    ['Nome do torneio', 'E2E Administration Updated'], ['Local', 'Updated venue'],
    ['Descrição', 'Updated description'], ['Data de início', start], ['Data de término', end],
    ['Abertura das inscrições', opens], ['Encerramento das inscrições', closes],
    ['Chave Pix', 'administration-updated@example.test'],
  ]) await (label === 'Descrição' ? page.getByRole('textbox', { name: label, exact: true }) : page.getByLabel(label, { exact: true })).fill(value)
  const update = page.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  expect((await update).ok()).toBeTruthy()
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`))
  await expect(page.getByText('Alterações do torneio salvas.')).toBeVisible()
  await page.reload()
  for (const [label, value] of [
    ['Nome do torneio', 'E2E Administration Updated'], ['Local', 'Updated venue'],
    ['Descrição', 'Updated description'], ['Data de início', start], ['Data de término', end],
    ['Abertura das inscrições', opens], ['Encerramento das inscrições', closes],
    ['Chave Pix', 'administration-updated@example.test'],
  ]) await expect((label === 'Descrição' ? page.getByRole('textbox', { name: label, exact: true }) : page.getByLabel(label, { exact: true }))).toHaveValue(value)
  await capture(page, testInfo, '01-tournament-edits-reloaded')
  let firstPage = tournamentPage(page, 0)
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await (await findTournament(page, 'E2E Administration Sentinel', firstPage)).click()
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${sentinelId}$`))
  await expect(page.getByLabel('Local', { exact: true })).toHaveValue('Sentinel venue')
  await expect(page.getByRole('textbox', { name: 'Descrição', exact: true })).toHaveValue('Sentinel description')
  await expect(page.getByLabel('Chave Pix', { exact: true })).toHaveValue('sentinel@example.test')
  await capture(page, testInfo, '02-other-tournament-unchanged')
  firstPage = tournamentPage(page, 0)
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await (await findTournament(page, 'E2E Administration Updated', firstPage)).click()
  const deletion = page.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'DELETE')
  await page.getByRole('button', { name: 'Excluir torneio' }).click()
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click()
  expect((await deletion).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/staff\/tournaments$/)
  firstPage = tournamentPage(page, 0)
  await page.reload()
  await findTournament(page, 'E2E Administration Sentinel', firstPage)
  // The browser detail route provides an authenticated check after deletion.
  const missing = page.waitForResponse(response => response.url().endsWith(`/api/staff/tournaments/${id}`))
  await page.goto(`/staff/tournaments/${id}`)
  expect((await missing).status()).toBe(404)
  await expect(page.getByRole('alert')).toBeVisible()
  firstPage = tournamentPage(page, 0)
  await page.goto('/staff/tournaments')
  await findTournament(page, 'E2E Administration Sentinel', firstPage)
  await capture(page, testInfo, '03-empty-tournament-deleted-sentinel-retained')
})

test('staff capacity and closure safeguards preserve existing registrations', async ({ browser }, testInfo) => {
  test.setTimeout(120000)
  const data = fixtureData().tournament_administration
  const id = data.capacity_tournament_id
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext({ baseURL: 'http://localhost:5174' })))
  const [staff, applicant, owner] = await Promise.all(contexts.map(context => context.newPage()))
  async function signIn(page: typeof staff, account: string) {
    await page.goto('/account/sign-in')
    await page.getByLabel('E-mail', { exact: true }).fill(`${account}@example.test`)
    await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByRole('link', { name: 'Início' })).toBeVisible()
  }
  try {
    await signIn(applicant, 'capacity-applicant')
    await applicant.goto(`/tournaments/registration?tournament_id=${id}`)
    const form = applicant.getByRole('form', { name: 'Formulário de inscrição' })
    await expect(form).toBeVisible()
    await form.getByRole('radio', { name: /Capacity entry/ }).check()
    await form.getByLabel('Nome completo *', { exact: true }).fill('Fixture Capacity Applicant')
    await form.getByLabel('Telefone *', { exact: true }).fill('+55 11 9999-0000')
    await form.getByLabel('Documento *', { exact: true }).selectOption('passport')
    await form.getByLabel('Número do documento *').fill('E2E-CAPACITY-APPLICANT')
    await form.getByLabel('Data de nascimento *').fill('2000-01-01')
    await form.getByLabel('País *').fill('Brasil')
    await form.getByLabel('Cidade *').fill('São Paulo')
    await form.getByLabel('Tempo de prática em HEMA').fill('3 anos')
    await form.getByLabel('Torneios anteriores *').fill('0')
    await form.getByLabel('Contato de emergência *').fill('Fixture Contact')
    await form.getByLabel('Telefone de emergência *').fill('+55 11 9999-0001')
    for (const box of await form.getByRole('checkbox').all()) await box.check()
    let stalePayload: unknown
    const endpoint = `**/api/tournaments/${id}/registrations`
    await applicant.route(endpoint, async route => {
      if (route.request().method() !== 'POST') return route.continue()
      stalePayload = route.request().postDataJSON()
      await route.abort()
    })
    await form.getByRole('button', { name: 'Enviar minha inscrição' }).click()
    await expect.poll(() => stalePayload).toBeTruthy()
    await applicant.unroute(endpoint)

    await signIn(staff, 'administration-staff')
    await staff.goto(`/staff/tournaments/${id}`)
    await staff.getByLabel('Capacidade de participantes').fill('1')
    await staff.getByLabel('Chave Pix').fill('capacity-rejected@example.test')
    const rejected = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar torneio' }).click()
    expect((await rejected).status()).toBe(409)
    await expect(staff.getByRole('alert')).toContainText('A capacidade não pode ser menor')
    await capture(staff, testInfo, '01-capacity-below-confirmed-rejected')
    await staff.reload()
    await expect(staff.getByLabel('Capacidade de participantes')).toHaveValue('2')
    await expect(staff.getByLabel('Chave Pix')).toHaveValue('capacity-original@example.test')
    await staff.getByRole('link', { name: 'Gerenciar atletas' }).click()
    for (const number of data.confirmed_registration_numbers) {
      await expect(staff.getByRole('row').filter({ hasText: number })).toContainText('Confirmada')
    }
    await expect(staff.getByText(/Vagas de competidores: 2 \/ 2/)).toBeVisible()
    await capture(staff, testInfo, '02-rejected-edit-preserves-confirmed-roster')
    await staff.goto(`/staff/tournaments/${id}`)
    await staff.getByLabel('Capacidade de participantes').fill('3')
    await staff.getByLabel('Chave Pix').fill('capacity-updated@example.test')
    const saved = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar torneio' }).click()
    expect((await saved).ok()).toBeTruthy()
    await staff.goto(`/staff/tournaments/${id}`)
    await staff.reload()
    await expect(staff.getByLabel('Capacidade de participantes')).toHaveValue('3')
    await expect(staff.getByLabel('Chave Pix')).toHaveValue('capacity-updated@example.test')
    await staff.getByRole('link', { name: 'Gerenciar atletas' }).click()
    for (const number of data.confirmed_registration_numbers) {
      await expect(staff.getByRole('row').filter({ hasText: number })).toContainText('Confirmada')
    }
    await expect(staff.getByText(/Vagas de competidores: 2 \/ 3/)).toBeVisible()
    await expect(staff.getByRole('row').filter({ hasText: data.unpaid_registration_number })).toContainText('Aguardando pagamento')

    await capture(staff, testInfo, '03-capacity-increased-existing-statuses-retained')

    await signIn(owner, 'capacity-unpaid')
    await owner.goto(`/tournaments/registration?tournament_id=${id}&registration_number=${data.unpaid_registration_number}`)
    await expect(owner.getByRole('region', { name: 'Pagamento da inscrição' })).toContainText('capacity-updated@example.test')
    await owner.reload()
    await expect(owner.getByRole('region', { name: 'Pagamento da inscrição' })).toContainText('capacity-updated@example.test')

    await capture(owner, testInfo, '04-owner-sees-updated-payment-destination')

    await staff.goto(`/staff/tournaments/${id}`)
    await staff.getByRole('checkbox', { name: 'Inscrições encerradas' }).check()
    const closed = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
    await staff.getByRole('button', { name: 'Salvar torneio' }).click()
    expect((await closed).ok()).toBeTruthy()
    const tokenResponse = await contexts[1].request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
      headers: { apikey: 'sb_publishable_e2e' }, data: { email: 'capacity-applicant@example.test', password: fixturePassword },
    })
    expect(tokenResponse.ok()).toBeTruthy()
    const token = (await tokenResponse.json()).access_token
    const submission = await contexts[1].request.post(`/api/tournaments/${id}/registrations`, {
      headers: { Authorization: `Bearer ${token}` }, data: stalePayload,
    })
    expect(submission.status()).toBe(400)
    expect((await submission.json()).detail).toBe('Registration is closed')
    const own = await contexts[1].request.get(`/api/tournaments/${id}/registrations`, { headers: { Authorization: `Bearer ${token}` } })
    expect(own.ok()).toBeTruthy()
    expect(await own.json()).toEqual([])
    const confirmedLogin = await contexts[1].request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
      headers: { apikey: 'sb_publishable_e2e' }, data: { email: 'capacity-confirmed-a@example.test', password: fixturePassword },
    })
    expect(confirmedLogin.ok()).toBeTruthy()
    const confirmedToken = (await confirmedLogin.json()).access_token
    const existing = await contexts[1].request.get(`/api/tournaments/${id}/registrations/${data.confirmed_registration_numbers[0]}`, {
      headers: { Authorization: `Bearer ${confirmedToken}` },
    })
    expect(existing.ok()).toBeTruthy()
    expect((await existing.json()).registration_status).toBe('confirmed')
    await applicant.reload()
    await expect(applicant.getByRole('status').filter({ hasText: 'Novas inscrições estão encerradas pela organização.' })).toBeVisible()
    await expect(applicant.getByRole('form', { name: 'Formulário de inscrição' })).toHaveCount(0)
    await capture(applicant, testInfo, '05-new-registration-closed')
    await owner.reload()
    await expect(owner.getByRole('region', { name: 'Sua inscrição' })).toContainText(data.unpaid_registration_number)

    await staff.goto(`/staff/tournaments/${id}`)
    const deletion = staff.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'DELETE')
    await staff.getByRole('button', { name: 'Excluir torneio' }).click()
    await staff.getByRole('button', { name: 'Confirmar exclusão' }).click()
    expect((await deletion).status()).toBe(409)
    await expect(staff.getByRole('alert')).toContainText('Este torneio possui inscrições e não pode ser excluído.')
    await capture(staff, testInfo, '06-tournament-with-registrations-deletion-rejected')
    await staff.reload()
    await expect(staff.getByLabel('Capacidade de participantes')).toHaveValue('3')
    await expect(staff.getByRole('checkbox', { name: 'Inscrições encerradas' })).toBeChecked()
    await staff.getByRole('link', { name: 'Gerenciar atletas' }).click()
    for (const number of data.confirmed_registration_numbers) {
      await expect(staff.getByRole('row').filter({ hasText: number })).toContainText('Confirmada')
    }
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})

test('staff configure and reload match durations for each discipline', async ({ page }, testInfo) => {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('link', { name: 'Administração', exact: true }).click()
  await page.getByRole('link', { name: 'Criar torneio' }).click()
  await page.getByLabel('Nome do torneio').fill('E2E Match Duration')
  await page.getByLabel('Descrição').fill('Duração configurável')
  await page.getByLabel('Data de início').fill(dateOffset(30))
  await page.getByLabel('Data de término').fill(dateOffset(31))
  await page.getByLabel('Capacidade máxima de participantes').fill('8')
  await page.getByText(/^Selecionar modalidades\s*\(0\)$/).click()
  await page.getByLabel('Espada longa', { exact: true }).check()
  await page.getByLabel('Duração da luta (segundos)').fill('240')
  const create = page.waitForResponse(response => response.url().endsWith('/staff/tournaments') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Criar torneio' }).click()
  const response = await create
  expect(response.ok()).toBeTruthy()
  const id = (await response.json()).id
  await page.goto(`/staff/tournaments/${id}`)
  await expect(page.getByLabel('Duração da luta (segundos)')).toHaveValue('240')
  await capture(page, testInfo, '01-match-duration-reloaded')
  await page.getByLabel('Duração da luta (segundos)').fill('180')
  const update = page.waitForResponse(result => result.url().endsWith(`/staff/tournaments/${id}`) && result.request().method() === 'PUT')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  expect((await update).ok()).toBeTruthy()
  await page.goto(`/staff/tournaments/${id}`)
  await expect(page.getByLabel('Duração da luta (segundos)')).toHaveValue('180')
  await capture(page, testInfo, '02-match-duration-updated')
})
