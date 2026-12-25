import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

const inboxUrl = 'http://localhost:8026/api/v1'
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGMQy6yAIwbiOACLgw9x6Q/dBQAAAABJRU5ErkJggg==', 'base64')
const document = readFileSync(join(__dirname, '../fixtures/messaging/programacao.pdf'))

type Address = { Address: string }
type MailpitPart = { FileName: string; ContentID: string; ContentType: string; PartID: string }
type MailpitSummary = { Subject: string; ID: string }
type MailpitMessage = {
  To: Address[]
  Cc: Address[] | null
  Bcc: Address[] | null
  Text: string
  HTML: string
  Inline: MailpitPart[]
  Attachments: MailpitPart[]
}

async function messagesWithSubject(request: APIRequestContext, subject: string) {
  const response = await request.get(`${inboxUrl}/messages?limit=1000`)
  expect(response.ok()).toBe(true)
  const inbox: { messages: MailpitSummary[] } = await response.json()
  return inbox.messages.filter(message => message.Subject === subject)
}

test('staff can review and send rich announcements with only the retained image and attachment', async ({ page, request }, testInfo) => {
  const { tournament_id: tournamentId } = fixtureData().messaging
  const subject = 'E2E comunicado com imagem e programação'
  const visibleCopy = 'Confira a programação'
  const inlineName = 'brasao.png'
  const attachmentName = 'programacao.pdf'
  const discardedImage = 'rascunho.png'
  const discardedAttachment = 'rascunho.pdf'
  const recipients = ['messaging-confirmed@example.test', 'messaging-unpaid@example.test']
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill('messaging-staff@example.test')
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()

  await page.goto(`/staff/tournaments/${tournamentId}/messaging`)
  await page.getByRole('combobox', { name: 'Para' }).click()
  await page.getByRole('button', { name: 'Selecionar todos' }).click()
  await expect(page.getByText(/^2 selecionado/)).toBeVisible()
  await page.getByLabel('Assunto').fill(subject)
  const editor = page.getByRole('textbox', { name: 'Mensagem' })
  const editorSize = await editor.evaluate(element => ({ height: element.getBoundingClientRect().height, minHeight: getComputedStyle(element).minHeight, className: element.className }))
  expect(editorSize).toMatchObject({ minHeight: '368px' })
  await editor.pressSequentially(visibleCopy)
  await editor.press('ControlOrMeta+a')
  await page.getByRole('button', { name: 'Negrito' }).click()
  await page.getByLabel('Tamanho da fonte').selectOption('20px')
  await editor.press('ArrowRight')
  await editor.press('Enter')
  await expect(editor).toContainText(visibleCopy)

  const inlineInput = page.getByLabel('Inserir imagem', { exact: true })
  const attachmentInput = page.getByLabel('Anexar arquivo', { exact: true })
  await attachmentInput.setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('Notas do evento') })
  await expect(page.getByRole('alert')).toContainText('Escolha um arquivo PDF, PNG ou JPEG.')
  await attachmentInput.setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
  await expect(page.getByRole('alert')).toContainText('até 5 MiB')
  await expect(page.getByRole('button', { name: 'Revisar e-mail' })).toBeDisabled()
  await page.getByRole('button', { name: 'Remover arquivo', exact: true }).click()
  let failedOnce = false
  await page.route('**/api/staff/messaging/files', async route => {
    if (!failedOnce && route.request().method() === 'POST') {
      failedOnce = true
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"detail":"Simulated temporary failure"}' })
    } else await route.continue()
  })
  await attachmentInput.setInputFiles({ name: attachmentName, mimeType: 'application/pdf', buffer: document })
  await expect(page.getByRole('alert')).toContainText('Não foi possível enviar o arquivo')
  await expect(page.getByRole('button', { name: 'Revisar e-mail' })).toBeDisabled()
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await expect(page.getByRole('button', { name: `Remover anexo ${attachmentName}` })).toBeVisible()
  expect(failedOnce).toBe(true)
  const removeImage = (name: string) => page.getByRole('button', { name: `Remover imagem ${name}`, exact: true })
  const removeAttachment = (name: string) => page.getByRole('button', { name: `Remover anexo ${name}`, exact: true })
  for (const name of [inlineName, discardedImage]) {
    await inlineInput.setInputFiles({ name, mimeType: 'image/png', buffer: image })
    await expect(removeImage(name)).toBeVisible()
    await expect(editor).toContainText(visibleCopy)
  }
  await attachmentInput.setInputFiles({ name: discardedAttachment, mimeType: 'application/pdf', buffer: document })
  await expect(removeAttachment(discardedAttachment)).toBeVisible()
  await capture(page, testInfo, '01-rich-announcement-compose')

  await page.getByRole('button', { name: 'Revisar e-mail' }).click()
  const review = page.getByRole('dialog', { name: 'Revisar e-mail' })
  await expect(review.getByText(discardedAttachment, { exact: true })).toBeVisible()
  await review.getByRole('button', { name: 'Voltar para editar' }).click()
  // Separate editor history events so Undo restores this removal rather than earlier typing.
  await page.waitForTimeout(600)
  await removeImage(inlineName).click()
  await expect(removeImage(inlineName)).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click()
  await expect(removeImage(inlineName)).toBeVisible()
  await page.getByRole('button', { name: 'Revisar e-mail' }).click()
  await expect(review.getByRole('img', { name: inlineName, exact: true })).toBeVisible()
  await review.getByRole('button', { name: 'Voltar para editar' }).click()
  await removeImage(discardedImage).click()
  await removeAttachment(discardedAttachment).click()
  await expect(removeImage(discardedImage)).toHaveCount(0)
  await expect(removeAttachment(discardedAttachment)).toHaveCount(0)
  // Exercise the server-supported layout and image styles as synthetic editor output.
  await page.route('**/api/staff/messaging/preview', async route => {
    const payload = route.request().postDataJSON()
    payload.html = await page.evaluate((html: string) => {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const paragraph = [...doc.querySelectorAll('p')].find(element => element.textContent?.includes('Confira a programação'))!
      const wrapper = doc.createElement('div')
      wrapper.style.textAlign = 'center'
      wrapper.style.backgroundColor = '#eeeeee'
      paragraph.replaceWith(wrapper)
      wrapper.append(paragraph)
      const img = doc.querySelector('img')!
      img.style.width = '120px'
      img.style.borderRadius = '12px'
      return doc.documentElement.outerHTML
    }, payload.html)
    await route.continue({ postData: JSON.stringify(payload) })
  }, { times: 1 })
  await page.getByRole('button', { name: 'Revisar e-mail' }).click()
  await expect(review.locator('strong').filter({ hasText: visibleCopy })).toBeVisible()
  await expect(review.getByText(visibleCopy, { exact: true })).toHaveCSS('font-size', '20px')
  const reviewImage = review.getByRole('img', { name: inlineName, exact: true })
  await expect(reviewImage).toBeVisible()
  await expect(reviewImage).toHaveCSS('width', '120px')
  await expect(reviewImage).toHaveCSS('border-radius', '12px')
  const reviewContainer = review.locator('div[style*="background-color"]').filter({ hasText: visibleCopy })
  await expect(reviewContainer).toHaveCSS('text-align', 'center')
  await expect(reviewContainer).toHaveCSS('background-color', 'rgb(238, 238, 238)')
  await expect.poll(() => reviewImage.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
  await expect(review.getByText(attachmentName, { exact: true })).toBeVisible()
  await expect(review.getByRole('img', { name: discardedImage, exact: true })).toHaveCount(0)
  await expect(review.getByText(discardedAttachment, { exact: true })).toHaveCount(0)
  await expect(review.getByText('notas.txt', { exact: true })).toHaveCount(0)
  for (const recipient of recipients) await expect(review.getByText(recipient, { exact: false })).toBeVisible()
  expect(await messagesWithSubject(request, subject)).toHaveLength(0)
  await capture(page, testInfo, '02-rich-announcement-review')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(reviewImage).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await capture(page, testInfo, '02-rich-announcement-review-phone')
  await page.setViewportSize({ width: 1280, height: 720 })

  await review.getByRole('button', { name: 'Confirmar e enviar' }).click()
  await expect(page.getByRole('status')).toContainText('Mensagem processada')
  await page.reload()
  const history = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: subject }) })
  await history.locator('summary').click()
  await expect(history.getByRole('img', { name: inlineName, exact: true })).toBeVisible()
  await expect(history.getByRole('img', { name: inlineName, exact: true })).toHaveCSS('border-radius', '12px')
  await expect(history.locator('div[style*="background-color"]').filter({ hasText: visibleCopy })).toHaveCSS('text-align', 'center')
  for (const recipient of recipients) {
    await expect(history.getByText(new RegExp(`${recipient}.*Aceito para envio`))).toBeVisible()
  }
  const downloadReady = page.waitForEvent('download')
  await history.getByRole('button', { name: `Baixar ${attachmentName}`, exact: true }).click()
  const download = await downloadReady
  expect(download.suggestedFilename()).toBe(attachmentName)
  expect(readFileSync((await download.path())!)).toEqual(document)
  await capture(page, testInfo, '03-rich-announcement-history')

  await expect.poll(async () => (await messagesWithSubject(request, subject)).length).toBe(2)
  const capturedRecipients: string[] = []
  for (const { ID } of await messagesWithSubject(request, subject)) {
    const messageUrl = `${inboxUrl}/message/${ID}`
    const response = await request.get(messageUrl)
    expect(response.ok()).toBe(true)
    const message: MailpitMessage = await response.json()
    expect(message.To).toHaveLength(1)
    expect(message.Cc ?? []).toEqual([])
    expect(message.Bcc ?? []).toEqual([])
    capturedRecipients.push(message.To[0].Address)
    expect(message.Text).toContain(visibleCopy)
    expect(message.HTML).toMatch(/<strong><span style="font-size: 20px">Confira a programação<\/span><\/strong>/)
    expect(message.HTML).toContain('text-align: center')
    expect(message.HTML).toContain('background-color: rgb(238, 238, 238)')
    expect(message.HTML).toContain('border-radius: 12px')
    expect(message.Inline).toHaveLength(1)
    expect(message.Attachments).toHaveLength(1)
    const [inline] = message.Inline
    const [attachment] = message.Attachments
    expect(inline.ContentType).toBe('image/png')
    expect(attachment.FileName).toBe(attachmentName)
    expect(attachment.ContentType).toBe('application/pdf')

    const raw = await request.get(`${messageUrl}/raw`)
    expect(raw.ok()).toBe(true)
    const cid = inline.ContentID.replace(/^<|>$/g, '')
    expect(cid).not.toBe('')
    expect((await raw.text()).replace(/=\r?\n/g, '')).toContain(`cid:${cid}`)
    for (const [part, expected] of [[inline, image], [attachment, document]] as const) {
      const partResponse = await request.get(`${messageUrl}/part/${part.PartID}`)
      expect(partResponse.ok()).toBe(true)
      expect(await partResponse.body()).toEqual(expected)
    }
  }
  expect(capturedRecipients.sort()).toEqual(recipients)
})
