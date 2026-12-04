import { expect, test, type Page } from '@playwright/test'

// v0.1.1 accessibility fixes, group B (form errors, live rule count). Mock build.

const status = (page: Page) => page.getByRole('status').filter({ hasText: /rules met/ })

test('S2: change password lists the problems and puts the cursor on the first one', async ({ page }) => {
  await page.goto('/ui/me/password')
  await page.getByLabel('Type the new password again').fill('short')
  await page.getByRole('button', { name: 'Change password' }).click()

  const summary = page.locator('[data-error-summary]')
  await expect(summary).toBeVisible()
  await expect(summary).not.toHaveAttribute('role') // the focused field reads the error; no second announcement
  await expect(summary.getByRole('listitem')).toHaveCount(3) // current missing, new too short, no match
  await expect(page.getByLabel('Current password')).toBeFocused()
  await expect(page.getByLabel('Current password')).toHaveAttribute('aria-invalid', 'true')

  await summary.getByRole('link', { name: /^New password/ }).click() // each entry goes to its field
  await expect(page.getByLabel('New password', { exact: true })).toBeFocused()

  await page.getByLabel('Current password').fill('wrong-password') // a server-side error lands the same way
  await page.getByLabel('New password', { exact: true }).fill('Bright-river-42')
  await page.getByLabel('Type the new password again').fill('Bright-river-42')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(summary.getByRole('listitem')).toHaveText([/That's not your current password/])
  await expect(page.getByLabel('Current password')).toBeFocused()
})

test('S2: a rejected admin reset puts the cursor back in the password field', async ({ page }) => {
  await page.goto('/ui/people')
  await page.getByRole('button', { name: /Carla Ramos/ }).click()
  await page.getByRole('dialog', { name: 'Carla Ramos' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  const field = page.getByLabel('Temporary password')
  await field.fill('short')
  await page.getByRole('button', { name: 'Reset password' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('at least 12 characters')
  await expect(field).toBeFocused()
  await expect(field).toHaveAttribute('aria-invalid', 'true')
})

test('S3: a polite status counts the rules met, once typing pauses, and is silent when empty', async ({ page }) => {
  await page.goto('/ui/me/password')
  const s = status(page)
  await expect(page.getByRole('status').and(page.locator('.sr-only'))).toHaveCount(1) // there from the start
  await expect(page.getByRole('status').and(page.locator('.sr-only'))).toHaveText('')

  const next = page.getByLabel('New password', { exact: true })
  await next.pressSequentially('Bright', { delay: 50 })
  await expect(s).toHaveCount(0) // not on every key
  await expect(s).toHaveText(/^\d+ of \d+ rules met$/, { timeout: 3000 })
  await next.fill('Bright-river-42')
  const total = (await page.getByRole('list', { name: 'Password rules' }).getByRole('listitem').count()).toString()
  await expect(s).toHaveText(`${total} of ${total} rules met`)
  await next.fill('')
  await expect(page.getByRole('status').and(page.locator('.sr-only'))).toHaveText('')
})

test('S3: the admin reset checklist has the same status', async ({ page }) => {
  await page.goto('/ui/people')
  await page.getByRole('button', { name: /Carla Ramos/ }).click()
  await page.getByRole('dialog', { name: 'Carla Ramos' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click() // a generated password: every rule met
  const total = (await page.getByRole('list', { name: 'Password rules' }).getByRole('listitem').count()).toString()
  await expect(status(page)).toHaveText(`${total} of ${total} rules met`)
})
