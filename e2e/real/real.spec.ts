import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// The same demo directory the seed wrote (e2e/seed/ldif.mjs). Test data only.
const demo = JSON.parse(readFileSync(new URL('../../src/api/demo-data.json', import.meta.url), 'utf8'))
const PW: string = demo.demoPassword

async function signIn(page: Page, user: string, password = PW, next = '/ui/org') {
  await page.goto('/ui/login?next=' + encodeURIComponent(next))
  await page.getByLabel('Username').fill(user)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(next.replace(/[?]/g, '\\?') + '$'))
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(r.violations.map((v) => v.id)).toEqual([])
}

test.describe.configure({ mode: 'serial' })

test('without a session, the app sends you to sign-in and back', async ({ page }) => {
  await page.goto('/ui/people')
  await expect(page).toHaveURL(/\/ui\/login\?next=%2Fui%2Fpeople$/)
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill('not-her-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText("don't match")
  await page.getByLabel('Password').fill(PW)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/ui\/people$/)
})

test('admin: the org from manager, with mixed-case values linked', async ({ page }) => {
  await signIn(page, 'maria')
  // Kai's manager is stored as 'UID=Paolo, OU=People, …' and must still hang under Paolo.
  await page.getByRole('treeitem', { name: /Paolo Garcia/ }).click()
  await expect(page.getByRole('dialog', { name: 'Paolo Garcia' }).getByRole('button', { name: 'Kai Lim' })).toBeVisible()
  await page.keyboard.press('Escape')
  await axe(page)
})

test('time travel: the earliest point has no Kai, and now does', async ({ page }) => {
  await signIn(page, 'maria')
  const slider = page.getByLabel('Show the org as of')
  await slider.focus()
  await page.keyboard.press('Home')
  await expect(page.getByText("You're viewing the past")).toBeVisible()
  await expect(page.getByRole('treeitem', { name: /Kai Lim/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByRole('treeitem', { name: /Kai Lim/ })).toBeVisible()
})

test('a directory manager: History and Groups, but not Cluster', async ({ page }) => {
  await signIn(page, 'maria', PW, '/ui/history') // manager by the access rules (group admins)
  await expect(page.getByText(/Ben Torres left/)).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link')).toHaveText(['People', 'Groups', 'Org', 'History', 'Me'])
  await page.goto('/ui/groups')
  await page.getByRole('button', { name: /^on-call/ }).click()
  await expect(page.getByRole('button', { name: /Mark Villanueva/ })).toBeVisible() // posixGroup memberUid 'Mark'
  await page.goto('/ui/cluster') // typed in: configured admin only, shown before asking the server
  await expect(page.getByText("This page isn't available to you.")).toBeVisible()
})

test('the configured admin also gets Cluster (a single server here)', async ({ page }) => {
  const pw = process.env.TALAAN_ADMIN_PASSWORD
  test.skip(!pw, 'set TALAAN_ADMIN_PASSWORD to sign in as the configured admin')
  await signIn(page, `cn=admin,${demo.suffix}`, pw, '/ui/cluster')
  await expect(page.getByText('This server runs on its own.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Cluster' })).toBeVisible()
})

test('admin reset: the new password works and the old one does not', async ({ page, browser }) => {
  await signIn(page, 'maria', PW, '/ui/people')
  await page.getByRole('button', { name: /Dan Aquino/ }).click()
  await page.getByRole('dialog', { name: 'Dan Aquino' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  const temp = await page.getByLabel('Temporary password').inputValue()
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByLabel('The new temporary password')).toHaveValue(temp)

  const dan = await browser.newPage()
  await signIn(dan, 'dan', temp)
  await dan.close()
  const old = await browser.newPage()
  await old.goto('/ui/login')
  await old.getByLabel('Username').fill('dan')
  await old.getByLabel('Password').fill(PW)
  await old.getByRole('button', { name: 'Sign in' }).click()
  await expect(old.getByRole('alert')).toBeVisible()
  await old.close()
})

test('self-service: only Org and Me; change password needs the current one', async ({ page }) => {
  await signIn(page, 'joy', PW, '/ui/me')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Org', 'Me'])
  await page.getByRole('link', { name: 'Change password' }).click()
  const next = 'Joy-new-pass-2026'
  await page.getByLabel('Current password').fill('not-the-current-one')
  await page.getByLabel('New password', { exact: true }).fill(next)
  await page.getByLabel('Type the new password again').fill(next)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByLabel('Current password')).toHaveAccessibleDescription(/That's not your current password/)
  await page.getByLabel('Current password').fill(PW)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Password changed' })).toBeVisible()
  // The rotated CSRF token is picked up: signing out is a write and must succeed.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/ui\/login/)
  await signIn(page, 'joy', next, '/ui/me')
})

test('the server sends the agreed headers on /ui/api', async ({ request }) => {
  const r = await request.get('/ui/api/me')
  expect(r.status()).toBe(401)
  expect(r.headers()['content-type']).toContain('application/problem+json')
  expect(r.headers()['cache-control']).toContain('no-store')
  expect(r.headers()['access-control-allow-origin']).toBeUndefined()
  expect((await r.json()).type).toBe('urn:talaan:problem:no-session')
})

test('an ordinary user gets the org chart as of now: no scrubber, no 403', async ({ page }) => {
  const refused: string[] = []
  page.on('response', (res) => res.url().includes('/ui/api/') && res.status() === 403 && refused.push(new URL(res.url()).pathname))
  await signIn(page, 'carla', PW, '/ui/org')
  await expect(page.getByRole('treeitem', { name: /Paolo Garcia/ })).toBeVisible()
  await expect(page.getByLabel('Show the org as of')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(refused).toEqual([])
})

test('an ordinary user typing People, Groups or History: "not available", no 403', async ({ page }) => {
  const refused: string[] = []
  page.on('response', (res) => res.url().includes('/ui/api/') && res.status() === 403 && refused.push(new URL(res.url()).pathname))
  await signIn(page, 'joy', 'Joy-new-pass-2026', '/ui/me') // joy changed her password earlier in this suite
  for (const [path, title] of [['/ui/people', 'People'], ['/ui/groups', 'Groups'], ['/ui/history', 'History']]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByText("This page isn't available to you.")).toBeVisible()
  }
  expect(refused).toEqual([])
})

test("a directory manager's own Me page", async ({ page }) => {
  await signIn(page, 'maria', PW, '/ui/me')
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Santos' })).toBeVisible()
  await expect(page.getByText('Maria Santos joined as Chief executive officer')).toBeVisible()
})

test("an ordinary user's own history reads in plain sentences", async ({ page }) => {
  await signIn(page, 'carla', PW, '/ui/me')
  await expect(page.getByText('Carla Ramos: now reports to Paolo Garcia')).toBeVisible()
  await expect(page.getByText(/objectClass changed/)).toHaveCount(0)
})

test('must change at next login: a reset with the box ticked sends the person to Change password first', async ({ page, browser }) => {
  await signIn(page, 'maria', PW, '/ui/people')
  await page.getByRole('button', { name: /Ella Flores/ }).click()
  await page.getByRole('dialog', { name: 'Ella Flores' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  const box = page.getByLabel('Make Ella choose a new password at the next sign-in') // shown: the server advertises it
  await expect(box).not.toBeChecked() // unchecked by default in 0.6.0
  await box.check()
  const temp = await page.getByLabel('Temporary password').inputValue()
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByText('Ella will be asked to choose a new one at the next sign-in.')).toBeVisible()

  const ella = await browser.newPage()
  await ella.goto('/ui/login?next=' + encodeURIComponent('/ui/org'))
  await ella.getByLabel('Username').fill('ella')
  await ella.getByLabel('Password').fill(temp)
  await ella.getByRole('button', { name: 'Sign in' }).click()
  await expect(ella).toHaveURL(/\/ui\/me\/password$/) // not /ui/org: the change comes first
  await expect(ella.getByRole('status').filter({ hasText: 'Choose a new password to continue.' })).toBeVisible()
  await expect(ella.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Me'])
  const next = 'Ella-new-pass-2026'
  await ella.getByLabel('Current password').fill(temp)
  await ella.getByLabel('New password', { exact: true }).fill(next)
  await ella.getByLabel('Type the new password again').fill(next)
  await ella.getByRole('button', { name: 'Change password' }).click()
  await expect(ella).toHaveURL(/\/ui\/org$/)
  await expect(ella.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Org', 'Me'])
  await ella.close()
})

test('S8: when a working session ends, the sign-in page says so and returns you afterwards', async ({ page, context }) => {
  await signIn(page, 'maria', PW, '/ui/people')
  const carla = page.getByRole('button', { name: /Carla Ramos/ })
  await expect(carla).toBeVisible() // the list has loaded: ending the session now can't race it
  await context.clearCookies() // the session ends (expiry, or a password change elsewhere)
  await carla.click() // needs the server: her history
  await expect(page).toHaveURL(/\/ui\/login\?next=.*&expired=1$/)
  await expect(page.getByRole('alert')).toHaveText('Your session has ended. Sign in again.')
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill(PW)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/ui\/people$/)
})
