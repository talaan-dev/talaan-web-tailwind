# talaan-web-tailwind

An optional, modern web UI for [Talaan](https://github.com/talaan-dev/talaan): people, groups,
a who-reports-to-whom org view, and a time scrubber that shows the directory as of any date.

Talaan's default UI stays [talaan-web](https://github.com/talaan-dev/talaan-web) (server-rendered,
no scripts). This one is a single-page app for people who want a richer experience. It ships as
static files that Talaan serves at `/ui`, on the same origin as the API, so the login cookie works
with no CORS and no tokens in the browser.

> Status: prototype on mock data. It does not talk to a Talaan server yet; nothing is released.
> The design plan is in [docs/DESIGN.md](docs/DESIGN.md), and what the server must provide is in
> [docs/API-NEEDS.md](docs/API-NEEDS.md).

## Stack

Vite, React, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Motion, TanStack Query and Router, zod.

## Develop

```sh
npm ci
npm run dev     # http://localhost:5173/ui/
npm test        # unit tests
npm run build   # static files in dist/
npx playwright install chromium
npm run e2e     # end-to-end + accessibility, against dist/ with the production headers
```

The prototype signs you in as an admin. Add `?as=self` to the first URL to see what an ordinary
user sees. On the Change password screen, the mock's current password is `Old-password-1`.

## Security

- Same origin only. The session is Talaan's HttpOnly, Secure, SameSite=Strict cookie; every write
  sends a CSRF token. Only UI preferences go in localStorage.
- Strict CSP: no inline scripts or styles, no eval, fonts and assets self-hosted.
- The UI reads permissions from the server and hides what you can't do; the server still decides.

## License

Apache-2.0
