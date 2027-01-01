import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Stories must remain usable without live services, including when a future import changes.
test.beforeEach(async ({ page }) => {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort()
    return route.continue()
  })
})

test('account fields support keyboard input and have no detectable accessibility violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/iframe.html?id=patterns-account-fields--default&viewMode=story&globals=language:en;theme:dark')
  const email = page.getByRole('textbox', { name: 'Email' })
  await expect(email).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(email).toBeFocused()
  await page.keyboard.type('athlete@example.test')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Password')).toBeFocused()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot('account-fields-phone-dark.png', { animations: 'disabled' })
})

test('dialog opens with title focus and restores focus after Escape', async ({ page }) => {
  await page.goto('/iframe.html?id=components-edit-dialog--default&viewMode=story')
  const trigger = page.getByRole('button', { name: 'Edit' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Edit details' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Edit details' })).toBeFocused()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('success notice communicates feedback without color alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/iframe.html?id=components-status-notice--success&viewMode=story')
  const notice = page.getByRole('status')
  await expect(notice).toContainText('Instructions sent')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot('status-notice-desktop-light.png', { animations: 'disabled' })
})

test('registration options allow keyboard selection and keep unavailable choices disabled', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/iframe.html?id=tournament-registration-product-options--available&viewMode=story')
  const competitor = page.getByRole('radio', { name: /Competidor/ })
  const supporter = page.getByRole('radio', { name: /Apoiador/ })
  await competitor.focus()
  await page.keyboard.press('Space')
  await expect(competitor).toBeChecked()
  await page.keyboard.press('ArrowDown')
  await expect(supporter).toBeChecked()
  await expect(page.getByRole('radio', { name: /sem preço disponível/ })).toBeDisabled()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})

test('tag choices toggle with the keyboard and describe their eligibility', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-tag-choices--available&viewMode=story')
  const choice = page.getByRole('checkbox', { name: /Iniciante/ })
  await choice.focus()
  await page.keyboard.press('Space')
  await expect(choice).toBeChecked()
  await expect(page.getByText('Para atletas em sua primeira temporada.')).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})

test('staff summary table can receive keyboard focus and scroll on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/iframe.html?id=tournament-staff-registration-summary--summary&viewMode=story')
  const region = page.getByRole('region', { name: 'Resumo por produto' })
  await expect(region).toBeVisible()
  await region.focus()
  await expect(region).toBeFocused()
  const before = await region.evaluate(element => element.scrollLeft)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeGreaterThan(before)
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})

test('field examples keep distinct labels when the docs page renders them together', async ({ page }) => {
  await page.goto('/iframe.html?id=components-text-field--docs&viewMode=docs')
  const fields = page.locator('.text-field input')
  await expect(fields).toHaveCount(4)
  const ids = await fields.evaluateAll(elements => elements.map(element => element.id))
  expect(new Set(ids).size).toBe(ids.length)
  for (const id of ids) await expect(page.locator(`label[for="${id}"]`)).toHaveCount(1)
})

test('registration select exposes its validation explanation and supports selection', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-registration-select--invalid&viewMode=story')
  const field = page.getByRole('combobox', { name: 'Documento' })
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(field).toHaveAccessibleDescription('Selecione um documento.')
  await field.selectOption('passport')
  await expect(field).toHaveValue('passport')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})

test('registration note remains labeled and exposes its eligibility explanation', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-registration-eligibility-note--default&viewMode=story')
  const note = page.getByRole('textbox', { name: 'Categoria / caso especial (opcional)' })
  await expect(note).toHaveAccessibleDescription('A equipe confirma a elegibilidade conforme o regulamento.')
  await note.fill('Synthetic note')
  await expect(note).toHaveValue('Synthetic note')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})
