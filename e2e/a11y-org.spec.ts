import { expect, test, type Page } from '@playwright/test'

// v0.1.1 accessibility fixes, group C (org view, scrubber, contrast). Mock build.

/** WCAG contrast of two computed CSS colours ("rgb(...)"), evaluated in the page. */
async function contrast(page: Page, fg: string, bg: string) {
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

const tree = (page: Page, name: RegExp) => page.getByRole('treeitem', { name })

test('S6: the org tree follows the ARIA tree keys (Up/Down, Right/Left, Home/End)', async ({ page }) => {
  await page.goto('/ui/org')
  await tree(page, /Maria Santos/).focus()
  await page.keyboard.press('ArrowDown')
  await expect(tree(page, /Ana Cruz/)).toBeFocused() // next visible node
  await page.keyboard.press('ArrowRight')
  await expect(tree(page, /Luis Castillo/)).toBeFocused() // open node: first report
  await page.keyboard.press('ArrowLeft')
  await expect(tree(page, /Ana Cruz/)).toBeFocused() // leaf: its manager
  await page.keyboard.press('ArrowLeft') // open node: close it
  await expect(tree(page, /Ana Cruz/)).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('ArrowDown')
  await expect(tree(page, /Jose Reyes/)).toBeFocused() // Ana's reports are hidden now
  await page.keyboard.press('ArrowUp')
  await expect(tree(page, /Ana Cruz/)).toBeFocused()
  await page.keyboard.press('ArrowRight') // closed node: open it, focus stays
  await expect(tree(page, /Ana Cruz/)).toHaveAttribute('aria-expanded', 'true')
  await expect(tree(page, /Ana Cruz/)).toBeFocused()
  await page.keyboard.press('End')
  await expect(tree(page, /Ella Flores/)).toBeFocused() // last visible node (depth-first)
  await page.keyboard.press('Home')
  await expect(tree(page, /Maria Santos/)).toBeFocused()
})

test('S6: every treeitem states its level, position and set size (the flat tree structure)', async ({ page }) => {
  await page.goto('/ui/org')
  const expected: [RegExp, string, string, string][] = [
    [/Maria Santos/, '1', '1', '1'],
    [/Ana Cruz/, '2', '1', '3'],
    [/Jose Reyes/, '2', '2', '3'],
    [/Ramon Dela Cruz/, '2', '3', '3'],
    [/Luis Castillo/, '3', '1', '2'],
    [/Paolo Garcia/, '3', '3', '3'],
    [/Kai Lim/, '4', '3', '3'],
  ]
  for (const [name, level, pos, size] of expected) {
    const item = tree(page, name)
    await expect(item).toHaveAttribute('aria-level', level)
    await expect(item).toHaveAttribute('aria-posinset', pos)
    await expect(item).toHaveAttribute('aria-setsize', size)
  }
})

test('S4: the scrubber keeps focus at both ends and on "Back to now"', async ({ page }) => {
  await page.goto('/ui/org?asOf=22') // one change before now
  const next = page.getByRole('button', { name: 'Next change' })
  await next.click()
  await expect(page.getByText("You're viewing the past")).toHaveCount(0) // reached now
  await expect(next).toBeFocused() // still focused, now aria-disabled
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Enter') // does nothing at now (click() would wait: Playwright treats aria-disabled as disabled)
  await expect(page).not.toHaveURL(/asOf=/)

  await page.goto('/ui/org?asOf=5')
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByLabel('Show the org as of')).toBeFocused() // not <body>

  await page.goto('/ui/org?asOf=1')
  const prev = page.getByRole('button', { name: 'Previous change' })
  await expect(prev).toHaveAttribute('aria-disabled', 'true')
  await prev.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/asOf=1$/)
  await expect(prev).toBeFocused()
})

test('S5: in forced colours, focus draws a real outline', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/ui/me/password')
  const input = page.getByLabel('Current password')
  await input.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab') // keyboard focus, so :focus-visible applies
  await expect(input).toBeFocused()
  expect(await input.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
})

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme })
    test('M1, M2, S7: borders, org lines and the tree focus ring reach 3:1', async ({ page }) => {
      await page.goto('/ui/people')
      const filter = page.getByLabel('Filter people')
      const [border, behind] = await filter.evaluate((el) => {
        const bg = getComputedStyle(document.querySelector('main')!).backgroundColor
        return [getComputedStyle(el).borderTopColor, bg === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : bg]
      })
      expect(await contrast(page, border, behind)).toBeGreaterThanOrEqual(3) // M1

      await page.goto('/ui/org')
      const [stroke, canvas] = await page.locator('svg path').first().evaluate((el) => [
        getComputedStyle(el).stroke,
        getComputedStyle(document.body).backgroundColor,
      ])
      expect(await contrast(page, stroke, canvas)).toBeGreaterThanOrEqual(3) // M2

      const ana = tree(page, /Ana Cruz/)
      await tree(page, /Maria Santos/).focus()
      await page.keyboard.press('ArrowDown') // keyboard focus → :focus-visible ring
      await expect(ana).toBeFocused()
      // Polled: the ring can still be fading in (CI saw a half-drawn shadow), so wait until it has settled.
      await expect.poll(async () => {
        const [ring, card] = await ana.evaluate((el) => {
          const s = getComputedStyle(el)
          const ringShadow = /((?:rgba?|oklch|color)\([^)]*\)) 0px 0px 0px (?!0px)/.exec(s.boxShadow) // the spread one, not the drop shadow
          return [ringShadow?.[1] ?? '', s.backgroundColor]
        })
        return ring ? contrast(page, ring, card) : 0
      }).toBeGreaterThanOrEqual(3) // S7
    })
  })
}
