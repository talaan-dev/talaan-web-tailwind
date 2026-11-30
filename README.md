# talaan-web-tailwind

An optional, modern web UI for [Talaan](https://github.com/talaan-dev/talaan): people, groups,
a who-reports-to-whom org view, and a time scrubber that shows the directory as of any date.

Talaan's default UI stays [talaan-web](https://github.com/talaan-dev/talaan-web) (server-rendered,
no scripts). This one is a single-page app for people who want a richer experience. It ships as
static files that Talaan serves at `/ui`, on the same origin as the API, so the login cookie works
with no CORS and no tokens in the browser.

> Status: early. Design and API needs are under review; nothing is released yet.

## Stack

Vite, React, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Motion, TanStack Query and Router, zod.

## Develop

```sh
npm ci
npm run dev     # http://localhost:5173/ui/
npm run build   # static files in dist/
```

## Security

- Same origin only. The session is Talaan's HttpOnly, Secure, SameSite=Strict cookie; every write
  sends a CSRF token. Only UI preferences go in localStorage.
- Strict CSP: no inline scripts or styles, no eval, fonts and assets self-hosted.
- The UI reads permissions from the server and hides what you can't do; the server still decides.

## License

Apache-2.0
