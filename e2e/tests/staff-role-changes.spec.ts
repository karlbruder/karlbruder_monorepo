import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { fixtureData, fixturePassword } from '../fixture-data'
import { capture } from '../visual-evidence'

// Password grant responses and bearer headers must stay out of traces.
test.use({ trace: 'off' })

async function signIn(page: Page, email: string): Promise<string> {
  await page.goto('/account/sign-in')
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword)
  const grant = page.waitForResponse(response => response.url().includes('/token?grant_type=password') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  const response = await grant
  expect(response.status()).toBe(200)
  const token = (await response.json()).access_token as string
  await expect(page.getByRole('link', { name: 'Minhas inscrições' })).toBeVisible()
  return token
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: /conta/i }).first().click()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/account\/sign-in/)
}

test('staff role changes persist and fresh sessions enforce access', async ({ browser, request }, testInfo) => {
  test.setTimeout(120000)
  const data = fixtureData().staff_role_changes
  const contexts: BrowserContext[] = []
  try {
    const managerContext = await browser.newContext({ baseURL: 'http://localhost:5174' })
    contexts.push(managerContext)
    const targetContext = await browser.newContext({ baseURL: 'http://localhost:5174' })
    contexts.push(targetContext)
    const manager = await managerContext.newPage()
    const target = await targetContext.newPage()
    await signIn(manager, data.manager_email)
    let token = await signIn(target, data.target_email)
    const get = (path: string) => request.get(`http://localhost:5174/api${path}`, { headers: { Authorization: `Bearer ${token}` } })
    async function checkIdentity(role: string) {
      const me = await get('/users/me')
      expect(me.status()).toBe(200)
      const user = await me.json()
      expect(user.id).toBe(data.target_id)
      expect(user.app_metadata).toMatchObject({ karlbruder_role: role, staff_role_marker: 'preserve-me' })
    }
    await checkIdentity('regular_user')
    await manager.goto('/staff/users')
    const search = manager.getByLabel('Buscar por e-mail ou ID da conta')
    async function card(email: string) {
      await search.fill(email)
      const row = manager.getByRole('listitem').filter({ has: manager.getByRole('heading', { name: email, exact: true }) })
      await expect(row).toBeVisible()
      return row
    }
    async function sharedAccounts() {
      const snapshot = []
      for (const email of ['staff@example.test', 'participant@example.test']) {
        const row = await card(email)
        snapshot.push({ email, text: await row.locator('p').allTextContents() })
      }
      return snapshot
    }
    const before = await sharedAccounts()
    for (const [index, role, label] of [
      [1, 'guild_member', 'Membro da guilda'],
      [2, 'admin', 'Administrador'],
      [3, 'regular_user', 'Usuário comum'],
    ] as const) {
      let row = await card(data.target_email)
      await row.getByLabel('Nova função').selectOption(role)
      const patch = manager.waitForResponse(response => response.url().endsWith(`/api/staff/users/${data.target_id}`) && response.request().method() === 'PATCH')
      await row.getByRole('button', { name: 'Salvar função' }).click()
      expect((await patch).status()).toBe(200)
      await expect(row.getByRole('status')).toHaveText('Função atualizada.')
      await manager.reload()
      row = await card(data.target_email)
      await expect(row).toContainText(`Função atual: ${label}`)
      await capture(manager, testInfo, `${["01", "04", "07"][index - 1]}-directory-${role}-reloaded`)
      await signOut(target)
      token = await signIn(target, data.target_email)
      await checkIdentity(role)
      const staffStatus = role === 'admin' ? 200 : 403
      expect((await get('/staff/users')).status()).toBe(staffStatus)
      for (const id of [data.public_tournament_id, data.internal_tournament_id]) {
        expect((await get(`/staff/tournaments/${id}`)).status()).toBe(staffStatus)
      }
      expect((await get(`/tournaments/${data.internal_tournament_id}`)).status()).toBe(role === 'regular_user' ? 404 : 200)
      if (role === 'guild_member') {
        await target.goto(`/tournaments/${data.internal_tournament_id}/registration`)
        await expect(target.locator('body')).toContainText('E2E Staff Roles internal')
        await capture(target, testInfo, '02-member-internal-registration')
      }
      if (role === 'admin') {
        for (const [kind, id] of [['public', data.public_tournament_id], ['internal', data.internal_tournament_id]] as const) {
          await target.goto(`/staff/tournaments/${id}`)
          await expect(target.getByLabel('Nome do torneio', { exact: true })).toHaveValue(`E2E Staff Roles ${kind}`)
          await capture(target, testInfo, `${kind === "public" ? "05" : "06"}-admin-${kind}-tournament`)
        }
      } else {
        await target.goto('/staff/users')
        await expect(target.getByRole('alert').first()).toContainText('Acesso restrito à equipe.')
        await capture(target, testInfo, `${role === "guild_member" ? "03" : "08"}-${role}-staff-denied`)
        const result = await target.evaluate(async ({ accountId, tournamentId }) => {
          const modulePath = '/src/lib/api-client.ts'
          const { apiFetch } = await import(modulePath)
          const options = { authentication: 'required', expectedAccountId: accountId }
          const denied = await apiFetch(`/staff/tournaments/${tournamentId}`, {}, options)
          const me = await apiFetch('/users/me', {}, options)
          return { denied: denied.status, me: me.status, id: (await me.json()).id }
        }, { accountId: data.target_id, tournamentId: data.public_tournament_id })
        expect(result).toEqual({ denied: 403, me: 200, id: data.target_id })
      }
    }
    expect(await sharedAccounts()).toEqual(before)
    const managerCard = await card(data.manager_email)
    await expect(managerCard).toContainText(data.manager_id)
    await expect(managerCard).toContainText('Função atual: Administrador')
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
