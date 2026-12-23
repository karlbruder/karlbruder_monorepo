import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

const documentFixture = (name: string) => join(__dirname, '../fixtures/tournament-documents', `${name}.pdf`)
const coverPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

function dateOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

async function signIn(page: Page) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Início' })).toBeVisible()
}

async function chooseDraftFile(page: Page, heading: string, file: string | { name: string; mimeType: string; buffer: Buffer }, confirm: string) {
  const row = page.locator('section').filter({ has: page.getByRole('heading', { name: heading, exact: true }) }).last()
  await row.getByRole('button', { name: 'Enviar arquivo' }).click()
  await row.getByLabel('Arquivo', { exact: true }).setInputFiles(file)
  await row.getByRole('button', { name: confirm }).click()
}

test('staff create a tournament with settings, documents, tags, refunds, and a searched product', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  await signIn(page)
  await page.goto('/staff/tournaments/add')
  await expect(page.getByRole('heading', { name: 'Criar torneio' })).toBeVisible()

  await expect(page.getByRole('checkbox', { name: /Capacity entry/ })).toHaveCount(0)
  await page.getByLabel('Buscar produtos').fill('Capacity entry')
  await page.getByRole('checkbox', { name: /Capacity entry/ }).check()
  await page.getByLabel('Buscar produtos').fill('')
  await expect(page.getByRole('checkbox', { name: /Capacity entry/ })).toBeChecked()
  await capture(page, testInfo, '01-selected-product-kept-after-search-cleared')

  const start = dateOffset(40)
  const paymentDue = dateOffset(25)
  await page.getByLabel('Nome do torneio', { exact: true }).fill('E2E Create Complete')
  await page.getByLabel('Descrição', { exact: true }).fill('Created with the full add screen')
  await page.getByLabel('Data de início', { exact: true }).fill(start)
  await page.getByLabel('Local', { exact: true }).fill('Create venue')
  await page.getByLabel('Programação', { exact: true }).fill('Saturday morning')
  await page.getByLabel('Capacidade de participantes').fill('12')
  await page.getByLabel('Prazo de pagamento').fill(paymentDue)
  await page.getByLabel('Chave Pix').fill('create-complete@example.test')
  await page.getByLabel('Equipamento obrigatório').fill('Gloves and mask')
  await page.getByLabel('Espada longa', { exact: true }).check()

  await chooseDraftFile(page, 'Capa do torneio', { name: 'create-cover.png', mimeType: 'image/png', buffer: coverPng }, 'Publicar capa')
  await expect(page.getByText('create-cover.png')).toBeVisible()
  await chooseDraftFile(page, 'Regulamento', documentFixture('rules-a'), 'Publicar documento')
  await expect(page.getByText('rules-a.pdf')).toBeVisible()
  await chooseDraftFile(page, 'Política de cancelamento', documentFixture('cancellation-a'), 'Publicar documento')
  await expect(page.getByText('cancellation-a.pdf')).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar documento' }).click()
  await page.getByLabel('Título do documento').fill('Guia do visitante')
  await page.getByLabel('Arquivo', { exact: true }).setInputFiles(documentFixture('additional'))
  await page.getByRole('button', { name: 'Adicionar arquivo' }).click()
  await expect(page.getByRole('heading', { name: 'Guia do visitante' })).toBeVisible()

  await page.getByLabel('Nome', { exact: true }).fill('Mystai')
  await page.getByLabel('Descrição de elegibilidade').fill('Primeira competição')
  await page.getByRole('button', { name: 'Adicionar tag' }).click()
  await expect(page.getByText('Mystai')).toBeVisible()
  await page.getByLabel('Permitir reembolsos conforme a política de cancelamento').check()

  const create = page.waitForResponse(response => response.url().endsWith('/staff/tournaments') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Criar torneio' }).click()
  const created = await create
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`), { timeout: 30000 })
  await page.reload()

  await expect(page.getByLabel('Local', { exact: true })).toHaveValue('Create venue')
  await expect(page.getByRole('textbox', { name: 'Programação', exact: true })).toHaveValue('Saturday morning')
  await expect(page.getByLabel('Prazo de pagamento')).toHaveValue(paymentDue)
  await expect(page.getByLabel('Chave Pix')).toHaveValue('create-complete@example.test')
  await expect(page.getByRole('textbox', { name: 'Equipamento obrigatório', exact: true })).toHaveValue('Gloves and mask')
  await expect(page.getByLabel('Permitir reembolsos conforme a política de cancelamento')).toBeChecked()
  await expect(page.getByRole('img', { name: 'Capa atual do torneio' })).toBeVisible()
  await expect(page.getByText('create-cover.png')).toBeVisible()
  await expect(page.getByText('rules-a.pdf')).toBeVisible()
  await expect(page.getByText('cancellation-a.pdf')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Guia do visitante' })).toBeVisible()
  await expect(page.getByText('additional.pdf')).toBeVisible()
  await expect(page.getByText('Mystai')).toBeVisible()
  await expect(page.getByText('Primeira competição')).toBeVisible()
  await expect(page.getByText('Capacity entry')).toBeVisible()
  await capture(page, testInfo, '02-created-tournament-settings-persisted')
})
