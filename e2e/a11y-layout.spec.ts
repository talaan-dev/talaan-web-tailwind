import { expect, test, type Page } from '@playwright/test'

// v0.2.0 accessibility backlog: M4. Mock build.

/** Is the main nav after <main> in the DOM, and where is it drawn? */
const layout = (page: Page) =>
  page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Main"]')!
    const main = document.querySelector('main')!
    const n = nav.getBoundingClientRect()
    const m = main.getBoundingClientRect()
    return {
      navAfterMain: !!(main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING),
      navBelow: n.top >= m.bottom - 1,
      navLeft: n.right <= m.left + 1,
    }
  })

test('M4: on a phone the bottom nav also comes after the content in tab order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/ui/org')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await layout(page)).toMatchObject({ navAfterMain: true, navBelow: true })
})

test('M4: on a wide screen the sidebar comes first', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/ui/org')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await layout(page)).toMatchObject({ navAfterMain: false, navLeft: true })
})

test('M4: resizing moves the nav without losing the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/ui/people')
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 800 })
  await expect.poll(async () => (await layout(page)).navAfterMain).toBe(true)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page')
})

test('M4 follow-up: a focused nav link keeps focus when the layout crosses the breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/ui/people')
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible()
  const groups = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Groups' })
  await groups.focus()
  await page.setViewportSize({ width: 390, height: 800 }) // sidebar → bottom bar: the nav remounts
  await expect.poll(async () => (await layout(page)).navAfterMain).toBe(true)
  await expect(groups).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 800 }) // and back
  await expect.poll(async () => (await layout(page)).navAfterMain).toBe(false)
  await expect(groups).toBeFocused()
})

test('M4 follow-up: focus outside the nav stays where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/ui/people')
  const filter = page.getByLabel('Filter people')
  await filter.focus()
  await page.setViewportSize({ width: 390, height: 800 })
  await expect.poll(async () => (await layout(page)).navAfterMain).toBe(true)
  await expect(filter).toBeFocused()
})
