import { expect, test } from '@playwright/test'

// Accessibility-tree snapshots: roles, names, levels and states of each main page, so a change
// that silently drops a label or landmark fails here. A structural check only, not a screen-reader
// pass. After an intended change: npx playwright test e2e/aria.spec.ts --update-snapshots, then
// review the .aria.yml diff like code.

const pages = [
  { name: 'org', path: '/ui/org', ready: 'Who reports to whom' },
  { name: 'people', path: '/ui/people', ready: 'Carla Ramos' },
  { name: 'me', path: '/ui/me', ready: 'My team' },
  { name: 'password', path: '/ui/me/password', ready: 'Password rules' },
  { name: 'history', path: '/ui/history', ready: 'Every change to the directory' },
  { name: 'groups', path: '/ui/groups', ready: 'Pick a group to see its members' },
  { name: 'cluster', path: '/ui/cluster?as=root', ready: '(answered this page)' },
  { name: 'login', path: '/ui/login', ready: 'Username' },
]

for (const p of pages) {
  test(`accessibility tree: ${p.name}`, async ({ page }) => {
    await page.goto(p.path)
    await expect(page.getByText(p.ready).first()).toBeVisible()
    await expect(page.locator('body')).toMatchAriaSnapshot({ name: `${p.name}.aria.yml` })
  })
}
