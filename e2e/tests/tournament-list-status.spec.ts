import { expect, test, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

const statuses = [
  { name: 'E2E Status Future', labels: ['Futuro'] },
  { name: 'E2E Status Upcoming', labels: ['Em breve'] },
  { name: 'E2E Status Registration Open', labels: ['Inscrições abertas'] },
  { name: 'E2E Status Coming Soon', labels: ['Em seguida', 'Inscrições encerradas'] },
  { name: 'E2E Status Live', labels: ['Ao vivo'] },
  { name: 'E2E Status Concluded', labels: ['Encerrado'] },
] as const

function dateOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

// The list loads every server page before searching. Other workers create and delete
// tournaments, which shifts rows between those pages, so load it again when that hides the target.
async function findStaffTournament(page: Page, name: string) {
  const card = page.locator('.st-card').filter({ has: page.getByRole('heading', { name, exact: true }) })
  await expect(async () => {
    await page.goto('/staff/tournaments')
    await page.getByRole('searchbox', { name: 'Buscar torneio' }).fill(name)
    await expect(card).toBeVisible()
  }).toPass({ timeout: 60000 })
  return card
}

async function signInStaff(page: Page) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Administração', exact: true })).toBeVisible()
}

async function expectCardLabels(card: ReturnType<Page['locator']> | ReturnType<Page['getByRole']>, labels: readonly string[]) {
  for (const label of labels) await expect(card.getByText(label, { exact: true })).toBeVisible()
}

test('public and staff tournament cards show the same event status', async ({ page }, testInfo) => {
  test.setTimeout(120000)
  fixtureData().tournament_list_status
  await page.goto('/tournaments')
  for (const tournament of statuses) {
    await page.getByRole('searchbox', { name: 'Buscar torneio' }).fill(tournament.name)
    const card = page.getByRole('link', { name: new RegExp(tournament.name) })
    await expect(card).toBeVisible()
    await expectCardLabels(card, tournament.labels)
  }
  await capture(page, testInfo, '01-public-list-shows-matching-statuses')

  await signInStaff(page)
  for (const tournament of statuses) {
    const card = await findStaffTournament(page, tournament.name)
    await expectCardLabels(card, tournament.labels)
  }
  await capture(page, testInfo, '02-staff-list-shows-matching-statuses')
})

test('moving a tournament beyond three months updates both lists from registrations open to future', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  const name = 'E2E Status Date Change'
  await signInStaff(page)
  await page.goto('/staff/tournaments/add')
  await page.getByLabel('Nome do torneio', { exact: true }).fill(name)
  await page.getByLabel('Data de início', { exact: true }).fill(dateOffset(30))
  await page.getByLabel('Data de término', { exact: true }).fill(dateOffset(31))
  await page.getByLabel('Abertura das inscrições').fill(dateOffset(-1))
  await page.getByLabel('Encerramento das inscrições').fill(dateOffset(10))
  await page.getByLabel('Espada longa', { exact: true }).check()
  const create = page.waitForResponse(response => response.url().endsWith('/staff/tournaments') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Criar torneio' }).click()
  const created = await create
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id

  await page.goto('/tournaments')
  await page.getByRole('searchbox', { name: 'Buscar torneio' }).fill(name)
  const publicCard = page.getByRole('link', { name: new RegExp(name) })
  await expect(publicCard.getByText('Inscrições abertas', { exact: true })).toBeVisible()
  await expect(publicCard.getByText('Em breve', { exact: true })).toHaveCount(0)
  await capture(page, testInfo, '01-public-list-shows-registrations-open-before-date-change')

  await page.goto(`/staff/tournaments/${id}`)
  await page.getByLabel('Data de início', { exact: true }).fill(dateOffset(200))
  await page.getByLabel('Data de término', { exact: true }).fill(dateOffset(201))
  await page.getByLabel('Abertura das inscrições').fill(dateOffset(150))
  await page.getByLabel('Encerramento das inscrições').fill(dateOffset(190))
  const update = page.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PATCH')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  expect((await update).ok()).toBeTruthy()
  await expect(page.getByText('Alterações do torneio salvas.')).toBeVisible()

  const staffCard = await findStaffTournament(page, name)
  await expect(staffCard.getByText('Futuro', { exact: true })).toBeVisible()
  await expect(staffCard.getByText('Inscrições abertas')).toHaveCount(0)
  await capture(page, testInfo, '02-staff-list-shows-future-after-date-change')

  await page.goto('/tournaments')
  await page.getByRole('searchbox', { name: 'Buscar torneio' }).fill(name)
  await expect(page.getByRole('link', { name: new RegExp(name) }).getByText('Futuro', { exact: true })).toBeVisible()
  await capture(page, testInfo, '03-public-list-shows-future-after-date-change')
})
