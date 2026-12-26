import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

test.use({ trace: 'off' })

const staffEmail = 'administration-staff@example.test'

async function staffToken(request: APIRequestContext) {
  const login = await request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' },
    data: { email: staffEmail, password: fixturePassword },
  })
  expect(login.ok()).toBeTruthy()
  return (await login.json()).access_token as string
}

async function signIn(page: Page) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(staffEmail)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('button', { name: /Minha conta/ })).toBeVisible()
}

async function createDiscipline(request: APIRequestContext, token: string, name: string, slug: string) {
  const created = await request.post('/api/staff/tournaments', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      name, slug, starts_at: '2027-01-17T12:00:00Z',
      is_internal: false, registration_opens_on: '2026-10-01', registration_closes_on: '2026-10-31',
      bracket_settings: {
        qualification_format: 'swiss', finals_format: 'round_robin',
        disciplines: [{ discipline: 'longsword', points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 120 }],
      },
    },
  })
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id as number
  const path = `/api/staff/tournaments/${id}/brackets/longsword`
  const imported = await request.post(`${path}/actions`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      action: 'import_csv',
      revision: 0,
      competitors: [
        { name: 'Ana', club: 'Clube A' },
        { name: 'Bia', club: 'Clube B' },
        { name: 'Caio', club: 'Clube C' },
        { name: 'Duda', club: 'Clube D' },
      ],
    },
  })
  expect(imported.ok(), await imported.text()).toBeTruthy()
  return { id, path, body: await imported.json() }
}

async function act(request: APIRequestContext, token: string, path: string, data: Record<string, unknown>) {
  const response = await request.post(`${path}/actions`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  return response.json()
}

async function openPublishedMatch(request: APIRequestContext, token: string, path: string, revision: number) {
  let body = await act(request, token, path, { action: 'set_round_count', revision, qualification_round_count: 1 })
  body = await act(request, token, path, { action: 'generate_round', revision: body.revision, pairing_seed: 'match-clock' })
  const round = body.state.qualification[0]
  body = await act(request, token, path, {
    action: 'publish_round', revision: body.revision, phase: 'qualification', round_number: 1, publication_authorized: true,
  })
  return { body, match: round.matches[0], names: Object.fromEntries(body.state.participants.map((person: { id: number; name: string }) => [person.id, person.name])) }
}

async function readMatch(request: APIRequestContext, token: string, path: string, matchId: number) {
  const response = await request.get(path, { headers: { Authorization: `Bearer ${token}` } })
  expect(response.ok()).toBeTruthy()
  const bracket = await response.json()
  const match = bracket.state.qualification[0].matches.find((candidate: { id: number }) => candidate.id === matchId)
  return { bracket, match }
}

async function openMatch(page: Page, athlete: string) {
  if (!/\/matches\/\d+$/.test(new URL(page.url()).pathname)) {
    await page.getByRole('button', { name: new RegExp(athlete) }).first().click()
  }
  await expect(page.getByRole('heading', { name: / × / })).toBeVisible()
}

async function readExchangeOffset(page: Page, number: number) {
  await page.getByRole('button', { name: `Editar assalto ${number}`, exact: true }).click()
  const value = await page.getByRole('textbox', { name: `Tempo do assalto ${number}, segundos desde o início` }).inputValue()
  await page.getByRole('button', { name: 'Cancelar edição', exact: true }).first().click()
  return value
}

async function correctExchangeOffset(page: Page, number: number, value: string) {
  await page.getByRole('button', { name: `Editar assalto ${number}`, exact: true }).click()
  await page.getByRole('textbox', { name: `Tempo do assalto ${number}, segundos desde o início` }).fill(value)
  await page.getByRole('button', { name: 'Aplicar alteração', exact: true }).click()
}

async function clockSeconds(page: Page) {
  const text = await page.getByRole('timer').locator('strong').innerText()
  const sign = text.startsWith('-') ? -1 : 1
  const [minutes, seconds] = text.replace('-', '').split(':').map(Number)
  return sign * (minutes * 60 + seconds)
}

const offsetOf = (startedAt: string, occurredAt: string) => Math.floor((Date.parse(occurredAt) - Date.parse(startedAt)) / 1000)

test('staff time entries and cards when they happen and keep those times through a failed save, reload and correction', async ({ page, request }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Entry', 'e2e-match-clock-entry')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]
  const athleteB = opened.names[match.b]

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await openMatch(page, athleteA)
  await expect(page.getByRole('button', { name: 'Cabeça +3' }).first()).toBeDisabled()
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.locator('.bc-match-header').getByText('Em andamento', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cabeça +3' }).first()).toBeEnabled()

  let saves = 0
  await page.route('**/brackets/longsword/actions', async route => {
    if (!route.request().postData()?.includes('save_match')) return route.continue()
    saves += 1
    await new Promise(resolve => setTimeout(resolve, 1500))
    if (saves === 1) return route.abort()
    return route.continue()
  })
  const beforeEntry = await page.evaluate(() => Date.now())
  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Tentar salvar novamente', exact: true }).click()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  await page.unroute('**/brackets/longsword/actions')

  let current = await readMatch(request, token, path, match.id)
  const firstEntry = current.match.exchanges[0]
  expect(firstEntry.occurred_at).not.toBeNull()
  expect(Math.abs(Date.parse(firstEntry.occurred_at) - beforeEntry)).toBeLessThan(2000)

  await page.getByRole('button', { name: 'Cabeça +3' }).nth(1).click()
  await page.getByRole('button', { name: `Aplicar cartão amarelo para ${athleteB} (atleta B): 1 ponto` }).click()
  await expect(page.getByText('Penalidade salva.')).toBeVisible()
  current = await readMatch(request, token, path, match.id)
  expect(current.match.exchanges).toHaveLength(2)
  const secondEntry = current.match.exchanges[1]
  expect(secondEntry.occurred_at).not.toBeNull()
  const card = current.bracket.state.penalties.find((penalty: { match_id: number; competitor_id: number }) => penalty.match_id === match.id && penalty.competitor_id === match.b)
  expect(card.issued_at).not.toBeNull()
  expect(Date.parse(card.issued_at)).toBeGreaterThanOrEqual(Date.parse(secondEntry.occurred_at))

  await page.reload()
  await openMatch(page, athleteA)
  const startedAt = current.match.started_at as string
  expect(await readExchangeOffset(page, 1)).toBe(String(offsetOf(startedAt, firstEntry.occurred_at)))
  expect(await readExchangeOffset(page, 2)).toBe(String(offsetOf(startedAt, secondEntry.occurred_at)))
  await capture(page, testInfo, '00-entry-times-after-reload')

  const corrected = offsetOf(startedAt, firstEntry.occurred_at) + 30
  await correctExchangeOffset(page, 1, String(corrected))
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  current = await readMatch(request, token, path, match.id)
  expect(Date.parse(current.match.exchanges[0].occurred_at) - Date.parse(startedAt)).toBe(corrected * 1000)
  expect(current.match.exchanges[1].occurred_at).toBe(secondEntry.occurred_at)
})

test('match clock passes zero and confirms without an extra prompt before freezing', async ({ page, request }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Limit', 'e2e-match-clock-limit')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]

  await page.clock.install({ time: new Date() })
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await openMatch(page, athleteA)
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.getByRole('timer')).toBeVisible()

  await page.clock.runFor(125_000)
  await expect.poll(() => clockSeconds(page)).toBeLessThan(0)
  await expect(page.getByLabel('Encerramento por tempo')).toHaveCount(0)
  await page.clock.runFor(5_000)
  await expect(page.getByRole('button', { name: 'Confirmar resultado' })).toBeEnabled()
  await capture(page, testInfo, '01-clock-past-zero-ready-to-confirm')

  const before = await clockSeconds(page)
  await page.getByRole('button', { name: '+10s' }).click()
  const after = await clockSeconds(page)
  expect(after - before).toBeGreaterThanOrEqual(10)
  expect(after - before).toBeLessThanOrEqual(13)

  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  expect(Number(await readExchangeOffset(page, 1))).toBeGreaterThanOrEqual(120)

  const prompts: string[] = []
  page.on('dialog', async dialog => { prompts.push(dialog.message()); await dialog.accept() })
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()
  expect(prompts).toEqual([])
  let current = await readMatch(request, token, path, match.id)
  const finishedAt = current.match.finished_at as string
  expect(finishedAt).toBeTruthy()

  const frozen = await page.getByRole('timer').locator('strong').innerText()
  await page.clock.runFor(30_000)
  await expect(page.getByRole('timer').locator('strong')).toHaveText(frozen)

  await page.getByRole('button', { name: 'Reabrir luta' }).click()
  await expect(page.getByText('Luta reaberta.')).toBeVisible()
  await correctExchangeOffset(page, 1, '90')
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()

  expect(prompts).toHaveLength(1)
  current = await readMatch(request, token, path, match.id)
  expect(current.match.finished_at).toBe(finishedAt)
  expect(current.match.started_at).toBeTruthy()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
})

test('pre-fight absence confirms without a clock and records its finish', async ({ page, request }, testInfo) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Absence', 'e2e-match-clock-absence')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await openMatch(page, athleteA)
  await expect(page.getByRole('timer')).toHaveCount(0)
  const confirmHelp = page.getByRole('group', { name: 'Confirmar resultado', exact: true })
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await confirmHelp.focus()
  await expect(page.getByRole('tooltip')).toBeVisible()
  await expect(page.getByRole('tooltip')).toBeInViewport()
  await capture(page, testInfo, '02-compact-match-footer-confirmation-tooltip')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 })
  await confirmHelp.scrollIntoViewIfNeeded()
  await expect(page.getByLabel('Encerramento por tempo')).toHaveCount(0)
  await expect(page.getByText('Salvo', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Voltar às chaves', exact: true }).focus()
  await confirmHelp.focus()
  await expect(page.getByRole('tooltip')).toBeInViewport()
  await capture(page, testInfo, '03-compact-match-footer-phone')
  await page.keyboard.press('Escape')
  await page.setViewportSize(viewport)
  await page.getByRole('button', { name: 'Ausência de ambos' }).click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)

  const current = await readMatch(request, token, path, match.id)
  expect(current.match.confirmed).toBe(true)
  expect(current.match.started_at).toBeNull()
  expect(current.match.finished_at).not.toBeNull()
})

const audienceDuration = async (guest: Page) => {
  const text = await guest.locator('.bc-match-timing dd').nth(2).innerText()
  const [minutes, seconds] = text.split(':').map(Number)
  return minutes * 60 + seconds
}

test('audience sees the match duration run, freeze after confirmation and refresh, without the staff countdown', async ({ page, request, browser }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Audience', 'e2e-match-clock-audience')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]

  const audience = await browser.newContext({ baseURL: 'http://localhost:5174', viewport: { width: 1280, height: 720 }, locale: 'pt-BR' })
  const guest = await audience.newPage()
  const openAudienceMatch = async (target: Page, round = /Rodada 1/) => {
    await target.goto(`/tournaments/${id}?view=qualification&discipline=longsword`)
    await target.getByRole('button', { name: round }).click()
    await target.getByRole('button', { name: new RegExp(athleteA) }).first().click()
  }

  await openAudienceMatch(guest)
  await expect(guest).toHaveURL(new RegExp(`/tournaments/${id}/matches/${match.id}`))
  await expect(guest.getByRole('dialog')).toHaveCount(0)
  await expect(guest.locator('.bc-match-timing')).toHaveCount(0)

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await openMatch(page, athleteA)
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.locator('.bc-match-header').getByText('Em andamento', { exact: true })).toBeVisible()

  await openAudienceMatch(guest)
  await expect(guest.locator('.bc-match-timing')).toBeVisible()
  await expect(guest.getByRole('timer')).toHaveCount(0)
  await expect(guest.getByRole('button', { name: '+10s' })).toHaveCount(0)
  const running = await audienceDuration(guest)
  await expect.poll(() => audienceDuration(guest)).toBeGreaterThan(running)
  await expect(guest.getByRole('table', { name: 'Registro da luta' })).toBeVisible()

  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()

  await openAudienceMatch(guest)
  await expect(guest.locator('.bc-match-timing dd').nth(1)).not.toHaveText('Não encerrada')
  await expect(guest.getByText(/^Resultado confirmado\. Placar e assaltos/)).toHaveCount(0)
  await expect(guest.locator('.bc-match-result')).toContainText(athleteA)
  const frozen = await audienceDuration(guest)
  await guest.waitForTimeout(3000)
  await guest.reload()
  await openAudienceMatch(guest)
  expect(await audienceDuration(guest)).toBe(frozen)
  await capture(guest, testInfo, '04-audience-timing-frozen-desktop')

  const phone = await browser.newContext({ baseURL: 'http://localhost:5174', viewport: { width: 390, height: 844 } })
  await phone.addInitScript(() => window.localStorage.setItem('registrationLanguage', 'en'))
  const phoneGuest = await phone.newPage()
  await openAudienceMatch(phoneGuest, /Round 1/)
  await expect(phoneGuest.getByText('Duration', { exact: true })).toBeVisible()
  await expect(phoneGuest.getByText(/^Result confirmed\. Score and exchanges/)).toHaveCount(0)
  await expect(phoneGuest.locator('.bc-match-result')).toContainText(athleteA)
  expect(await phoneGuest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await capture(phoneGuest, testInfo, '05-audience-timing-phone-english')
  await phone.close()
  await audience.close()
})

test('automatic saves persist scoring and every zero-point action across reload and audience viewing without confirming the result', async ({ page, request, browser }, testInfo) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Automatic Mixed Actions', 'e2e-automatic-mixed-actions')
  const { match, names } = await openPublishedMatch(request, token, path, body.revision)
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await openMatch(page, names[match.a])
  await expect(page).toHaveURL(new RegExp(`/brackets/matches/${match.id}`))
  await page.getByRole('button', { name: 'Iniciar luta', exact: true }).click()
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Salvar placar provisório' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cabeça +3', exact: true }).first().click()
  for (const name of ['Double', 'Afterblow', 'Inconclusivo']) await page.getByRole('button', { name, exact: true }).click()
  const expectedKinds = ['head', 'double', 'afterblow', 'inconclusive', 'ringout']
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  expect((await readMatch(request, token, path, match.id)).match.exchanges).toHaveLength(4)
  await page.route('**/brackets/longsword/actions', route => {
    if (route.request().postDataJSON()?.action !== 'save_match') return route.continue()
    return route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' })
  })
  await page.getByRole('button', { name: 'Ringout', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText('Salvo', { exact: true })).toHaveCount(0)
  await expect(page.getByText('5 de 7 assaltos', { exact: true })).toBeVisible()
  expect((await readMatch(request, token, path, match.id)).match.exchanges).toHaveLength(4)
  const saveError = page.getByRole('alert')
  await expect(saveError).toContainText('Placar não salvo')
  await expect(saveError).toBeInViewport()
  await saveError.hover()
  await page.locator('.bc-detail-commands-body').evaluate(element => { element.scrollTop = element.scrollHeight })
  await page.locator('.bc-detail-logs').evaluate(element => { element.scrollTop = element.scrollHeight })
  await expect(saveError).toBeInViewport()
  await capture(page, testInfo, '06-save-failure-visible-desktop')
  const desktopViewport = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.bc-detail').evaluate(element => { element.scrollTop = element.scrollHeight })
  await expect(saveError).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Tentar salvar novamente', exact: true })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await capture(page, testInfo, '07-save-failure-visible-phone')
  await page.setViewportSize(desktopViewport)
  await page.unroute('**/brackets/longsword/actions')
  const saveResponse = page.waitForResponse(response => response.url().endsWith(`${path}/actions`) && response.request().postDataJSON()?.action === 'save_match')
  await page.getByRole('button', { name: 'Tentar salvar novamente', exact: true }).click()
  expect((await saveResponse).ok()).toBeTruthy()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  let current = await readMatch(request, token, path, match.id)
  expect(current.match.exchanges.map((entry: { kind: string }) => entry.kind)).toEqual(expectedKinds)
  expect(current.match.score_a).toBe(3)
  expect(current.match.score_b).toBe(0)
  expect(current.match.confirmed).toBe(false)
  expect(current.match.finished_at).toBeNull()
  expect(current.bracket.standings.every((row: { fights: number }) => row.fights === 0)).toBeTruthy()
  await page.reload()
  await expect(page.getByRole('heading', { name: / × / })).toBeVisible()
  await expect(page.locator('.bc-score-side.bc-side-a strong')).toHaveText('3')
  await expect(page.getByText('5 de 7 assaltos', { exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Registro da luta' }).getByRole('row')).toHaveCount(6)
  const log = page.getByRole('table', { name: 'Registro da luta' })
  await expect(log.getByRole('row').nth(2).getByRole('cell').nth(1)).toHaveText('—')
  await page.getByRole('button', { name: 'Editar assalto 4', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Editar assalto 4' })
  await expect(editor.getByRole('combobox', { name: 'Atleta', exact: true })).toHaveValue('none')
  await expect(editor.getByRole('option', { name: '—', exact: true })).toHaveAttribute('value', 'none')
  await capture(page, testInfo, '08-scoreless-exchange-editor-desktop')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await expect(editor.getByRole('button', { name: 'Cancelar edição', exact: true }).last()).toHaveCSS('background-color', 'rgb(36, 40, 43)')
  await capture(page, testInfo, '09-scoreless-exchange-editor-phone-dark')
  await page.getByRole('button', { name: 'Cancelar edição', exact: true }).first().click()
  await page.setViewportSize(desktopViewport)
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await capture(page, testInfo, '10-automatic-saves-persist-after-reload')

  const audience = await browser.newContext({ baseURL: 'http://localhost:5174', locale: 'pt-BR' })
  try {
    await audience.addInitScript(() => localStorage.setItem('registrationLanguage', 'pt'))
    const guest = await audience.newPage()
    await guest.goto(`/tournaments/${id}/matches/${match.id}?discipline=longsword`)
    await expect(guest.locator('.bc-score-side.bc-side-a strong')).toHaveText('3')
    await expect(guest.getByRole('table', { name: 'Registro da luta' }).getByRole('row')).toHaveCount(6)
    await expect(guest.getByText('Placar provisório', { exact: true })).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Salvar placar provisório' })).toHaveCount(0)
    await capture(guest, testInfo, '09-audience-sees-saved-provisional-actions')
  } finally {
    await audience.close()
  }
  await page.getByRole('button', { name: 'Double', exact: true }).click()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  current = await readMatch(request, token, path, match.id)
  expect(current.match.exchanges).toHaveLength(6)
  expect(current.match.confirmed).toBe(false)
  await page.getByRole('button', { name: 'Remover assalto 6', exact: true }).click()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  expect((await readMatch(request, token, path, match.id)).match.exchanges).toHaveLength(5)
  await page.reload()
  await expect(page.getByText('5 de 7 assaltos', { exact: true })).toBeVisible()
})

test('returning from match details uses the previous bracket history and restores its scroll position', async ({ page, request }, testInfo) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Return Position', 'e2e-match-return-position')
  const { match, names } = await openPublishedMatch(request, token, path, body.revision)
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets?discipline=longsword`)
  const card = page.getByRole('button', { name: new RegExp(names[match.a]) }).first()
  await card.scrollIntoViewIfNeeded()
  const previousScroll = await page.evaluate(() => scrollY)
  expect(previousScroll).toBeGreaterThan(0)
  await card.click()
  await expect(page.getByRole('heading', { name: / × / })).toBeVisible()
  await page.getByRole('button', { name: 'Voltar às chaves', exact: true }).click()
  await expect(page).toHaveURL(`/staff/tournaments/${id}/brackets?discipline=longsword`)
  await expect(card).toBeInViewport()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(previousScroll - 40)
  await capture(page, testInfo, '10-return-to-bracket-scroll-position')
  await page.goForward()
  await expect(page.getByRole('heading', { name: / × / })).toBeVisible()
})

test('match action feedback uses floating themed toasts that dismiss automatically', async ({ page, request }, testInfo) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Action Feedback', 'e2e-match-action-feedback')
  const { match } = await openPublishedMatch(request, token, path, body.revision)
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets/matches/${match.id}?discipline=longsword`)
  await expect(page.getByRole('heading', { name: / × / })).toBeVisible()
  await page.getByRole('button', { name: 'Iniciar luta', exact: true }).click()
  await expect(page.getByRole('timer')).toBeVisible()
  let releaseSave!: () => void
  const saveGate = new Promise<void>(resolve => { releaseSave = resolve })
  await page.route('**/brackets/longsword/actions', async route => {
    if (route.request().postDataJSON()?.action === 'save_match') await saveGate
    await route.continue()
  })
  await page.getByRole('button', { name: 'Cabeça +3', exact: true }).first().click()
  const saving = page.getByRole('status').filter({ hasText: 'Salvando…' })
  await expect(saving).toHaveAttribute('aria-busy', 'true')
  await expect(saving.locator('svg')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar resultado', exact: true })).toBeDisabled()
  await capture(page, testInfo, '10-saving-toast-with-loader')
  releaseSave()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  await page.unroute('**/brackets/longsword/actions')
  await expect(page.locator('.bc-match-finish')).not.toContainText('Salvo')
  const liveScore = page.getByRole('status', { name: 'Placar da luta', exact: true })
  await expect(liveScore).toHaveText('3:0')
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(0)
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  const saved = page.getByText('Salvo', { exact: true })
  await expect(saved).toBeInViewport()
  await page.locator('.bc-detail-commands-body').evaluate(element => { element.scrollTop = element.scrollHeight })
  await expect(saved).toBeInViewport()
  await expect(liveScore).toBeInViewport()
  await saved.hover()
  await capture(page, testInfo, '11-success-toast-light-theme')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await capture(page, testInfo, '12-success-toast-dark-theme')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await page.getByRole('button', { name: 'Fechar aviso', exact: true }).click()
  await expect(saved).toHaveCount(0)
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Reiniciar luta', exact: true }).click()
  const restarted = page.getByText('Luta reiniciada. Inicie-a novamente antes de pontuar.', { exact: true })
  await expect(restarted).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Iniciar luta', exact: true })).toBeVisible()
  await capture(page, testInfo, '13-restart-toast-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.bc-detail').evaluate(element => { element.scrollTop = element.scrollHeight })
  await expect(restarted).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await capture(page, testInfo, '14-restart-toast-phone')
  await page.mouse.move(0, 0)
  await expect(restarted).toHaveCount(0, { timeout: 8000 })
})


test('staff confirm early only after accepting a warning and finish at seven exchanges without another prompt', async ({ page, request }, testInfo) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Early Match Finish', 'e2e-early-match-finish')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/brackets/matches/${opened.match.id}?discipline=longsword`)
  await page.getByRole('button', { name: 'Iniciar luta', exact: true }).click()
  await page.getByRole('button', { name: 'Cabeça +3', exact: true }).first().click()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  const confirm = page.getByRole('button', { name: 'Confirmar resultado', exact: true })
  await expect(confirm).toBeEnabled()
  await expect(page.getByLabel('Encerramento por tempo')).toHaveCount(0)
  let question = ''
  page.once('dialog', async dialog => { question = dialog.message(); await dialog.dismiss() })
  await confirm.click()
  expect(question).toBe('Ainda há tempo e assaltos disponíveis. Encerrar a luta agora?')
  expect((await readMatch(request, token, path, opened.match.id)).match.confirmed).toBe(false)
  await expect(page.getByText('Salvo', { exact: true })).toHaveCount(0, { timeout: 8000 })
  await expect(page.locator('.bc-match-finish')).not.toContainText('Salvo')
  await capture(page, testInfo, '15-early-finish-cancelled-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await confirm.scrollIntoViewIfNeeded()
  await expect(confirm).toHaveCSS('background-color', 'rgb(196, 138, 83)')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await capture(page, testInfo, '16-confirmation-without-persistent-text-phone-dark')
  page.once('dialog', dialog => dialog.accept())
  await confirm.click()
  await expect(page.getByRole('button', { name: 'Reabrir luta', exact: true })).toBeVisible()
  const early = (await readMatch(request, token, path, opened.match.id)).match
  expect(early.confirmed).toBe(true)
  expect(early.finished_at).not.toBeNull()
  expect(early).not.toHaveProperty('time_expired')

  const second = opened.body.state.qualification[0].matches.find((match: { id: number }) => match.id !== opened.match.id)
  await page.goto(`/staff/tournaments/${id}/brackets/matches/${second.id}?discipline=longsword`)
  await page.getByRole('button', { name: 'Iniciar luta', exact: true }).click()
  for (let count = 0; count < 7; count++) await page.getByRole('button', { name: 'Inconclusivo', exact: true }).click()
  await expect(page.getByText('7 de 7 assaltos', { exact: true })).toBeVisible()
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible()
  const questions: string[] = []
  page.on('dialog', async dialog => { questions.push(dialog.message()); await dialog.dismiss() })
  await page.getByRole('button', { name: 'Confirmar resultado', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta', exact: true })).toBeVisible()
  expect(questions).toEqual([])
  expect((await readMatch(request, token, path, second.id)).match.confirmed).toBe(true)
})
