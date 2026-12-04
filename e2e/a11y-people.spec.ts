import { expect, test } from '@playwright/test'

// v0.2.0 accessibility backlog: M6. Mock build.

test('M6: the People filter says how many match, once typing pauses, and is silent when empty', async ({ page }) => {
  await page.goto('/ui/people')
  const status = page.getByRole('status').filter({ hasText: /match/ })
  const filter = page.getByLabel('Filter people')
  await expect(page.getByRole('button', { name: /Carla Ramos/ })).toBeVisible()
  await expect(status).toHaveCount(0)

  await filter.pressSequentially('ramos', { delay: 50 })
  await expect(status).toHaveCount(0) // not on every key
  const rows = await page.getByRole('table').getByRole('row').count() - 1 // minus the header
  await expect(status).toHaveText(rows === 1 ? '1 person matches' : `${rows} people match`)

  await filter.fill('zzz-nobody')
  await expect(status).toHaveText('No one matches')
})
