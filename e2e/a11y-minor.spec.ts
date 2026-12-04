import { expect, test } from '@playwright/test'

// v0.2.0 accessibility backlog: the minor findings (m1–m5). Mock build.

test('m5: copying the new temporary password is announced inside the dialog', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/ui/people')
  await page.getByRole('button', { name: /Carla Ramos/ }).click()
  await page.getByRole('dialog', { name: 'Carla Ramos' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Reset password' }).click()
  const done = page.getByRole('dialog', { name: 'Password reset for Carla Ramos' })
  const status = done.getByRole('status')
  await expect(status).toHaveText('') // mounted before it speaks
  await done.getByRole('button', { name: 'Copy' }).click()
  await expect(status).toHaveText('Copied to the clipboard.')
  await expect(done.getByRole('button', { name: 'Copied' })).toBeVisible()
})

test('m1: every History link has its own name', async ({ page }) => {
  await page.goto('/ui/history')
  const links = page.getByRole('link', { name: /^Show org as of this/ })
  await expect(links.first()).toBeVisible()
  const names = await links.evaluateAll((ls) => ls.map((l) => l.textContent))
  expect(new Set(names).size).toBe(names.length)
  expect(names[0]).toMatch(/^Show org as of this \(change #\d+\)$/)
})

test('m2: the scrubber tip shows on small screens too', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/ui/org?asOf=12')
  await expect(page.getByText(/^Tip: focus the slider/)).toBeVisible()
})

test('m3: the search shortcut is announced as a shortcut, not as part of the name', async ({ page }) => {
  await page.goto('/ui/org')
  const search = page.getByRole('button', { name: 'Search people and actions', exact: true })
  await expect(search).toHaveAttribute('aria-keyshortcuts', 'Control+K')
  await expect(search.locator('kbd')).toHaveText('Ctrl K')
})

test('m3: on a Mac the shortcut reads ⌘ K', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' }))
  await page.goto('/ui/org')
  const search = page.getByRole('button', { name: 'Search people and actions', exact: true })
  await expect(search).toHaveAttribute('aria-keyshortcuts', 'Meta+K')
  await expect(search.locator('kbd')).toHaveText('⌘ K')
  await page.keyboard.press('Meta+k')
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible()
})

test('m4: the theme button says what pressing it does', async ({ page }) => {
  await page.goto('/ui/org')
  await page.getByRole('button', { name: 'Theme: system. Switch to light' }).click()
  await page.getByRole('button', { name: 'Theme: light. Switch to dark' }).click()
  await expect(page.getByRole('button', { name: 'Theme: dark. Switch to system' })).toBeVisible()
})

// m6 (checked, not a bug today): the Cluster table's overflow-x-auto wrapper would need to be
// focusable only if it scrolled. At 200% zoom (640 px) and at the 320 px reflow width it doesn't.
for (const width of [640, 320]) {
  test(`m6: the Cluster table fits without scrolling at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/ui/cluster?as=root')
    const table = page.getByRole('table', { name: 'Cluster members' })
    await expect(table).toBeVisible()
    const [scroll, client] = await table.evaluate((t) => [t.parentElement!.scrollWidth, t.parentElement!.clientWidth])
    expect(scroll).toBeLessThanOrEqual(client)
  })
}
