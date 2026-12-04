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
  await expect(page.getByRole('status').filter({ hasText: "Couldn't refresh" })).toBeVisible()
  await expect(table).toBeVisible() // not wiped
})

test('M7: updates can be paused and resumed', async ({ page }) => {
  await page.clock.install()
  await page.goto('/ui/cluster?as=root')
  await expect(page.getByRole('table', { name: 'Cluster members' })).toBeVisible()
  await page.getByRole('button', { name: 'Pause updates' }).click()
  await expect(page.getByText('Updates are paused.')).toBeVisible()
  await failFromNowOn(page)
  await page.clock.runFor(30_000)
  await expect(page.getByText("Couldn't refresh")).toHaveCount(0) // paused: no refresh was attempted

  await page.getByRole('button', { name: 'Resume updates' }).click()
  await expect(page.getByText('Refreshes every 10 seconds.')).toBeVisible()
  await page.clock.runFor(11_000)
  await expect(page.getByText("Couldn't refresh")).toBeVisible() // resumed: it refreshes again
})
