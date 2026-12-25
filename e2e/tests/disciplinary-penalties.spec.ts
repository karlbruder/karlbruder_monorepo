import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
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
  await page.getByRole('button', { name: 'Iniciar luta' }).click()
  await expect(page.locator('.bc-detail').getByText('Em andamento', { exact: true })).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: `Desconto do cartão de amarelo · ${athleteA} (atleta A)` })).toHaveValue('-1')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('spinbutton', { name: `Desconto do cartão de amarelo · ${athleteA} (atleta A)` }).scrollIntoViewIfNeeded()
  await capture(page, testInfo, '00-card-controls-phone')
  await page.setViewportSize({ width: 1280, height: 720 })

  await page.getByRole('spinbutton', { name: `Desconto do cartão de amarelo · ${athleteA} (atleta A)` }).fill('-3')
  for (const deduction of ['3', '3', '3']) {
    await page.getByRole('button', { name: `Amarelo −${deduction} para ${athleteA} (atleta A)` }).click()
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

  const currentResponse = await request.get(path, { headers: { Authorization: `Bearer ${token}` } })
  expect(currentResponse.ok()).toBeTruthy()
  const current = await currentResponse.json()
  const yellow = current.state.penalties.find((penalty: { color: string }) => penalty.color === 'yellow')
  const otherMatch = current.state.qualification[0].matches.find((candidate: { id: number }) => candidate.id !== match.id)
  const moved = await request.patch(`${path}/penalties/${yellow.id}`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { revision: current.revision, competitor_id: otherMatch.a, color: 'yellow', deduction: 3, match_id: otherMatch.id },
  })
  expect(moved.status()).toBe(409)
  const afterRejectedEdit = await request.get(path, { headers: { Authorization: `Bearer ${token}` } })
  const unchanged = await afterRejectedEdit.json()
  expect(unchanged.state.penalties).toHaveLength(3)
  expect(unchanged.state.qualification[0].matches.find((candidate: { id: number }) => candidate.id === match.id).score_a).toBe(-1)

  await page.getByRole('spinbutton', { name: `Desconto do cartão de vermelho · ${athleteA} (atleta A)` }).fill('-3')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: `Vermelho −3 para ${athleteA} (atleta A)` }).click()
  await page.getByRole('button', { name: 'Editar penalidade' }).last().click()
  const penaltyEditor = page.getByRole('dialog', { name: 'Editar penalidade' })
  await penaltyEditor.getByLabel('Contexto privado').fill('staff only note')
  await expect(penaltyEditor.getByRole('spinbutton', { name: 'Desconto' })).toHaveValue('-3')
  await capture(page, testInfo, '02-penalty-editor-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(penaltyEditor.getByLabel('Contexto privado')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await capture(page, testInfo, '03-penalty-editor-phone')
  await page.setViewportSize({ width: 1280, height: 720 })
  await penaltyEditor.getByRole('button', { name: 'Salvar penalidade' }).click()
  await expect(page.getByText('staff only note')).toBeVisible()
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

  // The reopened match is in progress, so its athletes take cards there.
  await page.getByLabel('Atleta').selectOption({ label: athleteB })
  await page.getByLabel('Cor').selectOption('black')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Adicionar penalidade fora da luta' }).click()
  await expect(page.getByText('Registre o cartão preto nessa luta.')).toBeVisible()

  await page.getByLabel('Atleta').selectOption({ label: opened.names[otherMatch.a] })
  await page.getByLabel('Cor').selectOption('black')
  page.once('dialog', dialog => dialog.accept())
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
  page.once('dialog', dialog => dialog.accept())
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
    current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: match.id })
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

for (const resolution of ['repeat', 'manual'] as const) {
  test(`staff resolve a circular final tie using ${resolution === 'repeat' ? 'another round robin' : 'a confirmed order'}`, async ({ page, request }, testInfo) => {
    test.setTimeout(180000)
    const token = await staffToken(request)
    const { id, path, body } = await createDiscipline(request, token, `E2E Final Tie ${resolution}`, `e2e-final-tie-${resolution}`)
    let current = await act(request, token, path, { action: 'set_round_count', revision: body.revision, qualification_round_count: 1 })
    current = await act(request, token, path, { action: 'generate_round', revision: current.revision, pairing_seed: `final-tie-${resolution}` })
    current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase: 'qualification', round_number: 1, publication_authorized: true })
    for (const fight of current.state.qualification[0].matches) {
      current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id })
      current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id, exchanges: [{ side: 'a', kind: 'head', seconds: 10 }], time_expired: true, confirmed: true, outcome: 'normal' })
    }
    current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'qualification', round_number: 1 })
    current = await act(request, token, path, { action: 'generate_finals', revision: current.revision })
    const [a, b, c, d] = current.state.participants.map((person: { id: number }) => person.id)
    const circularWinner = (x: number, y: number) => {
      if (x === d || y === d) return x === d ? y : x
      if ([x, y].includes(a) && [x, y].includes(b)) return a
      if ([x, y].includes(b) && [x, y].includes(c)) return b
      return c
    }
    async function finishRounds(phase: 'finals' | 'final_ties', roundNumbers: number[], winner: (a: number, b: number) => number) {
      for (const roundNumber of roundNumbers) {
        current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase, round_number: roundNumber, publication_authorized: true })
        const fights = current.state[phase].find((round: { number: number }) => round.number === roundNumber).matches
        for (const fight of fights) {
          current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase, round_number: roundNumber, match_id: fight.id })
          current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase, round_number: roundNumber, match_id: fight.id, exchanges: [{ side: fight.a === winner(fight.a, fight.b) ? 'a' : 'b', kind: 'head', seconds: 10 }], time_expired: true, confirmed: true, outcome: 'normal' })
        }
        current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase, round_number: roundNumber })
      }
    }
    await finishRounds('finals', [1, 2, 3], circularWinner)
    const ordinaryPoints = Object.fromEntries(current.final_standings.map((standing: { id: number; units: number }) => [standing.id, standing.units]))
    await signIn(page)
    await page.goto(`/staff/tournaments/${id}/competition`)
    let generated = page.waitForResponse(response => response.url().endsWith('/competition/longsword/actions') && response.request().postDataJSON()?.action === 'generate_ties')
    await page.getByRole('button', { name: 'Gerar desempate final' }).click()
    expect((await generated).ok()).toBeTruthy()
    current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
    expect(current.state.tie_break_sets).toHaveLength(1)
    await finishRounds('final_ties', current.state.final_ties.map((round: { number: number }) => round.number), circularWinner)
    await page.reload()
    if (resolution === 'repeat') {
      generated = page.waitForResponse(response => response.url().endsWith('/competition/longsword/actions') && response.request().postDataJSON()?.action === 'generate_ties')
      await page.getByRole('button', { name: 'Gerar desempate final' }).click()
      expect((await generated).ok()).toBeTruthy()
      current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
      expect(current.state.tie_break_sets).toHaveLength(2)
      expect(current.state.tie_break_sets[1].previous_id).toBe(current.state.tie_break_sets[0].id)
      const laterRounds = current.state.final_ties.filter((round: { closed: boolean }) => !round.closed).map((round: { number: number }) => round.number)
      await finishRounds('final_ties', laterRounds, (x, y) => [a, b, c].find(person => person === x || person === y)!)
      await page.reload()
    } else {
      await page.getByRole('button', { name: /Resolver empate manualmente · Final/ }).click()
      const panel = page.getByRole('region', { name: 'Resolver empate manualmente' })
      await panel.getByRole('button', { name: 'Cancelar resolução' }).click()
      await expect(panel).toHaveCount(0)
      await page.getByRole('button', { name: /Resolver empate manualmente · Final/ }).click()
      await expect(panel).toBeVisible()
      await capture(page, testInfo, '06-final-manual-order-desktop')
      await page.setViewportSize({ width: 390, height: 844 })
      await panel.scrollIntoViewIfNeeded()
      await expect(panel).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
      await capture(page, testInfo, '06-final-manual-order-phone')
      await page.setViewportSize({ width: 1280, height: 720 })
      await panel.getByRole('button', { name: 'Descer' }).first().click()
      page.once('dialog', dialog => dialog.accept())
      await panel.getByRole('button', { name: 'Usar esta ordem' }).click()
      await expect(panel).toHaveCount(0)
      current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
      expect(current.state.tie_break_sets[0].manual_order).toHaveLength(3)
      await page.reload()
      expect((await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()).state.tie_break_sets[0].manual_order).toEqual(current.state.tie_break_sets[0].manual_order)
    }
    expect(Object.fromEntries(current.final_standings.map((standing: { id: number; units: number }) => [standing.id, standing.units]))).toEqual(ordinaryPoints)
    const published = page.waitForResponse(response => response.url().endsWith('/competition/longsword/actions') && response.request().postDataJSON()?.action === 'publish_results')
    await page.getByRole('button', { name: 'Publicar classificação final' }).click()
    expect((await published).ok()).toBeTruthy()
    await expect(page.getByRole('button', { name: 'Publicar classificação final' })).toBeDisabled()
    await capture(page, testInfo, `07-final-tie-${resolution}-resolved`)
    if (resolution === 'manual') {
      current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
      const first = current.state.final_ties[0]
      current = await act(request, token, path, { action: 'reopen_match', revision: current.revision, phase: 'final_ties', round_number: first.number, match_id: first.matches[0].id })
      expect(current.state.tie_break_sets[0].manual_order).toBeNull()
      expect(current.state.completed).toBe(false)
    }
  })
}

for (const resolution of ['repeat', 'manual'] as const) {
  test(`staff resolve a circular tag tie using ${resolution === 'repeat' ? 'another round robin' : 'a confirmed order'}`, async ({ page, request }, testInfo) => {
    test.setTimeout(180000)
    const token = await staffToken(request)
    const fixture = fixtureData().tag_tie_breaks[resolution]
    const path = `/api/staff/tournaments/${fixture.tournament_id}/competition/longsword`
    let current = await act(request, token, path, { action: 'import', revision: 0, pass_ids: [fixture.pass_id], registration_ids: fixture.registration_ids })
    const tagged = current.state.participants.filter((person: { tags: string[] }) => person.tags.includes('Veteran fixture')).map((person: { id: number }) => person.id)
    expect(tagged).toHaveLength(3)
    const [a, b, c] = tagged
    current = await act(request, token, path, { action: 'set_round_count', revision: current.revision, qualification_round_count: 1 })
    current = await act(request, token, path, { action: 'generate_round', revision: current.revision, pairing_seed: `tag-tie-${resolution}` })
    current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase: 'qualification', round_number: 1, publication_authorized: true })
    for (const fight of current.state.qualification[0].matches) {
      current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id })
      current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id, exchanges: [{ side: 'a', kind: 'head', seconds: 10 }, { side: 'b', kind: 'head', seconds: 20 }], time_expired: true, confirmed: true, outcome: 'normal' })
    }
    current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'qualification', round_number: 1 })
    const ordinaryPoints = Object.fromEntries(current.standings.map((standing: { id: number; units: number }) => [standing.id, standing.units]))
    const circularWinner = (x: number, y: number) => {
      if ([x, y].includes(a) && [x, y].includes(b)) return a
      if ([x, y].includes(b) && [x, y].includes(c)) return b
      return c
    }
    async function finishTies(roundNumbers: number[], winner: (a: number, b: number) => number) {
      for (const roundNumber of roundNumbers) {
        current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase: 'tag_ties', round_number: roundNumber, publication_authorized: true })
        const fights = current.state.tag_ties.find((round: { number: number }) => round.number === roundNumber).matches
        for (const fight of fights) {
          current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'tag_ties', round_number: roundNumber, match_id: fight.id })
          current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase: 'tag_ties', round_number: roundNumber, match_id: fight.id, exchanges: [{ side: fight.a === winner(fight.a, fight.b) ? 'a' : 'b', kind: 'head', seconds: 10 }], time_expired: true, confirmed: true, outcome: 'normal' })
        }
        current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'tag_ties', round_number: roundNumber })
      }
    }
    await signIn(page)
    await page.goto(`/staff/tournaments/${fixture.tournament_id}/competition`)
    let generated = page.waitForResponse(response => response.url().endsWith('/competition/longsword/actions') && response.request().postDataJSON()?.action === 'generate_ties')
    await page.getByRole('button', { name: 'Gerar desempate de chave' }).click()
    expect((await generated).ok()).toBeTruthy()
    current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
    expect(current.state.tie_break_sets[0].tag).toBe('Veteran fixture')
    await finishTies(current.state.tag_ties.map((round: { number: number }) => round.number), circularWinner)
    await page.reload()
    let winner: number
    if (resolution === 'repeat') {
      generated = page.waitForResponse(response => response.url().endsWith('/competition/longsword/actions') && response.request().postDataJSON()?.action === 'generate_ties')
      await page.getByRole('button', { name: 'Gerar desempate de chave' }).click()
      expect((await generated).ok()).toBeTruthy()
      current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
      expect(current.state.tie_break_sets).toHaveLength(2)
      await finishTies(current.state.tag_ties.filter((round: { closed: boolean }) => !round.closed).map((round: { number: number }) => round.number), (x, y) => [a, b, c].find(person => person === x || person === y)!)
      winner = a
    } else {
      await page.getByRole('button', { name: /Resolver empate manualmente · Veteran fixture/ }).click()
      const panel = page.getByRole('region', { name: 'Resolver empate manualmente' })
      await expect(panel).toBeVisible()
      await capture(page, testInfo, '07-tag-manual-order-desktop')
      await page.setViewportSize({ width: 390, height: 844 })
      await panel.scrollIntoViewIfNeeded()
      await expect(panel).toBeVisible()
      await capture(page, testInfo, '07-tag-manual-order-phone')
      await page.setViewportSize({ width: 1280, height: 720 })
      await panel.getByRole('button', { name: 'Descer' }).first().click()
      page.once('dialog', dialog => dialog.accept())
      await panel.getByRole('button', { name: 'Usar esta ordem' }).click()
      await expect(panel).toHaveCount(0)
      current = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
      winner = current.state.tie_break_sets[0].manual_order[0]
      await page.reload()
    }
    const reloaded = await (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
    expect(reloaded.tag_standings['Veteran fixture'][0].id).toBe(winner)
    expect(Object.fromEntries(reloaded.standings.map((standing: { id: number; units: number }) => [standing.id, standing.units]))).toEqual(ordinaryPoints)
    const publicState = await (await request.get(`/api/tournaments/${fixture.tournament_id}/competition/longsword`)).json()
    expect(publicState.tag_standings['Veteran fixture'][0].id).toBe(winner)
    expect(publicState.state).not.toHaveProperty('tie_break_sets')
    expect(publicState).not.toHaveProperty('manual_tie_options')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Operação da competição' })).toBeVisible()
    await capture(page, testInfo, `08-tag-tie-${resolution}-resolved`)
    if (resolution === 'manual') {
      const first = reloaded.state.tag_ties[0]
      current = await act(request, token, path, { action: 'reopen_match', revision: reloaded.revision, phase: 'tag_ties', round_number: first.number, match_id: first.matches[0].id })
      expect(current.state.tie_break_sets[0].manual_order).toBeNull()
      const unresolved = await (await request.get(`/api/tournaments/${fixture.tournament_id}/competition/longsword`)).json()
      expect(unresolved.tag_standings['Veteran fixture'].slice(0, 3).map((row: { display_rank: number }) => row.display_rank)).toEqual([1, 1, 1])
    }
  })
}

test('staff publish a final with a disqualified finalist and order the tied replacements', async ({ page, request, browser }, testInfo) => {
  test.setTimeout(180000)
  const token = await staffToken(request)
  const { id, path, body } = await createDiscipline(request, token, 'E2E Promoted Finalist', 'e2e-promoted-finalist')
  let current = await act(request, token, path, {
    action: 'import_csv', revision: body.revision,
    competitors: [{ name: 'Enzo', club: 'Clube E' }, { name: 'Fabi', club: 'Clube F' }],
  })
  current = await act(request, token, path, { action: 'set_round_count', revision: current.revision, qualification_round_count: 1 })
  current = await act(request, token, path, { action: 'generate_round', revision: current.revision, pairing_seed: 'promoted-finalist' })
  current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase: 'qualification', round_number: 1, publication_authorized: true })
  const fights = current.state.qualification[0].matches
  // Different margins decide the fourth finalist. The other two losers stay level on ranking points.
  for (const [index, fight] of fights.entries()) {
    const exchanges = Array.from({ length: index + 1 }, (_, number) => ({ side: 'a', kind: 'head', seconds: number + 1 }))
    current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id })
    current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase: 'qualification', round_number: 1, match_id: fight.id, exchanges, time_expired: true, confirmed: true, outcome: 'normal' })
  }
  current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'qualification', round_number: 1 })
  current = await act(request, token, path, { action: 'generate_finals', revision: current.revision })
  const seeds: number[] = [fights[2].a, fights[1].a, fights[0].a, fights[0].b]
  for (const roundNumber of [1, 2, 3]) {
    current = await act(request, token, path, { action: 'publish_round', revision: current.revision, phase: 'finals', round_number: roundNumber, publication_authorized: true })
    for (const fight of current.state.finals[roundNumber - 1].matches) {
      const side = seeds.indexOf(fight.a) < seeds.indexOf(fight.b) ? 'a' : 'b'
      current = await act(request, token, path, { action: 'start_match', revision: current.revision, phase: 'finals', round_number: roundNumber, match_id: fight.id })
      current = await act(request, token, path, { action: 'save_match', revision: current.revision, phase: 'finals', round_number: roundNumber, match_id: fight.id, exchanges: [{ side, kind: 'head', seconds: 10 }], time_expired: true, confirmed: true, outcome: 'normal' })
    }
    current = await act(request, token, path, { action: 'close_round', revision: current.revision, phase: 'finals', round_number: roundNumber })
  }
  const names: Record<number, string> = Object.fromEntries(current.state.participants.map((person: { id: number; name: string }) => [person.id, person.name]))
  const disqualified = names[seeds[0]]
  const promoted = names[fights[2].b]

  await signIn(page)
  await page.goto(`/staff/tournaments/${id}/competition`)
  await page.getByLabel('Atleta').selectOption({ label: disqualified })
  await page.getByLabel('Cor').selectOption('black')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Adicionar penalidade fora da luta' }).click()
  await expect(page.getByText('Desqualificado nesta modalidade')).toBeVisible()
  await page.getByRole('button', { name: 'Publicar classificação final' }).click()
  const panel = page.locator('section', { has: page.locator('.bc-remaining-order') }).last()
  await expect(panel.getByRole('listitem')).toHaveCount(5)
  await panel.getByRole('listitem').nth(3).getByRole('button', { name: 'Descer' }).click()
  await expect(panel.getByRole('listitem').nth(3)).toContainText(promoted)
  await capture(page, testInfo, '09-promotion-tie-manual-order')
  await panel.getByRole('button', { name: 'Usar esta ordem' }).click()
  await expect(page.getByRole('button', { name: 'Publicar classificação final' })).toBeDisabled()

  const audience = await browser.newContext({ baseURL: 'http://localhost:5174' })
  const guest = await audience.newPage()
  await guest.goto(`/tournaments/${id}?view=results&modality=longsword`)
  const rows = guest.getByRole('row')
  await expect(rows).toHaveCount(5)
  await expect(rows.nth(4)).toContainText(promoted)
  await expect(guest.getByRole('table')).not.toContainText(disqualified)
  await capture(guest, testInfo, '10-audience-standings-include-promoted-athlete')
  await audience.close()
})

for (const card of [
  { color: 'black', button: 'Preto', question: 'cartão preto' },
  { color: 'red', button: 'Vermelho −1', question: 'cartão vermelho' },
]) {
  test(`staff confirm a ${card.color} card and keep the unsaved score of the fight`, async ({ page, request }, testInfo) => {
    test.setTimeout(180000)
    const token = await staffToken(request)
    const { id, path, body } = await createDiscipline(request, token, `E2E Unsaved ${card.color}`, `e2e-unsaved-${card.color}`)
    const { match, names } = await openPublishedMatch(request, token, path, body.revision)
    const athlete = names[match.a]
    const read = async () => (await request.get(path, { headers: { Authorization: `Bearer ${token}` } })).json()
    const fight = async () => (await read()).state.qualification[0].matches.find((item: { id: number }) => item.id === match.id)

    await signIn(page)
    await page.goto(`/staff/tournaments/${id}/competition`)
    await page.getByRole('button', { name: new RegExp(athlete) }).first().click()
    await page.getByRole('button', { name: 'Iniciar luta' }).click()
    await page.getByRole('button', { name: 'Cabeça +3' }).first().click()
    const give = page.getByRole('button', { name: `${card.button} para ${athlete} (atleta A)` })

    const questions: string[] = []
    page.once('dialog', dialog => { questions.push(dialog.message()); return dialog.dismiss() })
    await give.click()
    await expect.poll(() => questions.length).toBe(1)
    expect(questions[0]).toContain(card.question)
    expect((await read()).state.penalties).toHaveLength(0)
    expect((await fight()).exchanges).toHaveLength(0)

    page.once('dialog', dialog => dialog.accept())
    await give.click()
    await expect(page.getByText('Penalidade salva.')).toBeVisible()
    await page.reload()
    const saved = await fight()
    expect(saved).toMatchObject({ outcome: 'normal', confirmed: false, score_a: 3 })
    expect(saved.exchanges).toHaveLength(1)
    expect((await read()).state.penalties.map((item: { color: string }) => item.color)).toEqual([card.color])
    await page.getByRole('button', { name: new RegExp(athlete) }).first().click()
    await expect(page.locator('.bc-score-side.bc-side-a strong')).toHaveText('3')
    await capture(page, testInfo, `11-${card.color}-card-keeps-unsaved-score`)
  })
}
