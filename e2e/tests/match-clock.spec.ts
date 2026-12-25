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
        modalities: [{ modality: 'longsword', points: { limbs: 1, torso: 2, head: 3 }, match_time_limit_seconds: 120 }],
      },
    },
  })
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id as number
  const path = `/api/staff/tournaments/${id}/competition/longsword`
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
  const competition = await response.json()
  const match = competition.state.qualification[0].matches.find((candidate: { id: number }) => candidate.id === matchId)
  return { competition, match }
}

async function openMatch(page: Page, athlete: string) {
  await page.getByRole('button', { name: new RegExp(athlete) }).first().click()
  await expect(page.getByRole('heading', { name: 'Detalhes da luta' })).toBeVisible()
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
  await page.goto(`/staff/tournaments/${id}/competition`)
  await openMatch(page, athleteA)
  await expect(page.getByRole('button', { name: 'Cabeça +3' }).first()).toBeDisabled()
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.locator('.bc-detail').getByText('Em andamento', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cabeça +3' }).first()).toBeEnabled()

  let saves = 0
  await page.route('**/competition/longsword/actions', async route => {
    if (!route.request().postData()?.includes('save_match')) return route.continue()
    saves += 1
    await new Promise(resolve => setTimeout(resolve, 1500))
    if (saves === 1) return route.abort()
    return route.continue()
  })
  const beforeEntry = await page.evaluate(() => Date.now())
  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await page.getByRole('button', { name: 'Salvar placar provisório' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Salvar placar provisório' }).click()
  await expect(page.getByText('Placar provisório salvo.')).toBeVisible()
  await page.unroute('**/competition/longsword/actions')

  let current = await readMatch(request, token, path, match.id)
  const firstEntry = current.match.exchanges[0]
  expect(firstEntry.occurred_at).not.toBeNull()
  expect(Math.abs(Date.parse(firstEntry.occurred_at) - beforeEntry)).toBeLessThan(2000)

  await page.getByRole('button', { name: 'Cabeça +3' }).nth(1).click()
  await page.getByRole('button', { name: `Amarelo −1 para ${athleteB} (atleta B)` }).click()
  await expect(page.getByText('Penalidade salva.')).toBeVisible()
  current = await readMatch(request, token, path, match.id)
  expect(current.match.exchanges).toHaveLength(2)
  const secondEntry = current.match.exchanges[1]
  expect(secondEntry.occurred_at).not.toBeNull()
  const card = current.competition.state.penalties.find((penalty: { match_id: number; competitor_id: number }) => penalty.match_id === match.id && penalty.competitor_id === match.b)
  expect(card.occurred_at).not.toBeNull()
  expect(Date.parse(card.occurred_at)).toBeGreaterThanOrEqual(Date.parse(secondEntry.occurred_at))

  await page.reload()
  await openMatch(page, athleteA)
  const startedAt = current.match.started_at as string
  await expect(page.getByRole('textbox', { name: 'Tempo do assalto 1, segundos desde o início' })).toHaveValue(String(offsetOf(startedAt, firstEntry.occurred_at)))
  await expect(page.getByRole('textbox', { name: 'Tempo do assalto 2, segundos desde o início' })).toHaveValue(String(offsetOf(startedAt, secondEntry.occurred_at)))
  await capture(page, testInfo, '00-entry-times-after-reload')

  const corrected = offsetOf(startedAt, firstEntry.occurred_at) + 30
  await page.getByRole('textbox', { name: 'Tempo do assalto 1, segundos desde o início' }).fill(String(corrected))
  await page.getByRole('button', { name: 'Salvar placar provisório' }).click()
  await expect(page.getByText('Placar provisório salvo.')).toBeVisible()
  current = await readMatch(request, token, path, match.id)
  expect(Date.parse(current.match.exchanges[0].occurred_at) - Date.parse(startedAt)).toBe(corrected * 1000)
  expect(current.match.exchanges[1].occurred_at).toBe(secondEntry.occurred_at)
})

test('match clock passes zero, keeps a manual expiry override and freezes when the result is confirmed', async ({ page, request }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Limit', 'e2e-match-clock-limit')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]

  await page.clock.install({ time: new Date() })
  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await openMatch(page, athleteA)
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.getByRole('timer')).toBeVisible()

  await page.clock.runFor(125_000)
  await expect.poll(() => clockSeconds(page)).toBeLessThan(0)
  const expiry = page.getByLabel('Encerramento por tempo')
  await expect(expiry).toBeChecked()
  await expiry.uncheck()
  await page.clock.runFor(5_000)
  await expect(expiry).not.toBeChecked()
  await capture(page, testInfo, '01-clock-past-zero-with-manual-expiry-override')

  const before = await clockSeconds(page)
  await page.getByRole('button', { name: '+10s' }).click()
  const after = await clockSeconds(page)
  expect(after - before).toBeGreaterThanOrEqual(10)
  expect(after - before).toBeLessThanOrEqual(13)

  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await expect.poll(async () => Number(await page.getByRole('textbox', { name: 'Tempo do assalto 1, segundos desde o início' }).inputValue())).toBeGreaterThanOrEqual(120)

  await expiry.check()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()
  let current = await readMatch(request, token, path, match.id)
  const finishedAt = current.match.finished_at as string
  expect(finishedAt).toBeTruthy()

  const frozen = await page.getByRole('timer').locator('strong').innerText()
  await page.clock.runFor(30_000)
  await expect(page.getByRole('timer').locator('strong')).toHaveText(frozen)

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Reabrir luta' }).click()
  await expect(page.getByText('Luta reaberta.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Tempo do assalto 1, segundos desde o início' }).fill('90')
  await page.getByRole('button', { name: 'Salvar placar provisório' }).click()
  await expect(page.getByText('Placar provisório salvo.')).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()

  current = await readMatch(request, token, path, match.id)
  expect(current.match.finished_at).toBe(finishedAt)
  expect(current.match.started_at).toBeTruthy()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
})

test('pre-fight absence confirms without a clock and records its finish', async ({ page, request }) => {
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Match Clock Absence', 'e2e-match-clock-absence')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await openMatch(page, athleteA)
  await expect(page.getByRole('timer')).toHaveCount(0)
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

  const audience = await browser.newContext({ baseURL: 'http://localhost:5174', viewport: { width: 1280, height: 720 } })
  const guest = await audience.newPage()
  const openAudienceMatch = async (target: Page, round = /Rodada 1/) => {
    await target.goto(`/tournaments/${id}?view=qualification&modality=longsword`)
    await target.getByRole('button', { name: round }).click()
    await target.getByRole('button', { name: new RegExp(athleteA) }).first().click()
  }

  await openAudienceMatch(guest)
  await expect(guest.getByRole('dialog')).toBeVisible()
  await expect(guest.locator('.bc-match-timing')).toHaveCount(0)

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await openMatch(page, athleteA)
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.locator('.bc-detail').getByText('Em andamento', { exact: true })).toBeVisible()

  await openAudienceMatch(guest)
  await expect(guest.locator('.bc-match-timing')).toBeVisible()
  await expect(guest.getByRole('timer')).toHaveCount(0)
  await expect(guest.getByRole('button', { name: '+10s' })).toHaveCount(0)
  const running = await audienceDuration(guest)
  await expect.poll(() => audienceDuration(guest)).toBeGreaterThan(running)
  await expect(guest.locator('.bc-match-duration').first()).toBeVisible()

  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await page.getByLabel('Encerramento por tempo').check()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir luta' })).toBeVisible()

  await openAudienceMatch(guest)
  await expect(guest.locator('.bc-match-timing dd').nth(1)).not.toHaveText('Não encerrada')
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
  expect(await phoneGuest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await capture(phoneGuest, testInfo, '05-audience-timing-phone-english')
  await phone.close()
  await audience.close()
})
