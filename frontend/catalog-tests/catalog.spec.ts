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
  await page.goto('/iframe.html?id=components-edit-dialog--default&viewMode=story&globals=language:en')
  const trigger = page.getByRole('button', { name: 'Edit' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Details and eligibility' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Details and eligibility' })).toBeFocused()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('success notice communicates feedback without color alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/iframe.html?id=components-status-notice--success&viewMode=story&globals=language:en')
  const notice = page.getByRole('status')
  await expect(notice).toContainText('We sent verification instructions')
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
  await expect(field).toHaveAccessibleDescription('Campo obrigatório.')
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

test('staff table examples render isolated data and preserve named scroll regions', async ({ page }) => {
  const stories = [
    ['tournament-staff-athlete-table--with-registration', 'Tabela de atletas'],
    ['tournament-staff-waitlist--with-participant', 'Participantes em espera'],
    ['tournament-staff-upgrade-queue--pending', 'Solicitações pendentes'],
    ['tournament-staff-refund-queue--pending', 'Reembolsos pendentes'],
  ] as const
  await page.setViewportSize({ width: 390, height: 844 })
  for (const [id, name] of stories) {
    await page.goto(`/iframe.html?id=${id}&viewMode=story`)
    const region = page.locator('.review-table-scroll')
    await expect(region).toHaveAccessibleName(name)
    await expect(region).toBeVisible()
    await expect(region.getByRole('table')).toBeVisible()
    await region.focus()
    await expect(region).toBeFocused()
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  }
})

test('staff queues display isolated empty and error states', async ({ page }) => {
  for (const id of ['waitlist', 'upgrade-queue', 'refund-queue']) {
    await page.goto(`/iframe.html?id=tournament-staff-${id}--empty&viewMode=story`)
    await expect(page.locator('.operational-empty')).toBeVisible()
    await page.goto(`/iframe.html?id=tournament-staff-${id}--error&viewMode=story`)
    await expect(page.getByRole('alert')).toBeVisible()
  }
})

test('athlete table filtering and clearing restore the shared table', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-staff-athlete-table--with-registration&viewMode=story')
  await page.getByRole('searchbox', { name: 'Buscar por nome, tag ou número da inscrição' }).fill('sem correspondência')
  await expect(page.getByText('Nenhum atleta encontrado para esta busca.')).toBeVisible()
  await page.getByRole('button', { name: 'Exibir todas as inscrições' }).click()
  await expect(page.getByRole('region', { name: 'Tabela de atletas' }).getByRole('table')).toBeVisible()
})

test('waitlist fixture rejects changes without reporting a confirmation', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-staff-waitlist--with-participant&viewMode=story')
  await page.getByRole('button', { name: 'Confirmar participação', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar participação', exact: true }).last().click()
  await expect(page.getByRole('alert')).toContainText('Não foi possível salvar a alteração')
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('waitlist examples keep distinct heading references in documentation', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-staff-waitlist--docs&viewMode=docs')
  const headings = page.getByRole('heading', { name: 'Participantes em espera', exact: true })
  await expect(headings).toHaveCount(4)
  const ids = await headings.evaluateAll(elements => elements.map(element => element.id))
  expect(ids.every(Boolean)).toBe(true)
  expect(new Set(ids).size).toBe(ids.length)
})


test('catalog interface labels follow the selected language', async ({ page }) => {
  const examples = [
    ['tournament-staff-review-table-region--labelled-by-heading', 'Participantes em espera', 'Participants on the waitlist'],
    ['tournament-staff-review-table-region--default', 'Em análise', 'Under review'],
    ['tournament-staff-athlete-table--with-registration', 'Gerenciar inscrição', 'Manage registration'],
    ['components-primary-button--default', 'Entrar', 'Sign in'],
    ['components-text-field--invalid', 'Informe um endereço de e-mail válido.', 'Enter a valid email address.'],
    ['tournament-registration-select--invalid', 'Campo obrigatório.', 'Required field.'],
    ['components-workspace-navigation--tournament', 'Lista de espera', 'Waitlist'],
    ['components-status-notice--success', 'Enviamos as instruções de verificação', 'We sent verification instructions'],
  ] as const
  for (const [id, pt, en] of examples) {
    for (const [language, expected] of [['pt', pt], ['en', en]] as const) {
      await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=language:${language}`)
      await expect(page.getByText(expected, { exact: true }).first()).toBeVisible()
    }
  }
})

test('staff action button is localized, keyboard operable and shared by the queues', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-staff-action-button--default&viewMode=story&globals=language:en')
  const action = page.getByRole('button', { name: 'Refresh queue' })
  await expect(action).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(action).toBeFocused()
  const styles = await action.evaluate(element => {
    const style = getComputedStyle(element)
    return { background: style.backgroundColor, color: style.color, border: style.borderColor, minHeight: style.minHeight }
  })
  await page.goto('/iframe.html?id=tournament-staff-upgrade-queue--pending&viewMode=story&globals=language:en')
  const queueAction = page.getByRole('button', { name: 'Refresh queue' })
  await expect(queueAction).toHaveClass(/staff-action-button/)
  expect(await queueAction.evaluate(element => {
    const style = getComputedStyle(element)
    return { background: style.backgroundColor, color: style.color, border: style.borderColor, minHeight: style.minHeight }
  })).toEqual(styles)
  await page.goto('/iframe.html?id=tournament-staff-action-button--disabled&viewMode=story&globals=language:pt')
  await expect(page.getByRole('button', { name: 'Atualizar fila' })).toBeDisabled()
})

test('payment review search filters synthetic records and shares primary styling with refunds', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-staff-payment-review-queue--pending&viewMode=story&globals=language:en')
  const search = page.getByRole('search')
  const button = search.getByRole('button', { name: 'Search' })
  await expect(button).toHaveClass(/staff-action-button-primary/)
  const style = await button.evaluate(element => {
    const css = getComputedStyle(element)
    return { background: css.backgroundColor, color: css.color, border: css.borderColor }
  })
  await search.getByRole('textbox').fill('T1-000001-1')
  await button.click()
  await expect(page.getByRole('region', { name: 'Proofs awaiting review' }).getByRole('table')).toBeVisible()
  await search.getByRole('textbox').fill('missing')
  await button.click()
  await expect(page.locator('.operational-empty')).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.goto('/iframe.html?id=tournament-staff-refund-queue--pending&viewMode=story&globals=language:en')
  const refundSearch = page.getByRole('search').getByRole('button', { name: 'Search' })
  await expect(refundSearch).toHaveClass(/staff-action-button-primary/)
  expect(await refundSearch.evaluate(element => {
    const css = getComputedStyle(element)
    return { background: css.backgroundColor, color: css.color, border: css.borderColor }
  })).toEqual(style)
})

test('registration notices preserve translated states and are used by production examples', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-registration-notice--waitlist&viewMode=story&globals=language:en')
  const notice = page.getByRole('status')
  await expect(notice).toContainText('Your payment was approved, but you do not have a confirmed place.')
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
  await page.goto('/iframe.html?id=tournament-registration-notice--error&viewMode=story&globals=language:pt')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goto('/iframe.html?id=tournament-registration-product-options--capacity-full&viewMode=story&globals=language:en')
  await expect(page.getByRole('status')).toContainText('Competitor seats are full.')
  await page.goto('/iframe.html?id=tournament-staff-waitlist--empty&viewMode=story&globals=language:en')
  await expect(page.getByText('No automatic promotion')).toBeVisible()
})

test('cancellation example opens and closes confirmation without a live service', async ({ page }) => {
  await page.goto('/iframe.html?id=tournament-registration-cancellation--entry&viewMode=story&globals=language:en')
  await page.getByRole('button', { name: 'Cancel participation' }).click()
  await expect(page.getByRole('heading', { name: 'Cancel participation' })).toBeFocused()
  await expect(page.getByText('Cancellation ends participation and releases any occupied seat immediately.')).toBeVisible()
  await page.getByRole('button', { name: 'Keep my registration' }).click()
  await expect(page.getByRole('button', { name: 'Cancel participation' })).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([])
})

test('registration notice consumers render isolated translated application states', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  const examples = [
    ['tournament-registration-entry--invalid-link', 'alert', 'This registration link is invalid.'],
    ['tournament-registration-panel--confirmed', 'status', 'Your participation is confirmed.'],
    ['tournament-payment-panel--waitlist', 'status', 'Your payment was approved, but you do not have a confirmed place.'],
    ['tournament-staff-registration-detail--consent-required', 'status', 'Signed parental consent form missing. Verify before participation.'],
  ] as const
  for (const [id, role, text] of examples) {
    await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=language:en`)
    await expect(page.getByRole(role).filter({ hasText: text })).toBeVisible()
  }
  expect(requests).toEqual([])
})
