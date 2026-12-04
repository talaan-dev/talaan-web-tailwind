import { expect, test, type Page } from '@playwright/test'

// v0.2.0 accessibility backlog: M3 (pan without dragging, Fit that fits) and M9 (pinch). Mock build.

/** The canvas transform as numbers. */
const view = (page: Page) =>
  page.locator('[style*="scale("]').first().evaluate((el) => {
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/.exec(el.style.transform)!
    return { x: Number(m[1]), y: Number(m[2]), k: Number(m[3]) }
  })

test('M3: the view can be moved with buttons, no dragging needed', async ({ page }) => {
  await page.goto('/ui/org')
  await expect(page.getByRole('treeitem').first()).toBeVisible()
  const moves = page.getByRole('group', { name: 'Move the view' })
  const a = await view(page)
  await moves.getByRole('button', { name: 'Move right' }).click()
  await moves.getByRole('button', { name: 'Move down' }).click()
  const b = await view(page)
  expect(b.x).toBeLessThan(a.x) // content shifts left: you see more to the right
  expect(b.y).toBeLessThan(a.y)
  await moves.getByRole('button', { name: 'Move left' }).click()
  await moves.getByRole('button', { name: 'Move up' }).click()
  expect(await view(page)).toEqual(a)
})

test('M3: zooming out goes far enough for Fit to show a big org', async ({ page }) => {
  await page.goto('/ui/org')
  await expect(page.getByRole('treeitem').first()).toBeVisible()
  for (let i = 0; i < 20; i++) await page.getByRole('button', { name: 'Zoom out' }).click()
  expect((await view(page)).k).toBeCloseTo(0.1, 2) // the floor, below the old 0.3/0.35
})

test.describe('touch', () => {
  test.use({ hasTouch: true })
  test('M9: two fingers pinch-zoom the org chart', async ({ page }) => {
    await page.goto('/ui/org')
    await expect(page.getByRole('treeitem').first()).toBeVisible()
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await page.getByRole('button', { name: 'Zoom out' }).click()
    const before = (await view(page)).k
    // A spot on the canvas background, clear of the people cards and the controls.
    const box = (await page.locator('.cursor-grab').boundingBox())!
    const y = box.y + box.height - 60, x = box.x + 80
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: string, pts: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ ...p, id: i + 1 })) })
    await touch('touchStart', [{ x, y }, { x: x + 50, y }])
    for (const d of [70, 90, 100]) await touch('touchMove', [{ x, y }, { x: x + d, y }])
    await touch('touchEnd', [])
    await expect.poll(async () => (await view(page)).k).toBeCloseTo(before * 2, 1) // fingers twice as far apart
  })
})
