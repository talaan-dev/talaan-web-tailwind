import { expect, test } from '@playwright/test'

// v0.2.0 accessibility backlog: M7. Mock build; the mock reads ?fail= on every call.

const failFromNowOn = (page: import('@playwright/test').Page) =>
  page.evaluate(() => history.replaceState(null, '', location.pathname + location.search + '&fail=cluster'))

test('M7: a failed refresh keeps the last status on screen, and says so', async ({ page }) => {
  await page.clock.install()
  await page.goto('/ui/cluster?as=root')
  const table = page.getByRole('table', { name: 'Cluster members' })
  await expect(table).toBeVisible()
  await failFromNowOn(page)
  await page.clock.runFor(11_000)
  // An always-mounted sr-only status speaks; the visible notice carries Try again.
  await expect(page.getByRole('status').filter({ hasText: "Couldn't refresh" })).toHaveCount(1)
  await expect(page.getByText(/^Couldn't refresh/).and(page.locator(':not([role=status])'))).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(table).toBeVisible() // not wiped
})

test('M7: updates can be paused and resumed', async ({ page }) => {
  await page.clock.install()
  await page.goto('/ui/cluster?as=root')
  await expect(page.getByRole('table', { name: 'Cluster members' })).toBeVisible()
  await page.getByRole('button', { name: 'Pause updates' }).click()
  await expect(page.getByText('Updates are paused.')).toBeVisible()
  await failFromNowOn(page)
  await page.clock.runFor(31_000) // past the 30 s staleTime, so a focus refetch would fire if allowed
  await page.evaluate(() => {
    // TanStack Query's focus manager listens for visibilitychange.
    window.dispatchEvent(new Event('visibilitychange'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(1_000)
  await expect(page.getByText(/^Couldn't refresh/)).toHaveCount(0) // paused: no refresh on the timer or on focus

  await page.getByRole('button', { name: 'Resume updates' }).click()
  await expect(page.getByText('Refreshes every 10 seconds.')).toBeVisible()
  await page.clock.runFor(11_000)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible() // resumed: it refreshes again
})

test('losing the leader fills the always-mounted status', async ({ page }) => {
  await page.clock.install()
  await page.goto('/ui/cluster?as=root')
  const table = page.getByRole('table', { name: 'Cluster members' })
  await expect(table).toBeVisible()
  // The status region sits just above the members table. Tag this node so we can prove it is the same one afterwards.
  await table.locator('xpath=../preceding-sibling::p[@role="status"][1]').evaluate((el) => {
    el.dataset.probe = 'leader'
  })
  const probe = page.locator('[data-probe=leader]')
  await expect(probe).toBeEmpty()
  await page.evaluate(() => history.replaceState(null, '', location.pathname + location.search + '&cluster=leaderless'))
  await page.clock.runFor(11_000)
  await expect(probe).toHaveText(/No leader right now/)
  await expect(probe).toHaveCount(1)
})
