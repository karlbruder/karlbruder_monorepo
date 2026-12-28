import { expect, test } from '@playwright/test'
import { fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

// Setup uses a synthetic staff token. Keep it out of traces.
test.use({ trace: 'off' })

test('staff import external homonyms without registrations and retain them after reload', async ({ page, request }, testInfo) => {
  const login = await request.post('http://localhost:54331/auth/v1/token?grant_type=password', {
    headers: { apikey: 'sb_publishable_e2e' },
    data: { email: 'administration-staff@example.test', password: fixturePassword },
  })
  expect(login.ok()).toBeTruthy()
  const token = (await login.json()).access_token
  const created = await request.post('/api/staff/tournaments', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      name: 'E2E External Homonyms', slug: 'e2e-external-homonyms', starts_at: '2027-01-17T12:00:00Z',
      is_internal: false, registration_opens_on: '2026-10-01', registration_closes_on: '2026-10-31',
      bracket_settings: {
        qualification_format: 'swiss', finals_format: 'round_robin',
        disciplines: [{ discipline: 'longsword', points: { limbs: 1, torso: 3, head: 3 }, match_time_limit_seconds: 120 }],
      },
    },
  })
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('button', { name: /Minha conta/ })).toBeVisible()
  await page.goto(`/staff/tournaments/${id}/brackets`)
  await page.getByRole('button', { name: 'Importar CSV', exact: true }).click()
  await page.getByLabel('Arquivo CSV').setInputFiles({
    name: 'invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('nome;escola\nValid;School\nInvalid;'),
  })
  await expect(page.getByRole('alert')).toContainText('Registro 3')
  await expect(page.getByRole('heading', { name: 'Participantes · 0', exact: true })).toBeVisible()
  await page.getByLabel('Arquivo CSV').setInputFiles({
    name: 'external.csv', mimeType: 'text/csv', buffer: Buffer.from('nome;escola;anos_de_pratica\nAna;School;0\nAna;School;3\nAna;School;'),
  })
  await expect(page.getByRole('heading', { name: 'Prévia: external.csv (3 competidores)' })).toBeVisible()
  const imported = page.waitForResponse(response => response.url().endsWith('/brackets/longsword/competitors/batch') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Importar CSV (3)', exact: true }).click()
  const response = await imported
  expect(response.ok()).toBeTruthy()
  const people = (await response.json()).state.participants
  expect(new Set(people.map((person: { id: number }) => person.id)).size).toBe(3)
  expect(people.map((person: { registration_id: number | null }) => person.registration_id)).toEqual([null, null, null])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Participantes · 3', exact: true })).toBeVisible()
  await page.getByText('Ver participantes (3)', { exact: true }).click()
  await expect(page.locator('.bc-person strong')).toHaveText(['Ana', 'Ana', 'Ana'])
  await capture(page, testInfo, '01-external-homonyms-persisted')
})
