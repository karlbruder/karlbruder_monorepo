import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

const original = { name: 'E2E Catalog Standalone', description: 'Benefícios do catálogo', price: '60,00' }
const revised = { name: 'E2E Catalog Revised', description: 'Benefícios revisados', price: '75,50' }
const tournamentName = 'E2E Catalog Tournament'

async function signIn(page: Page, account: string) {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(`${account}@example.test`)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
}

function dateOffset(days: number) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
}

async function createTournamentOffering(staff: Page, productName: string) {
  await staff.goto('/staff/tournaments/add')
  await staff.getByLabel('Nome do torneio', { exact: true }).fill(tournamentName)
  await staff.getByLabel('Descrição', { exact: true }).fill('Torneio E2E')
  await staff.getByLabel('Data de início', { exact: true }).fill(dateOffset(30))
  await staff.getByLabel('Data de término', { exact: true }).fill(dateOffset(31))
  await staff.getByLabel('Abertura das inscrições').fill(dateOffset(-2))
  await staff.getByLabel('Encerramento das inscrições').fill(dateOffset(10))
  await staff.getByLabel('Capacidade de participantes').fill('5')
  await staff.getByLabel('Espada longa', { exact: true }).check()
  await staff.getByLabel('Buscar produtos').fill(productName)
  await staff.getByRole('checkbox', { name: new RegExp(productName) }).check()
  await staff.getByRole('button', { name: 'Criar torneio' }).click()
  await expect(staff).toHaveURL(/\/staff\/tournaments\/\d+$/)
  await staff.getByLabel('Chave Pix').fill('fixture@example.test')
  await staff.getByRole('button', { name: 'Salvar torneio' }).click()
  await expect(staff.getByText('Alterações do torneio salvas.')).toBeVisible()
  return Number(new URL(staff.url()).pathname.split('/').pop())
}

async function participant(browser: Browser, contexts: BrowserContext[], account: string, tournamentId: number) {
  const context = await browser.newContext({ baseURL: 'http://localhost:5174' })
  contexts.push(context)
  const page = await context.newPage()
  await signIn(page, account)
  await page.goto(`/tournaments/${tournamentId}/registration`)
  await expect(page.getByRole('form', { name: 'Formulário de inscrição' })).toBeVisible()
  return page
}

async function register(page: Page, account: string, productName: string) {
  const form = page.getByRole('form', { name: 'Formulário de inscrição' })
  await form.getByRole('radio', { name: new RegExp(productName) }).check()
  await form.getByLabel('Nome completo *', { exact: true }).fill(`Fixture ${account}`)
  await form.getByLabel('Telefone *', { exact: true }).fill('+55 11 9999-0000')
  await form.getByLabel('Documento *', { exact: true }).selectOption('passport')
  await form.getByLabel('Número do documento *').fill(`E2E-${account}`)
  await form.getByLabel('Data de nascimento *').fill('2000-01-01')
  await form.getByLabel('País *').fill('Brasil')
  await form.getByLabel('Cidade *').fill('São Paulo')
  await form.getByLabel('Tempo de prática em HEMA').fill('3 anos')
  await form.getByLabel('Torneios anteriores *').fill('0')
  await form.getByLabel('Contato de emergência *').fill('Fixture Contact')
  await form.getByLabel('Telefone de emergência *').fill('+55 11 9999-0001')
  for (const box of await form.getByRole('checkbox').all()) await box.check()
  await form.getByRole('button', { name: 'Enviar minha inscrição' }).click()
  await expect(page.getByRole('region', { name: 'Sua inscrição' }).getByText('Aguardando pagamento')).toBeVisible()
}

test('staff manage a standalone product whose changes reach linked tournaments while registrations keep their terms', async ({ browser }, testInfo) => {
  test.setTimeout(180000)
  const contexts: BrowserContext[] = []
  try {
    const staffContext = await browser.newContext({ baseURL: 'http://localhost:5174' })
    contexts.push(staffContext)
    const staff = await staffContext.newPage()
    await signIn(staff, 'catalog-staff')
    await staff.goto('/staff/tournaments')
    await staff.getByRole('navigation', { name: 'Administração', exact: true }).getByRole('link', { name: 'Produtos' }).click()
    await expect(staff.getByRole('heading', { name: 'Produtos', level: 1 })).toBeVisible()

    await staff.getByRole('button', { name: 'Criar produto' }).click()
    const form = staff.getByRole('form', { name: 'Novo produto' })
    await form.getByLabel('Nome do produto *').fill(original.name)
    await form.getByLabel('Descrição dos benefícios *').fill(original.description)
    await form.getByLabel('Preço inicial em BRL *').fill(original.price)
    await form.getByRole('button', { name: 'Criar produto' }).click()
    await expect(staff.getByText('Produto criado.')).toBeVisible()
    await expect(staff.getByRole('heading', { name: original.name })).toBeVisible()
    await staff.getByRole('searchbox', { name: 'Buscar produtos' }).fill('catalog standalone')
    const created = staff.getByRole('listitem', { name: original.name })
    await expect(created).toContainText('R$ 60,00')
    await expect(created).toContainText('Nenhum uso conhecido')
    await capture(staff, testInfo, '01-unattached-product-created-and-found')

    const tournamentId = await createTournamentOffering(staff, original.name)
    const first = await participant(browser, contexts, 'catalog-participant-a', tournamentId)
    await register(first, 'catalog-participant-a', original.name)
    await expect(first.getByRole('region', { name: 'Pagamento da inscrição' })).toContainText('R$ 60,00')

    await staff.goto('/staff/products')
    await staff.getByRole('searchbox', { name: 'Buscar produtos' }).fill('E2E Catalog')
    const card = staff.getByRole('listitem', { name: original.name })
    await expect(card).toContainText(`Usado em: ${tournamentName}`)
    await card.getByRole('button', { name: 'Editar detalhes' }).click()
    await card.getByLabel('Nome do produto *').fill(revised.name)
    await card.getByLabel('Descrição dos benefícios *').fill(revised.description)
    await card.getByRole('button', { name: 'Revisar alteração' }).click()
    await expect(card.getByRole('link', { name: tournamentName })).toBeVisible()
    await card.getByRole('button', { name: 'Cancelar' }).click()
    await expect(staff.getByRole('heading', { name: original.name })).toBeVisible()

    await card.getByRole('button', { name: 'Editar detalhes' }).click()
    await card.getByLabel('Nome do produto *').fill(revised.name)
    await card.getByLabel('Descrição dos benefícios *').fill(revised.description)
    await card.getByRole('button', { name: 'Revisar alteração' }).click()
    await expect(card.getByRole('link', { name: tournamentName })).toBeVisible()
    await capture(staff, testInfo, '02-edit-review-lists-linked-tournament')
    await card.getByRole('button', { name: 'Confirmar alteração' }).click()
    const product = staff.getByRole('listitem', { name: revised.name })
    await expect(product).toContainText('Alteração salva.')

    await product.getByRole('button', { name: 'Desativar' }).click()
    await expect(product.getByRole('link', { name: tournamentName })).toBeVisible()
    await product.getByRole('button', { name: 'Confirmar desativação' }).click()
    await expect(product.getByText('Inativo', { exact: true })).toBeVisible()
    const second = await participant(browser, contexts, 'catalog-participant-b', tournamentId)
    await expect(second.getByRole('radio', { name: new RegExp(revised.name) })).toHaveCount(0)
    await capture(second, testInfo, '03-deactivated-product-not-offered')

    await product.getByRole('button', { name: 'Reativar' }).click()
    await expect(product).toContainText('pelo preço atual de R$ 60,00')
    await product.getByRole('button', { name: 'Confirmar reativação' }).click()
    await expect(product.getByText('Ativo', { exact: true })).toBeVisible()
    await product.getByRole('button', { name: 'Histórico de preços' }).click()
    await expect(product.getByRole('table')).toContainText('R$ 60,00')
    await expect(product.getByRole('table')).toContainText('Atual')
    await capture(staff, testInfo, '04-reactivated-product-with-price-history')

    await second.reload()
    await expect(second.getByRole('radio', { name: new RegExp(`${revised.name}.*60,00`) })).toBeVisible()
    await capture(second, testInfo, '05-reactivated-product-offered-with-revised-details')

    await first.reload()
    const registration = first.getByRole('region', { name: 'Sua inscrição' })
    await expect(registration).toContainText(original.name)
    await expect(registration).toContainText(original.description)
    await expect(first.getByRole('region', { name: 'Pagamento da inscrição' })).toContainText('R$ 60,00')
    await capture(first, testInfo, '06-existing-registration-keeps-original-terms')

    await product.getByRole('button', { name: 'Alterar preço' }).click()
    await product.getByLabel('Novo preço em BRL *').fill(revised.price)
    await product.getByRole('button', { name: 'Revisar alteração' }).click()
    await expect(product.getByRole('link', { name: tournamentName })).toBeVisible()
    await expect(product).toContainText('R$ 60,00')
    await expect(product).toContainText('R$ 75,50')
    await capture(staff, testInfo, '07-price-review-lists-linked-tournament')
    await product.getByRole('button', { name: 'Confirmar novo preço' }).click()
    await expect(product).toContainText('Alteração salva.')
    await expect(product.locator('.product-card-price')).toContainText('R$ 75,50')
    await expect(product.getByRole('table')).toContainText('R$ 75,50')
    await expect(product.getByRole('table')).toContainText('R$ 60,00')
    await capture(staff, testInfo, '08-new-price-recorded-in-history')

    await second.reload()
    await expect(second.getByRole('radio', { name: new RegExp(`${revised.name}.*75,50`) })).toBeVisible()
    await capture(second, testInfo, '09-new-price-offered-to-new-registrations')

    await first.reload()
    await expect(first.getByRole('region', { name: 'Pagamento da inscrição' })).toContainText('R$ 60,00')
    await expect(first.getByRole('region', { name: 'Pagamento da inscrição' })).not.toContainText('R$ 75,50')
    await capture(first, testInfo, '10-existing-registration-keeps-agreed-amount-after-price-change')
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
