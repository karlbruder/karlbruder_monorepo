import { expect, test } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'

function dateOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

test('staff persist tournament edits without changing another tournament and delete an empty tournament', async ({ page }) => {
  const sentinelId = fixtureData().tournament_administration.sentinel_tournament_id
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('administration-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('link', { name: 'Administração', exact: true }).click()
  await page.getByRole('link', { name: 'Criar torneio' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('E2E Administration Original')
  await page.getByLabel('Início', { exact: true }).fill(dateOffset(30))
  await page.getByLabel('Abertura das inscrições').fill(dateOffset(-2))
  await page.getByLabel('Encerramento das inscrições').fill(dateOffset(10))
  await page.getByLabel('Chave Pix').fill('administration-original@example.test')
  const create = page.waitForResponse(response => response.url().endsWith('/staff/tournaments') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  const created = await create
  expect(created.ok()).toBeTruthy()
  const id = (await created.json()).id
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`))
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await page.getByRole('link', { name: 'E2E Administration Original' }).click()
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${id}$`))
  const start = dateOffset(35)
  const end = dateOffset(36)
  const opens = dateOffset(-1)
  const closes = dateOffset(12)
  for (const [label, value] of [
    ['Nome', 'E2E Administration Updated'], ['Local', 'Updated venue'],
    ['Descrição', 'Updated description'], ['Início', start], ['Término', end],
    ['Abertura das inscrições', opens], ['Encerramento das inscrições', closes],
    ['Chave Pix', 'administration-updated@example.test'],
  ]) await page.getByLabel(label, { exact: true }).fill(value)
  const update = page.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'PUT')
  await page.getByRole('button', { name: 'Salvar torneio' }).click()
  expect((await update).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/staff\/tournaments$/)
  await page.getByRole('link', { name: 'E2E Administration Updated' }).click()
  await page.reload()
  for (const [label, value] of [
    ['Nome', 'E2E Administration Updated'], ['Local', 'Updated venue'],
    ['Descrição', 'Updated description'], ['Início', start], ['Término', end],
    ['Abertura das inscrições', opens], ['Encerramento das inscrições', closes],
    ['Chave Pix', 'administration-updated@example.test'],
  ]) await expect((label === 'Descrição' ? page.getByRole('textbox', { name: label, exact: true }) : page.getByLabel(label, { exact: true }))).toHaveValue(value)
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await page.getByRole('link', { name: 'E2E Administration Sentinel' }).click()
  await expect(page).toHaveURL(new RegExp(`/staff/tournaments/${sentinelId}$`))
  await expect(page.getByLabel('Local', { exact: true })).toHaveValue('Sentinel venue')
  await expect(page.getByRole('textbox', { name: 'Descrição', exact: true })).toHaveValue('Sentinel description')
  await expect(page.getByLabel('Chave Pix', { exact: true })).toHaveValue('sentinel@example.test')
  await page.getByRole('link', { name: 'Torneios', exact: true }).last().click()
  await page.getByRole('link', { name: 'E2E Administration Updated' }).click()
  const deletion = page.waitForResponse(response => response.url().endsWith(`/staff/tournaments/${id}`) && response.request().method() === 'DELETE')
  await page.getByRole('button', { name: 'Excluir torneio' }).click()
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click()
  expect((await deletion).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/staff\/tournaments$/)
  await page.reload()
  await expect(page.getByRole('link', { name: 'E2E Administration Updated' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'E2E Administration Sentinel' })).toBeVisible()
})
