import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

const proof = Buffer.from('%PDF-1.4\n% cancellation refund synthetic proof\n%%EOF\n')

async function signIn(page: Page, account: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(`${account}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
}

function registrationUrl(id: number, number: string) {
  return `/tournaments/${id}/registration?registration_number=${number}`
}

async function seats(page: Page, id: number, count: number) {
  await page.goto(`/staff/tournaments/${id}/waitlist`)
  await expect(page.getByText('Vagas ocupadas', { exact: true }).locator('..')).toContainText(`${count} / 1`)
}

async function summary(page: Page, id: number, counts: string, seats: string, values: string[]) {
  await page.goto(`/staff/tournaments/${id}/athletes`)
  const panel = page.getByRole('region', { name: 'Resumo do torneio' })
  await expect(panel).toContainText(counts)
  await expect(panel).toContainText(seats)
  const table = panel.getByRole('region', { name: 'Resumo por produto' })
  await expect(table.getByRole('columnheader')).toHaveText(['Produto', 'Total', 'Confirmadas', 'Canceladas', 'Valor das inscrições', 'Descontos', 'Após descontos', 'Recebido'])
  const expected = [...values.slice(0, 4), 'R$ 0,00', values[3], values[4]]
  await expect(table.getByRole('row').filter({ hasText: 'E2E entry' }).locator('td')).toHaveText(expected)
  await expect(table.locator('tfoot tr td')).toHaveText(expected)
}

function refundDeadline(obligatedAt: string) {
  const localDate = new Date(Date.parse(obligatedAt) - 3 * 60 * 60 * 1000)
  localDate.setUTCHours(0, 0, 0, 0)
  let remaining = 10
  while (remaining > 0) {
    localDate.setUTCDate(localDate.getUTCDate() + 1)
    if (localDate.getUTCDay() !== 0 && localDate.getUTCDay() !== 6) remaining--
  }
  return localDate.toISOString().slice(0, 10)
}

async function pendingRefund(page: Page, id: number, number: string) {
  const response = page.waitForResponse(r => r.request().method() === 'GET' && r.url().endsWith(`/registrations/${number}/refunds`))
  await page.goto(registrationUrl(id, number))
  const refund = (await (await response).json()).obligations[0]
  expect(refund.refund_status).toBe('awaiting_refund')
  expect(refund.amount_owed).toBe('123.45')
  expect(refund.due_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(refund.completed_at).toBeNull()
  await expect(page.getByRole('region', { name: 'Sua inscrição' }).getByText('Cancelada', { exact: true })).toBeVisible()
  await expect(page.getByText('Aguardando reembolso', { exact: true })).toBeVisible()
  await expect(page.getByText('Reembolso concluído', { exact: true })).toHaveCount(0)
  await expect(page.getByText('R$ 123,45')).toBeVisible()
  const deadline = new Intl.DateTimeFormat('pt', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${refund.due_on}T00:00:00Z`))
  await expect(page.getByText('Prazo do reembolso', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText(deadline)
  return refund
}

async function replacement(page: Page, id: number) {
  await page.goto(`/tournaments/${id}/registration`)
  const form = page.getByRole('form', { name: 'Formulário de inscrição' })
  await form.getByRole('radio', { name: /E2E entry.*R\$ 100,00/ }).check()
  await form.getByLabel('Nome completo *', { exact: true }).fill('Fixture replacement')
  await form.getByLabel('Telefone *', { exact: true }).fill('+55 11 9999-0000')
  await form.getByLabel('Documento *', { exact: true }).selectOption('passport')
  await form.getByLabel('Número do documento *').fill('E2E-cancellation-owner')
  await form.getByLabel('Data de nascimento *').fill('2000-01-01')
  await form.getByLabel('País *').fill('Brasil')
  await form.getByLabel('Cidade *').fill('São Paulo')
  await form.getByLabel('Tempo de prática em HEMA').fill('3 anos')
  await form.getByLabel('Torneios anteriores *').fill('0')
  await form.getByLabel('Contato de emergência *').fill('Fixture Contact')
  await form.getByLabel('Telefone de emergência *').fill('+55 11 9999-0001')
  for (const box of await form.getByRole('checkbox').all()) await box.check()
  await form.getByRole('button', { name: 'Enviar minha inscrição' }).click()
  const registration = page.getByRole('region', { name: 'Sua inscrição' })
  await expect(registration.getByText('Aguardando pagamento')).toBeVisible()
  return registration.locator('strong').innerText()
}

test('owner cancels, registers again, and staff completes the old refund', async ({ browser }, testInfo) => {
  test.setTimeout(180000)
  const { tournamentId: id, registrationNumber: number } = fixtureData().cancellationRefunds.owner
  const contexts: BrowserContext[] = []
  try {
    const ownerContext = await browser.newContext({ baseURL: 'http://localhost:5174' }); contexts.push(ownerContext)
    const staffContext = await browser.newContext({ baseURL: 'http://localhost:5174' }); contexts.push(staffContext)
    const owner = await ownerContext.newPage(); const staff = await staffContext.newPage()
    await signIn(owner, 'cancellation-owner'); await signIn(staff, 'cancellation-admin')
    await summary(staff, id, 'Inscrições totais: 1 · Confirmadas: 1', 'Vagas de competidores: 1 / 1 · Disponíveis: 0', ['1', '1', '0', 'R$ 100,00', 'R$ 123,45'])
    await staff.getByLabel('Buscar por nome, tag ou número da inscrição').fill('no matching athlete')
    await expect(staff.getByText('Nenhum atleta encontrado para esta busca.')).toBeVisible()
    await expect(staff.getByRole('region', { name: 'Resumo por produto' }).locator('tfoot tr td')).toHaveText(['1', '1', '0', 'R$ 100,00', 'R$ 0,00', 'R$ 100,00', 'R$ 123,45'])
    await capture(staff, testInfo, '01-summary-unaffected-by-athlete-search')
    await seats(staff, id, 1)
    await owner.goto(`/tournaments/${id}`)
    await expect(owner.getByText('Confirmada', { exact: true })).toBeVisible()
    const follow = owner.getByRole('link', { name: 'Acompanhar minha inscrição' })
    await expect(follow).toHaveAttribute('href', new RegExp(`registration_number=${number}`))
    await follow.click()
    await expect(owner.getByRole('region', { name: 'Sua inscrição' }).getByText(number)).toBeVisible()
    await owner.getByRole('button', { name: 'Cancelar participação' }).click()
    await owner.getByRole('button', { name: 'Confirmar cancelamento' }).click()
    await expect(owner.getByText('Aguardando reembolso', { exact: true })).toBeVisible()
    const pending = await pendingRefund(owner, id, number)
    await capture(owner, testInfo, '02-owner-cancellation-awaiting-refund')
    await summary(staff, id, 'Inscrições totais: 1 · Confirmadas: 0', 'Vagas de competidores: 0 / 1 · Disponíveis: 1', ['1', '0', '1', 'R$ 0,00', 'R$ 123,45'])
    await capture(staff, testInfo, '03-summary-pending-refund')
    await seats(staff, id, 0)
    await owner.goto(`/tournaments/${id}`)
    await expect(owner.getByRole('link', { name: 'Inscrever-me' })).toBeVisible()
    await expect(owner.getByText('Cancelada', { exact: true })).toHaveCount(0)
    const newNumber = await replacement(owner, id)
    expect(newNumber).not.toBe(number)
    await owner.goto(`/tournaments/${id}`)
    await expect(owner.getByRole('link', { name: 'Acompanhar minha inscrição' })).toHaveAttribute('href', new RegExp(`registration_number=${newNumber}`))
    await expect(owner.getByText('Aguardando pagamento', { exact: true })).toBeVisible()
    expect((await pendingRefund(owner, id, number)).due_on).toBe(pending.due_on)
    await owner.goto(registrationUrl(id, newNumber))
    await owner.getByRole('form', { name: 'Comprovante de pagamento' }).getByLabel('Comprovante de pagamento').setInputFiles({ name: 'replacement.pdf', mimeType: 'application/pdf', buffer: proof })
    await owner.getByRole('button', { name: 'Enviar comprovante' }).click()
    await expect(owner.getByRole('region', { name: 'Sua inscrição' }).getByText('Aguardando confirmação do pagamento')).toBeVisible()
    await staff.goto('/staff/payment-reviews')
    await staff.getByLabel('Buscar inscrição exata').fill(newNumber)
    await staff.getByRole('button', { name: 'Buscar', exact: true }).click()
    await staff.getByRole('row').filter({ hasText: newNumber }).getByRole('button', { name: `Revisar ${newNumber}` }).click()
    await staff.getByLabel('Valor recebido (BRL)').fill('100,00')
    await staff.getByRole('checkbox', { name: 'Conferi o recebimento e o valor do pagamento.' }).check()
    await staff.getByRole('checkbox', { name: 'Conferi os requisitos de participação e a documentação aplicável.' }).check()
    const approval = staff.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/decisions'))
    await staff.getByRole('button', { name: 'Aprovar pagamento' }).click()
    expect((await (await approval).json()).registration_status).toBe('confirmed')
    await seats(staff, id, 1)
    await staff.goto('/staff/refunds')
    await staff.getByLabel('Buscar inscrição exata').fill(number)
    const queueResponse = staff.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/staff/tournaments/refunds?') && r.url().includes(encodeURIComponent(number)))
    await staff.getByRole('button', { name: 'Buscar', exact: true }).click()
    const queue = await (await queueResponse).json()
    expect(queue.items).toHaveLength(1)
    expect(queue.items[0].registration_number).toBe(number)
    expect(pending.due_on).toBe(refundDeadline(queue.items[0].obligated_at))
    const row = staff.getByRole('row').filter({ hasText: number })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('R$ 123,45')
    await capture(staff, testInfo, '04-staff-pending-refund')
    await row.getByRole('button', { name: new RegExp(`Registrar reembolso realizado ${number}`) }).click()
    await staff.getByRole('link', { name: 'Ver evidência de pagamento' }).click()
    await staff.getByRole('button', { name: 'Abrir documento' }).click()
    const link = staff.getByRole('link', { name: /Consultar documento · cancellation-proof.pdf/ })
    const href = await link.getAttribute('href')
    expect(href).toBeTruthy()
    const download = await staffContext.request.get(href!)
    expect(download.ok()).toBeTruthy()
    expect(await download.body()).toEqual(proof)
    await staff.goto('/staff/refunds')
    await staff.getByLabel('Buscar inscrição exata').fill(number)
    await staff.getByRole('button', { name: 'Buscar', exact: true }).click()
    await row.getByRole('button', { name: new RegExp(`Registrar reembolso realizado ${number}`) }).click()
    // Wait until a whole second after cancellation is available in the fixed UTC-03 input.
    const eligibleAt = Math.ceil(Date.parse(queue.items[0].obligated_at) / 1000) * 1000
    await staff.waitForTimeout(Math.max(0, eligibleAt - Date.now()) + 50)
    const localTime = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 19)
    await staff.getByLabel('Transferência realizada em (UTC−03:00)').fill(localTime)
    await staff.getByRole('checkbox', { name: 'Confirmei a transferência do valor integral.' }).check()
    const completion = staff.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/api/staff/tournaments/refunds/${queue.items[0].id}/complete`))
    await staff.getByRole('button', { name: 'Registrar devolução concluída' }).click()
    const saved = await completion
    expect(saved.ok()).toBeTruthy()
    expect((await saved.json()).notification_result).toBe('sent')
    await expect(staff.getByRole('status')).toContainText('Reembolso registrado.')
    await staff.reload()
    await staff.getByLabel('Buscar inscrição exata').fill(number)
    const filteredQueue = staff.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/staff/tournaments/refunds?') && new URL(r.url()).searchParams.get('registration_number') === number)
    await staff.getByRole('button', { name: 'Buscar', exact: true }).click()
    const filtered = await filteredQueue
    expect(filtered.ok()).toBeTruthy()
    expect((await filtered.json()).items).toEqual([])
    await expect(staff.getByText('Nenhum reembolso pendente.', { exact: true })).toBeVisible()
    await expect(staff.getByRole('row').filter({ hasText: number })).toHaveCount(0)
    const refundResponse = owner.waitForResponse(r => r.request().method() === 'GET' && r.url().endsWith(`/registrations/${number}/refunds`))
    await owner.goto(registrationUrl(id, number))
    const completed = (await (await refundResponse).json()).obligations[0]
    expect(completed.refund_status).toBe('completed')
    expect(completed.amount_owed).toBe('123.45')
    expect(Date.parse(completed.completed_at)).toBe(Date.parse(`${localTime}-03:00`))
    await expect(owner.getByText('Reembolso concluído', { exact: true })).toBeVisible()
    await capture(owner, testInfo, '05-owner-refund-completed')
    await expect(owner.getByRole('region', { name: 'Sua inscrição' }).getByText('Cancelada', { exact: true })).toBeVisible()
    await owner.goto(registrationUrl(id, newNumber))
    await expect(owner.getByRole('region', { name: 'Sua inscrição' }).getByText('Confirmada', { exact: true })).toBeVisible()
    await summary(staff, id, 'Inscrições totais: 2 · Confirmadas: 1', 'Vagas de competidores: 1 / 1 · Disponíveis: 0', ['2', '1', '1', 'R$ 100,00', 'R$ 100,00'])
    await capture(staff, testInfo, '06-summary-refund-completed')
    await seats(staff, id, 1)
  } finally { await Promise.all(contexts.map(context => context.close())) }
})

test('staff cancellation releases the confirmed seat and creates the owner refund', async ({ browser }, testInfo) => {
  test.setTimeout(150000)
  const { tournamentId: id, registrationNumber: number } = fixtureData().cancellationRefunds.staffCancellation
  const contexts: BrowserContext[] = []
  try {
    const ownerContext = await browser.newContext({ baseURL: 'http://localhost:5174' }); contexts.push(ownerContext)
    const staffContext = await browser.newContext({ baseURL: 'http://localhost:5174' }); contexts.push(staffContext)
    const owner = await ownerContext.newPage(); const staff = await staffContext.newPage()
    await signIn(owner, 'cancellation-staff-owner'); await signIn(staff, 'cancellation-admin')
    await seats(staff, id, 1)
    await staff.goto(`/staff/tournaments/${id}/athletes/${number}`)
    await staff.getByRole('button', { name: 'Cancelar participação' }).click()
    await staff.getByRole('button', { name: 'Confirmar cancelamento' }).click()
    await expect(staff.getByText('Inscrição cancelada.', { exact: true })).toBeVisible()
    const response = owner.waitForResponse(r => r.request().method() === 'GET' && r.url().endsWith(`/registrations/${number}/refunds`))
    await owner.goto(registrationUrl(id, number))
    const collection = await (await response).json()
    expect(collection.refund_status).toBe('awaiting_refund')
    expect(collection.obligations.map((item: { amount_owed: string }) => item.amount_owed)).toEqual(['123.45', '50.00'])
    await expect(owner.getByText('R$ 50,00')).toBeVisible()
    const pending = collection.obligations[0]
    await seats(staff, id, 0)
    const queueResponse = staff.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/staff/tournaments/refunds?'))
    await staff.goto('/staff/refunds')
    const queue = await (await queueResponse).json()
    const refunds = queue.items.filter((item: { registration_number: string }) => item.registration_number === number)
    expect(refunds).toHaveLength(2)
    expect(pending.due_on).toBe(refundDeadline(refunds[0].obligated_at))
    const second = refunds.find((item: { amount_owed: string }) => item.amount_owed === '50.00')
    const row = staff.getByRole('row').filter({ hasText: number }).filter({ hasText: 'R$ 50,00' })
    await row.getByRole('button', { name: new RegExp(`Registrar reembolso realizado ${number}`) }).click()
    const eligibleAt = Math.ceil(Date.parse(second.obligated_at) / 1000) * 1000
    await staff.waitForTimeout(Math.max(0, eligibleAt - Date.now()) + 50)
    await staff.getByLabel('Transferência realizada em (UTC−03:00)').fill(new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 19))
    await staff.getByRole('checkbox', { name: 'Confirmei a transferência do valor integral.' }).check()
    const completedResponse = staff.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/refunds/${second.id}/complete`))
    await staff.getByRole('button', { name: 'Registrar devolução concluída' }).click()
    expect((await completedResponse).ok()).toBeTruthy()
    const updatedResponse = owner.waitForResponse(r => r.request().method() === 'GET' && r.url().endsWith(`/registrations/${number}/refunds`))
    await owner.reload()
    const updated = await (await updatedResponse).json()
    expect(updated.refund_status).toBe('awaiting_refund')
    expect(updated.obligations.map((item: { refund_status: string }) => item.refund_status)).toEqual(['awaiting_refund', 'completed'])
    await capture(owner, testInfo, '01-staff-cancellation-owner-refund')
  } finally { await Promise.all(contexts.map(context => context.close())) }
})
