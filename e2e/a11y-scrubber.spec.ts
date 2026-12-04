import { expect, test, type Page } from '@playwright/test'

// v0.2.0 accessibility backlog: M8. Mock build.

/** WCAG contrast of two computed CSS colours ("rgb(...)"). */
async function contrast(page: Page, fg: string, bg: string) {
  // Only plain rgb() makes sense below; an oklch() or alpha colour must fail loudly, not give a ratio (Carl).
  expect(fg).toMatch(/^rgb\(/)
  expect(bg).toMatch(/^rgb\(/)
  return page.evaluate(([a, b]) => {
    const lum = (c: string) => {
      const [r, g, bl] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
        const x = Number(v) / 255
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
    }
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }, [fg, bg] as const)
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme })
    test('M8: the scrubber ticks still ahead reach 3:1', async ({ page }) => {
      await page.goto('/ui/org?asOf=5')
      const slider = page.getByLabel('Show the org as of')
      await expect(slider).toBeVisible()
      const [tick, bg] = await slider.evaluate((el) => {
        const ticks = [...el.parentElement!.querySelectorAll<HTMLElement>('[aria-hidden] > span')]
        const card = el.closest('.bg-card') ?? document.body
        return [getComputedStyle(ticks.at(-1)!).backgroundColor, getComputedStyle(card).backgroundColor]
      })
      expect(await contrast(page, tick, bg)).toBeGreaterThanOrEqual(3)
    })
  })
}

test('M8: the slider says which change it is on, not only when', async ({ page }) => {
  await page.goto('/ui/org?asOf=5')
  const slider = page.getByLabel('Show the org as of')
  const total = (await page.getByText(/^Change \d+ of \d+/).textContent())!.match(/of (\d+)/)![1]
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^Change 5 of ${total}, .+: .+`))
  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^Change ${total} of ${total}, now: `))
})
