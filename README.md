# talaan-web-tailwind

An optional, modern web UI for [Talaan](https://github.com/talaan-dev/talaan): people, groups,
a who-reports-to-whom org view, and a time scrubber that shows the directory as of any date.

Talaan's default UI stays [talaan-web](https://github.com/talaan-dev/talaan-web) (server-rendered,
no scripts). This one is a single-page app for people who want a richer experience. It ships as
static files that Talaan serves at `/ui` (`[web] ui = "tailwind"`, or the chart's `web.ui:
tailwind`), on the same origin as the API, so the login cookie works with no CORS and no tokens in
the browser.

## Documentation

- [Choosing a web UI](https://talaan-dev.github.io/docs/guides/choosing-a-web-ui.html): classic or
  modern, how to switch (chart or `talaan.toml`), and installing without the chart.
- [Using the modern web UI](https://talaan-dev.github.io/docs/guides/web-ui-modern.html): signing
  in, the org view and time scrubber, people and groups, passwords, and what each role sees.

## Compatibility

Requires Talaan 0.6.0 or later. Optional features (e.g. must change at next login) appear only when
the server advertises them in `/me`. Each release lists its image tag and digest; Talaan's chart
requires both. After deploying, run the [verify-after-deploy checklist](docs/VERIFY-DEPLOY.md). The
design plan is in [docs/DESIGN.md](docs/DESIGN.md), and the server contract in
[docs/API-NEEDS.md](docs/API-NEEDS.md).

## Stack

Vite, React, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Motion, TanStack Query and Router, zod.

## Develop

```sh
npm ci
npm run dev     # http://localhost:5173/ui/
npm test        # unit tests
npm run build   # production static files in dist/ (talks to Talaan's /ui/api)
npx playwright install chromium
# end-to-end + accessibility, on the mock, with the production headers
npm run build:mock && npm run e2e
```

`npm run dev` and `build:mock` use mock data. On the mock you start signed in as an admin;
add `?as=self` to the first URL to see what an ordinary user sees. On the Change password
screen, the mock's current password is `Old-password-1`.

To test the production build against a running Talaan with the demo data (see
[e2e/seed](e2e/seed/README.md)):

```sh
npm run build && TALAAN_URL=http://127.0.0.1:8080 TALAAN_ADMIN_PASSWORD=… npm run e2e:real
```

To develop against a running Talaan instead:

```sh
TALAAN_URL=http://127.0.0.1:8080 VITE_API=http npm run dev
```

Vite then forwards `/ui/api` to `TALAAN_URL` (default `http://127.0.0.1:8080`) and presents
that server's own `Origin`, so Talaan's same-origin check accepts the writes. This is for
development only; in production Talaan serves the built files itself.

## Container image

`ghcr.io/talaan-dev/talaan-web-tailwind:<version>` is the built files (in `/ui`) on a
digest-pinned busybox base (the static musl build: one binary with `sh` and the usual applets;
no Node.js, npm or server), for linux/amd64 and linux/arm64. Its entrypoint is
`cp -RL /ui/. /assets/`, run as user 65532, so it copies the UI into whatever is mounted at
`/assets`; Talaan's Helm chart uses it as an initContainer. Images are
published only from a `v*` tag, with an SBOM and a build provenance attestation:

```sh
gh attestation verify --repo talaan-dev/talaan-web-tailwind \
  --signer-workflow talaan-dev/talaan-web-tailwind/.github/workflows/release.yml \
  oci://ghcr.io/talaan-dev/talaan-web-tailwind@sha256:<digest>
```

## Security (design rules; checked by the e2e test server)

- Same origin only. The session is Talaan's cookie: HttpOnly, SameSite=Strict, and Secure over
  HTTPS; every write sends a CSRF token. Only UI preferences go in localStorage.
- Strict CSP: no inline scripts or styles, no eval, fonts and assets self-hosted.
- The UI reads permissions from the server and hides what you can't do; the server still decides.

## License

Apache-2.0
