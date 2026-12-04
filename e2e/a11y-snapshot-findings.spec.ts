import { expect, test } from '@playwright/test'

// Findings from the accessibility-tree snapshots (#34). Mock build.

test('the search palette is named and described when open, and absent from the page when closed', async ({ page }) => {
  await page.goto('/ui/people')
  await expect(page.getByRole('button', { name: /Carla Ramos/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Search' })).toHaveCount(0)
  await expect(page.getByText('Find a person or run an action')).toHaveCount(0)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Search' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleDescription('Find a person or run an action')
})
