import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS // set to a directory to save screenshots

// Fail on any CSP violation: the strict policy is a requirement, not a hope.
async function watchCsp(page: Page) {
  const violations: string[] = []
  page.on('console', (m) => m.text().includes('Content Security Policy') && violations.push(m.text()))
  return violations
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

const screens = [
  { name: 'org', path: '/ui/org', ready: 'Who reports to whom' },
  { name: 'org-past', path: '/ui/org?asOf=12', ready: "You're viewing the past" },
  { name: 'people', path: '/ui/people', ready: 'Filter people' },
  { name: 'me', path: '/ui/me', ready: 'My team' },
  { name: 'password', path: '/ui/me/password', ready: 'Password rules' },
  { name: 'history', path: '/ui/history', ready: 'Every change to the directory' },
  { name: 'groups', path: '/ui/groups', ready: 'Pick a group to see its members' },
  { name: 'cluster', path: '/ui/cluster?as=root', ready: '(answered this page)' },
  { name: 'login', path: '/ui/login', ready: 'Username' },
]

for (const scheme of ['light', 'dark'] as const) {
  for (const vp of [{ n: 'desktop', width: 1440, height: 900 }, { n: 'phone', width: 390, height: 844 }]) {
    test.describe(`${scheme} ${vp.n}`, () => {
      test.use({ colorScheme: scheme, viewport: { width: vp.width, height: vp.height } })
      for (const s of screens) {
        test(`${s.name}: accessible, CSP-clean`, async ({ page }) => {
          const csp = await watchCsp(page)
          await page.goto(s.path)
          await expect(page.getByText(s.ready).or(page.getByLabel(s.ready)).first()).toBeVisible()
          await page.waitForTimeout(300)
          await axe(page)
          if (SHOTS) {
            // Docs screenshots must not show the mock's test password (readers could take it for a default).
            await page.locator('[data-mock-hint]').evaluateAll((els) => els.forEach((el) => el.remove()))
            await page.screenshot({ path: `${SHOTS}/${s.name}-${scheme}-${vp.n}.png` })
          }
          expect(csp).toEqual([])
        })
      }
      test('profile sheet: accessible, CSP-clean', async ({ page }) => {
        const csp = await watchCsp(page)
        await page.goto('/ui/people')
        await page.getByRole('button', { name: /Carla Ramos/ }).click()
        await expect(page.getByRole('dialog', { name: 'Carla Ramos' })).toBeVisible()
        await page.waitForTimeout(300)
        await axe(page)
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/profile-${scheme}-${vp.n}.png` })
        expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden') // scroll lock holds
        expect(csp).toEqual([])
      })
    })
  }
}

test('scrubber: the org re-flows to the past and back', async ({ page }) => {
  await page.goto('/ui/org')
  await expect(page.getByRole('treeitem', { name: /Kai Lim/ })).toBeVisible()
  const slider = page.getByLabel('Show the org as of')
  await slider.fill('12') // right after Carla moved to Paolo
  await expect(page.getByText("You're viewing the past")).toBeVisible()
  await expect(page.getByRole('treeitem', { name: /Kai Lim/ })).toHaveCount(0) // joined later
  await expect(page.getByRole('treeitem', { name: /Rose Navarro.*has since left/ })).toBeVisible()
  await expect(page).toHaveURL(/asOf=12/)
  await page.getByRole('button', { name: 'Previous change' }).click()
  await expect(page).toHaveURL(/asOf=11/)
  await expect(page.getByRole('treeitem', { name: /Carla Ramos/ })).toBeVisible()
  await page.getByRole('button', { name: 'Back to now' }).click()
  await expect(page.getByRole('treeitem', { name: /Kai Lim/ })).toBeVisible()
})

test('org: keyboard moves through the tree and Enter opens a profile', async ({ page }) => {
  await page.goto('/ui/org')
  await page.getByRole('treeitem', { name: /Maria Santos/ }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('treeitem', { name: /Ana Cruz/ })).toBeFocused()
  await page.keyboard.press('ArrowRight') // APG: an open node goes to its first report
  await expect(page.getByRole('treeitem', { name: /Luis Castillo/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Luis Castillo' })).toBeVisible()
})

test('command palette finds a person', async ({ page }) => {
  await page.goto('/ui/people')
  await expect(page.getByLabel('Filter people')).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder(/Type a name/).fill('mendoza')
  await expect(page.getByRole('option', { name: /Joy Mendoza/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Joy Mendoza' })).toBeVisible()
})

test('change password: policy, wrong current, throttle, then success', async ({ page }) => {
  await page.goto('/ui/me/password')
  const current = page.getByLabel('Current password')
  const next = page.getByLabel('New password', { exact: true })
  const confirm = page.getByLabel('Type the new password again')
  const submit = page.getByRole('button', { name: 'Change password' })

  await next.fill('short')
  await expect(page.getByRole('listitem').filter({ hasText: 'At least 12 characters' })).toContainText('not met')
  await current.fill('x')
  await confirm.fill('short')
  await submit.click()
  await expect(next).toHaveAccessibleDescription(/New password: at least 12 characters/)

  await next.fill('Bright-river-42')
  await confirm.fill('Bright-river-42')
  for (let i = 0; i < 3; i++) {
    await current.fill('wrong-password')
    await submit.click()
    await expect(current).toHaveAccessibleDescription(/That's not your current password/)
    await expect(current).toHaveValue('') // cleared once the server answered
  }
  await current.fill('wrong-password')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Too many attempts. Wait 2 minutes')
  await expect(submit).toBeDisabled()

  await page.reload() // the mock's counters live in the page; a reload starts clean
  await page.getByLabel('Current password').fill('Old-password-1')
  await page.getByLabel('New password', { exact: true }).fill('Bright-river-42')
  await page.getByLabel('Type the new password again').fill('Bright-river-42')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Password changed' })).toBeVisible()
})

test('self-service users see only Me and Org', async ({ page }) => {
  await page.goto('/ui/me?as=self')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link')).toHaveText(['Org', 'Me'])
})

test('groups: picking a group lists its members, which open profiles', async ({ page }) => {
  await page.goto('/ui/groups')
  await page.getByRole('button', { name: /^on-call/ }).click()
  await expect(page.getByRole('heading', { name: 'on-call' })).toBeVisible()
  await page.getByRole('button', { name: /Mark Villanueva/ }).click()
  await expect(page.getByRole('dialog', { name: 'Mark Villanueva' })).toBeVisible()
})

test('cluster: leader, voters, and the single-server state (configured admin)', async ({ page }) => {
  await page.goto('/ui/cluster?as=root')
  await expect(page.getByRole('row', { name: /Member 1.*Leader/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Member 4.*Learner/ })).toBeVisible()
  await page.goto('/ui/cluster?as=root&cluster=none')
  await expect(page.getByText('This server runs on its own.')).toBeVisible()
})

test('mixed-case manager and member values still link up (DNs compare case-insensitively)', async ({ page }) => {
  await page.goto('/ui/people')
  await expect(page.getByRole('row', { name: /Kai Lim.*Paolo Garcia/ })).toBeVisible() // manager written 'UID=Paolo, OU=People, …'
  await page.getByRole('button', { name: /Paolo Garcia/ }).click()
  await expect(page.getByRole('dialog', { name: 'Paolo Garcia' }).getByRole('button', { name: 'Kai Lim' })).toBeVisible()
  await page.goto('/ui/groups')
  await page.getByRole('button', { name: /^on-call/ }).click()
  await expect(page.getByRole('button', { name: /Mark Villanueva/ })).toBeVisible() // memberUid 'Mark'
})

test('sign in returns only to a safe path, and sign out goes to sign-in', async ({ page }) => {
  await page.goto('/ui/login?next=' + encodeURIComponent('//evil.example/x'))
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill('wrong')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText("don't match")
  await page.getByLabel('Password').fill('Old-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/ui\/org$/) // the unsafe next fell back to /ui/
  await page.goto('/ui/login?next=' + encodeURIComponent('/ui/people'))
  await page.getByLabel('Username').fill('maria')
  await page.getByLabel('Password').fill('Old-password-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/ui\/people$/)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/ui\/login$/)
})

test('a failed load says what failed and offers to try again', async ({ page }) => {
  for (const [path, what] of [['/ui/people?fail=search', 'people'], ['/ui/history?fail=events', 'the history'], ['/ui/org?fail=search', 'the org']]) {
    await page.goto(path)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText(`Couldn't load ${what}.`, { timeout: 10_000 }) // after the one GET retry
    await expect(alert).toContainText('The directory did not answer in time.')
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible()
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(r.violations).toEqual([])
  }
})

test.describe('motion', () => {
  const sheetAnimation = async (page: Page) => {
    await page.goto('/ui/people')
    await page.getByRole('button', { name: /Carla Ramos/ }).click()
    return page.getByRole('dialog', { name: 'Carla Ramos' }).evaluate((el) => getComputedStyle(el).animationDuration)
  }
  test.describe('reduced', () => {
    test.use({ reducedMotion: 'reduce' })
    test('sheets appear instantly', async ({ page }) => expect(parseFloat(await sheetAnimation(page))).toBeLessThan(0.001))
  })
  test.describe('full', () => {
    test.use({ reducedMotion: 'no-preference' })
    test('sheets slide in', async ({ page }) => expect(parseFloat(await sheetAnimation(page))).toBeGreaterThan(0.1))
  })
})

test('admin reset: confirm, generated password meets policy, shown once, never kept', async ({ page }) => {
  await page.goto('/ui/people')
  await page.getByRole('button', { name: /Carla Ramos/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Carla Ramos' })
  await sheet.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByRole('dialog', { name: "Reset Carla Ramos's password?" })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  const field = page.getByLabel('Temporary password')
  const generated = await field.inputValue()
  expect(generated.length).toBeGreaterThanOrEqual(16)
  await expect(page.getByRole('listitem').filter({ hasText: 'At least 12 characters' })).toContainText('(met)')
  await axe(page)
  await field.fill('short')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByRole('alert')).toContainText('at least 12 characters')
  await page.getByRole('button', { name: 'Generate another' }).click()
  const pw = await field.inputValue()
  expect(pw).not.toBe(generated)
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByRole('dialog', { name: 'Password reset for Carla Ramos' })).toBeVisible()
  await expect(page.getByLabel('The new temporary password')).toHaveValue(pw)
  await expect(page.getByRole('status').filter({ hasText: 'Password reset for Carla Ramos' })).toBeVisible()
  await expect(page.getByText('ask them to change it after signing in')).toBeVisible() // no must-change flag on this server
  await expect(page.getByText('Make Carla choose a new password')).toHaveCount(0)
  await page.getByRole('button', { name: 'Done' }).click()
  // Never kept: not in the page, not in storage, and a new reset starts from scratch.
  expect(await page.content()).not.toContain(pw)
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain(pw)
  await sheet.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByRole('dialog', { name: "Reset Carla Ramos's password?" })).toBeVisible()
})

test('a delegated helpdesk (not admin) gets the reset button from rights()', async ({ page }) => {
  await page.goto('/ui/org?as=self&helpdesk=1')
  await page.getByRole('treeitem', { name: /Paolo Garcia/ }).click()
  await expect(page.getByRole('dialog', { name: 'Paolo Garcia' }).getByRole('button', { name: 'Reset password' })).toBeVisible()
})

test('no reset for self-service users, for yourself, or in the past', async ({ page }) => {
  await page.goto('/ui/org?as=self')
  await page.getByRole('treeitem', { name: /Paolo Garcia/ }).click()
  await expect(page.getByRole('dialog', { name: 'Paolo Garcia' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset password' })).toHaveCount(0)
  await page.goto('/ui/people') // signed in as Maria: no reset on her own profile
  await page.getByRole('button', { name: /Maria Santos/ }).click()
  await expect(page.getByRole('dialog', { name: 'Maria Santos' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset password' })).toHaveCount(0)
  await page.goto('/ui/org?asOf=12')
  await page.getByRole('treeitem', { name: /Carla Ramos/ }).click()
  await expect(page.getByRole('dialog', { name: 'Carla Ramos' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset password' })).toHaveCount(0)
})

test('the next-sign-in option appears only when the server advertises it', async ({ page }) => {
  await page.goto('/ui/people?mustchange=1')
  await page.getByRole('button', { name: /Carla Ramos/ }).click()
  await page.getByRole('dialog', { name: 'Carla Ramos' }).getByRole('button', { name: 'Reset password' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  const box = page.getByLabel('Make Carla choose a new password at the next sign-in')
  await expect(box).not.toBeChecked() // unchecked by default in 0.6.0
  await expect(box).toHaveAccessibleDescription(/SSSD sign-ins also ask for a new password; nslcd can't log the person in/)
  await box.check()
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByText('Carla will be asked to choose a new one at the next sign-in.')).toBeVisible()
})

test.describe('animations on', () => {
  test.use({ reducedMotion: 'no-preference' })
  test('lazy-loaded Motion: org → profile and the scrubber animate without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message)) // LazyMotion strict throws on any stray motion.* component
    await page.goto('/ui/org')
    await page.getByRole('treeitem', { name: /Paolo Garcia/ }).click() // shared-layout avatar (needs domMax)
    await expect(page.getByRole('dialog', { name: 'Paolo Garcia' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Previous change' }).click()
    await expect(page.getByText("You're viewing the past")).toBeVisible()
    expect(errors).toEqual([])
  })
})

test('a directory manager gets History but not Cluster; the configured admin gets both', async ({ page }) => {
  await page.goto('/ui/org') // Maria: manager by the access rules
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link')).toHaveText(['People', 'Groups', 'Org', 'History', 'Me'])
  await page.goto('/ui/cluster') // typed in: not available, without asking the server
  await expect(page.getByText("This page isn't available to you.")).toBeVisible()
  await page.goto('/ui/org?as=root')
  await expect(nav.getByRole('link')).toHaveText(['People', 'Groups', 'Org', 'History', 'Cluster', 'Me'])
})

test('an ordinary user gets the org chart as of now, without the scrubber or any 403', async ({ page }) => {
  const refused: string[] = []
  page.on('response', (r) => r.status() === 403 && refused.push(r.url()))
  const forbidden: string[] = []
  page.on('console', (m) => m.text().includes('403') && forbidden.push(m.text()))
  await page.goto('/ui/org?as=self&asOf=5') // a past point in the URL is ignored without the feed
  await expect(page.getByRole('treeitem', { name: /Paolo Garcia/ })).toBeVisible()
  await expect(page.getByLabel('Show the org as of')).toHaveCount(0)
  await expect(page.getByText("You're viewing the past")).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect([...refused, ...forbidden]).toEqual([])
})

test('must change at next login: only Change password until it is done, then everything comes back', async ({ page }) => {
  await page.goto('/ui/org?pending=1')
  await expect(page).toHaveURL(/\/ui\/me\/password/)
  await expect(page.getByRole('status').filter({ hasText: 'Choose a new password to continue.' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Me'])
  await page.getByLabel('Current password').fill('Old-password-1')
  await page.getByLabel('New password', { exact: true }).fill('Bright-river-42')
  await page.getByLabel('Type the new password again').fill('Bright-river-42')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page).toHaveURL(/\/ui\/org/)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['People', 'Groups', 'Org', 'History', 'Me'])
})

test('an ordinary user typing People, Groups or History gets "not available", with no 403', async ({ page }) => {
  const refused: string[] = []
  page.on('response', (r) => r.status() === 403 && refused.push(r.url()))
  for (const [path, title] of [['/ui/people?as=self', 'People'], ['/ui/groups?as=self', 'Groups'], ['/ui/history?as=self', 'History']]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByText("This page isn't available to you.")).toBeVisible()
    await expect(page.getByRole('link', { name: 'Go to the org chart' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('table')).toHaveCount(0) // no People data
  }
  expect(refused).toEqual([])
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations).toEqual([])
})

test("a directory manager's own Me page", async ({ page }) => {
  await page.goto('/ui/me')
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Santos' })).toBeVisible()
  await expect(page.getByText('Maria Santos joined as Chief executive officer')).toBeVisible()
  await expect(page.getByText('No teammates share your manager.')).toBeVisible()
})

test("an ordinary user's own history reads in plain sentences (no change feed needed)", async ({ page }) => {
  await page.goto('/ui/me?as=self')
  const hist = page.getByRole('region', { name: 'History' }).or(page.locator('section', { has: page.getByRole('heading', { name: 'History' }) }))
  await expect(hist.getByText('Carla Ramos: now reports to Paolo Garcia')).toBeVisible()
  await expect(hist.getByText('Carla Ramos joined as Frontend engineer')).toBeVisible()
  await expect(hist.getByText(/objectClass changed/)).toHaveCount(0)
})
