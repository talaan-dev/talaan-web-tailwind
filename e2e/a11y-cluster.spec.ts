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

test('a leaderless cluster shows "No leader right now" in a status region', async ({ page }) => {
  await page.goto('/ui/cluster?as=root')
  await expect(page.getByRole('table', { name: 'Cluster members' })).toBeVisible()
  const leaderStatus = page.getByRole('status').filter({ hasText: /No leader right now/ })
  await expect(leaderStatus).toHaveCount(0)
  await page.goto('/ui/cluster?as=root&cluster=leaderless')
  await expect(leaderStatus).toBeVisible()
})
