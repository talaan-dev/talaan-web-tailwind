import { expect, test } from '@playwright/test'

// v0.1.1 accessibility fixes, group A (focus, titles, announcements). Mock build.

test('S9: every page has its own title', async ({ page }) => {
  for (const [path, title] of [
    ['/ui/org', 'Org · Talaan'],
    ['/ui/people', 'People · Talaan'],
    ['/ui/groups', 'Groups · Talaan'],
    ['/ui/history', 'History · Talaan'],
    ['/ui/me', 'Me · Talaan'],
    ['/ui/me/password', 'Change password · Talaan'],
    ['/ui/login', 'Sign in · Talaan'],
    ['/ui/cluster?as=root', 'Cluster · Talaan'],
  ]) {
    await page.goto(path)
    await expect(page).toHaveTitle(title)
  }
})

test("S1: after a navigation, focus lands on the new page's heading, not <body>", async ({ page }) => {
  await page.goto('/ui/org')
  await expect(page.getByRole('heading', { level: 1, name: 'Who reports to whom' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'People' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeFocused()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'History' }).click() // a lazy page
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeFocused()
})

test('S1: scrubbing (?asOf=) keeps focus on the slider', async ({ page }) => {
  await page.goto('/ui/org')
  const slider = page.getByLabel('Show the org as of')
  await slider.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/asOf=/)
  await expect(slider).toBeFocused()
})

test('S1 + M5: a failed sign-in keeps focus and ties the error to the fields', async ({ page }) => {
  await page.goto('/ui/login')
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill('wrong')
  const submit = page.getByRole('button', { name: 'Sign in' })
  await submit.click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText("don't match")
  await expect(submit).toBeFocused() // not <body>
  const id = await alert.getAttribute('id')
  for (const label of ['Username', 'Password']) {
    const input = page.getByLabel(label)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', id!)
  }
})

test('M5: a missing username marks and focuses only that field', async ({ page }) => {
  await page.goto('/ui/login')
  await page.getByLabel('Password').fill('something')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('Enter your username.')
  await expect(page.getByLabel('Username')).toBeFocused()
  await expect(page.getByLabel('Username')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('Password')).toHaveAttribute('aria-invalid', 'false')
})

test('S1: a successful sign-in focuses the destination heading', async ({ page }) => {
  await page.goto('/ui/login?next=' + encodeURIComponent('/ui/people'))
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill('Old-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeFocused()
})

test('S8: the sign-in page says when a session ended, and only then', async ({ page }) => {
  await page.goto('/ui/login?expired=1&next=%2Fui%2Forg')
  await expect(page.getByRole('alert')).toHaveText('Your session has ended. Sign in again.')
  await page.goto('/ui/login?next=%2Fui%2Forg') // a first visit: no such message
  await expect(page.getByRole('alert')).toHaveCount(0)
})
