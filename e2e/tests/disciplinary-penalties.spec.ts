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
  body = await act(request, token, path, { action: 'generate_round', revision: body.revision, pairing_seed: 'disciplinary-cards' })
  const round = body.state.qualification[0]
  body = await act(request, token, path, {
    action: 'publish_round', revision: body.revision, phase: 'qualification', round_number: 1, publication_authorized: true,
  })
  return { body, match: round.matches[0], names: Object.fromEntries(body.state.participants.map((person: { id: number; name: string }) => [person.id, person.name])) }
}

test('staff manage yellow, red and black cards and viewers see current sanctions', async ({ page, request, browser }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Disciplinary Cards', 'e2e-disciplinary-cards')
  const opened = await openPublishedMatch(request, token, path, body.revision)
  const match = opened.match
  const athleteA = opened.names[match.a]
  const athleteB = opened.names[match.b]

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await page.getByRole('button', { name: new RegExp(athleteA) }).first().click()
  await expect(page.getByRole('heading', { name: 'Detalhes da luta' })).toBeVisible()

  for (const deduction of ['3', '3', '3']) {
    await page.getByLabel(`Desconto do cartão de ${athleteA} (atleta A)`).selectOption(deduction)
    await page.getByRole('button', { name: `Adicionar penalidade para ${athleteA} (atleta A)` }).click()
    await expect(page.getByText('Penalidade salva.')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
  await page.getByRole('button', { name: 'Tronco +2' }).first().click()
  await expect(page.locator('.bc-score-side.bc-side-a strong')).toHaveText('-1')
  await page.getByLabel('Encerramento por tempo').check()
  await page.getByRole('button', { name: 'Salvar placar provisório' }).click()
  await expect(page.getByText('Placar provisório salvo.')).toBeVisible()
  await capture(page, testInfo, '01-three-yellow-cards-net-minus-one')

  await page.getByLabel(`Cor do cartão de ${athleteA} (atleta A)`).selectOption('red')
  await page.getByLabel(`Desconto do cartão de ${athleteA} (atleta A)`).selectOption('3')
  await page.getByLabel(`Contexto privado de ${athleteA} (atleta A)`).fill('staff only note')
  await page.getByRole('button', { name: `Adicionar penalidade para ${athleteA} (atleta A)` }).click()
  await expect(page.getByText(`${athleteA} recebeu um cartão que encerra a luta.`)).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Confirmar resultado' }).click()
  await expect(page.getByText('Vitória imposta por cartão. O placar parcial foi preservado.')).toBeVisible()
  await expect(page.getByRole('dialog').getByText(athleteB, { exact: true }).first()).toBeVisible()
  await capture(page, testInfo, '02-red-card-imposes-defeat-while-leading')

  const audience = await browser.newContext({ baseURL: 'http://localhost:5174' })
  const guest = await audience.newPage()
  await guest.goto(`/tournaments/${id}?view=qualification&modality=longsword`)
  await guest.getByRole('button', { name: /Rodada 1/ }).click()
  await guest.getByRole('button', { name: new RegExp(athleteA) }).first().click()
  await expect(guest.getByText('Cartão vermelho', { exact: true })).toBeVisible()
  await expect(guest.getByText('staff only note')).toHaveCount(0)
  const publicCompetition = await request.get(`/api/tournaments/${id}/competition/longsword`)
  expect(publicCompetition.ok()).toBeTruthy()
  const publicBody = await publicCompetition.json()
  expect(JSON.stringify(publicBody)).not.toContain('birth_date')
  expect(JSON.stringify(publicBody)).not.toContain('staff only note')
  expect(JSON.stringify(publicBody)).not.toContain('issued_by_user_id')
  await capture(guest, testInfo, '03-audience-sees-red-card-without-private-context')
  await audience.close()

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Reabrir luta' }).click()
  await expect(page.getByText('Luta reaberta.')).toBeVisible()
  await page.getByRole('button', { name: 'Fechar detalhes da luta' }).click()

  await page.getByLabel('Atleta').selectOption({ label: athleteB })
  await page.getByLabel('Cor').selectOption('black')
  await page.getByRole('button', { name: 'Adicionar penalidade fora da luta' }).click()
  await expect(page.getByText('Desqualificado nesta modalidade')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Desqualificado nesta modalidade')).toBeVisible()
  await capture(page, testInfo, '04-black-card-disqualifies-athlete')

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Excluir penalidade' }).last().click()
  await expect(page.getByText('Desqualificado nesta modalidade')).toHaveCount(0)

  await page.getByLabel('Atleta').selectOption({ label: athleteA })
  await page.getByLabel('Cor').selectOption('red')
  await page.getByLabel('Fase').selectOption('qualification')
  await page.getByLabel('Desconto').selectOption('2')
  await page.getByRole('button', { name: 'Adicionar penalidade fora da luta' }).click()
  await expect(page.getByText('Desconto de 2 no ranking da fase Classificatória')).toBeVisible()
  await capture(page, testInfo, '05-outside-qualification-red-card')
})

test('staff invalidate a later phase after a correction and publish again', async ({ page, request }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Disciplinary Correction', 'e2e-disciplinary-correction')
  let current = await act(request, token, path, { action: 'set_round_count', revision: body.revision, qualification_round_count: 1 })
  current = await act(request, token, path, { action: 'generate_round', revision: current.revision, pairing_seed: 'correction-round' })
  current = await act(request, token, path, {
    action: 'publish_round', revision: current.revision, phase: 'qualification', round_number: 1, publication_authorized: true,
  })
  for (const match of current.state.qualification[0].matches) {
    current = await act(request, token, path, {
      action: 'save_match',
      revision: current.revision,
      phase: 'qualification',
      round_number: 1,
      match_id: match.id,
      exchanges: [
        { side: 'a', kind: 'head', seconds: 10 },
        { side: 'a', kind: 'torso', seconds: 20 },
      ],
      time_expired: true,
      confirmed: true,
      outcome: 'normal',
    })
  }
  current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'qualification', round_number: 1 })
  current = await act(request, token, path, { action: 'generate_finals', revision: current.revision })
  expect(current.state.finals.length).toBeGreaterThan(0)

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await expect(page.getByRole('button', { name: 'Invalidar fase final' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Invalidar fase final' }).click()
  await expect(page.getByRole('button', { name: 'Gerar fase final' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: /Final · Rodada/ })).toHaveCount(0)
  await capture(page, testInfo, '06-finals-invalidated-after-correction')
})
