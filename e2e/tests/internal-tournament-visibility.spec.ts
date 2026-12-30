import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { fixturePassword } from '../fixture-data'
import { StaffClient } from '../staff-client'
import { capture } from '../visual-evidence'

test.use({ trace: 'off' })

async function token(request: APIRequestContext, email: string) {
  const response = await request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' }, data: { email, password: fixturePassword },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).access_token as string
}

async function signIn(page: Page, email: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('button', { name: /Minha conta/ })).toBeVisible()
}

async function createTournament(request: APIRequestContext, admin: string, name: string, slug: string, startsAt: Date, endsAt: Date) {
  const response = await request.post('/api/staff/tournaments', {
    headers: { Authorization: `Bearer ${admin}` },
    data: {
      name, slug, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(), is_internal: true,
      bracket_settings: { qualification_format: 'swiss', finals_format: 'round_robin', disciplines: [{ discipline: 'longsword' }] },
    },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  return (await response.json()).id as number
}

test('members see an ended internal tournament and staff can start a future one early', async ({ browser, request }, testInfo) => {
  const admin = await token(request, 'administration-staff@example.test')
  const member = await token(request, 'authorization-member@example.test')
  const regular = await token(request, 'authorization-owner@example.test')
  const days = (offset: number) => new Date(Date.now() + offset * 86400000)
  const ended = await createTournament(request, admin, 'E2E Internal Ended', 'e2e-internal-ended', days(-7), days(-5))
  const future = await createTournament(request, admin, 'E2E Internal Early Start', 'e2e-internal-early-start', days(7), days(8))

  const staff = new StaffClient(request, admin, `/api/staff/tournaments/${ended}/brackets/longsword`)
  let bracket = await staff.addCompetitorBatch(0, [
    { name: 'Ana Interna', club: 'Guilda A' }, { name: 'Bia Interna', club: 'Guilda B' },
    { name: 'Caio Interno', club: 'Guilda A' }, { name: 'Duda Interna', club: 'Guilda B' },
  ])
  bracket = await staff.setRoundCount(bracket.revision, 1)
  bracket = await staff.generateRound(bracket.revision, 'internal-visibility')
  const match = bracket.state.qualification[0].matches[0]
  bracket = await staff.publishRound(await staff.roundId('qualification', 1), bracket.revision)
  bracket = await staff.startMatch(match.id, bracket.revision)
  await staff.recordResult(match.id, bracket.revision, [{ side: 'a', kind: 'head' }])

  const auth = (value: string) => ({ Authorization: `Bearer ${value}` })
  const endedMatch = `/api/tournaments/${ended}/matches/${match.id}`
  expect((await request.get(endedMatch, { headers: auth(member) })).status()).toBe(200)
  expect((await request.get(endedMatch, { headers: auth(admin) })).status()).toBe(200)
  expect((await request.get(endedMatch, { headers: auth(regular) })).status()).toBe(404)
  expect((await request.get(endedMatch)).status()).toBe(404)
  const futureBracket = `/api/tournaments/${future}/brackets/longsword`
  expect((await request.get(futureBracket, { headers: auth(member) })).status()).toBe(404)

  const memberContext = await browser.newContext({ baseURL: 'http://localhost:5174' })
  const adminContext = await browser.newContext({ baseURL: 'http://localhost:5174' })
  try {
    const memberPage = await memberContext.newPage()
    await signIn(memberPage, 'authorization-member@example.test')
    await memberPage.goto(`/tournaments/${ended}`)
    await expect(memberPage.getByRole('heading', { name: 'E2E Internal Ended' })).toBeVisible()
    await expect(memberPage.getByText('As chaves e os resultados estarão disponíveis quando a competição começar.')).toHaveCount(0)
    await memberPage.getByRole('link', { name: /Fase classificatória/ }).first().click()
    await expect(memberPage.getByText(/Ana Interna|Bia Interna|Caio Interno|Duda Interna/).first()).toBeVisible()
    await capture(memberPage, testInfo, '01-member-ended-internal-round')

    await memberPage.goto(`/tournaments/${future}`)
    await expect(memberPage.getByText('As chaves e os resultados estarão disponíveis quando a competição começar.')).toBeVisible()
    await capture(memberPage, testInfo, '02-member-future-internal-tournament')

    const adminPage = await adminContext.newPage()
    await signIn(adminPage, 'administration-staff@example.test')
    await adminPage.goto(`/staff/tournaments/${future}`)
    await expect(adminPage.getByText('A data de início será alterada para hoje.')).toBeVisible()
    const patch = adminPage.waitForResponse(response => response.url().endsWith(`/api/staff/tournaments/${future}`) && response.request().method() === 'PATCH')
    await adminPage.getByRole('button', { name: 'Iniciar torneio agora' }).click()
    const started = await patch
    expect(started.ok()).toBeTruthy()
    expect(Object.keys(started.request().postDataJSON())).toEqual(['starts_at'])
    const persisted = await (await request.get(`/api/tournaments/${future}`, { headers: auth(member) })).json()
    expect(Math.abs(Date.now() - Date.parse(persisted.starts_at))).toBeLessThan(60000)
    expect((await request.get(futureBracket, { headers: auth(member) })).status()).toBe(200)
    await memberPage.reload()
    await expect(memberPage.getByRole('link', { name: /Fase classificatória/ }).first()).toBeVisible()
    await capture(memberPage, testInfo, '03-member-internal-tournament-started-early')
  } finally {
    await memberContext.close()
    await adminContext.close()
  }
})
