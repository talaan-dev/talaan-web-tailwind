# Verify after deploying

A short check for whoever deploys talaan-web-tailwind with Talaan's chart (`web.ui: tailwind`,
Talaan 0.6.0 or later). Set `URL` to your Talaan's address, for example
`URL=https://directory.example.org`.

## 1. Before rollout: the image is the one this repository built

Take the tag and digest from the release notes, and check the build provenance:

```sh
gh attestation verify --repo talaan-dev/talaan-web-tailwind \
  --signer-workflow talaan-dev/talaan-web-tailwind/.github/workflows/release.yml \
  oci://ghcr.io/talaan-dev/talaan-web-tailwind@sha256:<digest>
```

Use the same digest in the chart (`web.uiImage.tag` and `web.uiImage.digest`).

## 2. The pod started and serves the UI

- The `web-ui` initContainer finished (it copies the files and exits); Talaan's container is ready.
  Talaan refuses to start if the UI volume holds anything but regular files and directories, so a
  ready pod means the copy was clean.
- The page loads. Ask for HTML: the app-page fallback answers only `Accept: text/html`, so a plain
  `curl` (`Accept: */*`) gets a 404 by design.

```sh
curl -s -D - -o /dev/null -H 'Accept: text/html' "$URL/ui/org"
```

Expect `200`, `cache-control: no-store`, and a `content-security-policy` whose `style-src` has a
`'nonce-…'`. The same nonce is in the page:

```sh
curl -s -H 'Accept: text/html' "$URL/ui/org" | grep -o 'csp-nonce" content="[^"]*"'
```

It must not be the literal `__CSP_NONCE__`, and it must change on every request.

## 3. The API answers as agreed

```sh
curl -s -D - "$URL/ui/api/me"
```

Expect `401`, `content-type: application/problem+json`, `cache-control: no-store`, **no**
`access-control-allow-origin`, and `"type":"urn:talaan:problem:no-session"`.

## 4. In a browser (with the developer console open)

No `Content-Security-Policy` errors in the console on any page below.

| Sign in as | Expect |
|---|---|
| an ordinary user | The menu shows **Org** and **Me** only. Org loads as of now, without the time scrubber. **Me** shows your details and your history in plain sentences. Typing `/ui/people` shows "This page isn't available to you." |
| a directory manager (full read and write by the access rules) | **People**, **Groups**, **Org** (with the time scrubber), **History**, **Me**. Typing `/ui/cluster` shows "This page isn't available to you." |
| the configured admin | Everything above, plus **Cluster** (or "This server runs on its own." on a single server). |

Then:

- **Change password** as an ordinary user: a wrong current password says so; a correct change
  shows "Password changed", and the next sign-in needs the new password.
- **Reset password** as a manager on someone else's profile: the temporary password is shown once;
  the person can sign in with it, and the old password no longer works.
- **Sign out** returns to the sign-in page.

If anything differs, roll back to the previous `web.uiImage` digest (or `web.ui: classic`) and
report what you saw.
