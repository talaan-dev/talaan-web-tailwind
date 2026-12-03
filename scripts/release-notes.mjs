#!/usr/bin/env node
// Writes the GitHub release notes for a tag: the image pinned by digest, how to verify it, the
// chart values (Talaan's chart requires both), then that version's CHANGELOG section.
// Wording agreed with Carmen. Used by .github/workflows/release.yml; CI renders it with a dummy
// digest on every PR so the notes are reviewed before a tag.
//   node scripts/release-notes.mjs v0.1.0 sha256:<64 hex>
import { readFileSync } from 'node:fs'

const [tag, digest] = process.argv.slice(2)
if (!/^v\d+\.\d+\.\d+$/.test(tag ?? '')) throw new Error(`tag must look like v1.2.3, got ${tag}`)
if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? '')) throw new Error(`digest must be sha256:<64 hex>, got ${digest}`)
const version = tag.slice(1)
const image = 'ghcr.io/talaan-dev/talaan-web-tailwind'

const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
const start = changelog.search(new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\]`, 'm'))
if (start < 0) throw new Error(`CHANGELOG.md has no "## [${version}]" section`)
const rest = changelog.slice(start)
const next = rest.slice(1).search(/^## \[/m)
// Up to the next version, and never into the link definitions at the end ("[0.1.0]: https://…").
let section = next < 0 ? rest : rest.slice(0, next + 1)
const links = section.search(/^\[[^\]]+\]: /m)
if (links >= 0) section = section.slice(0, links)
section = section.trim()

process.stdout.write(`## Container image

\`${image}:${version}@${digest}\` (linux/amd64, linux/arm64)

Check it was built by this repository's release workflow:

\`\`\`sh
gh attestation verify --repo talaan-dev/talaan-web-tailwind \\
  --signer-workflow talaan-dev/talaan-web-tailwind/.github/workflows/release.yml \\
  oci://${image}@${digest}
\`\`\`

Then, in Talaan's chart (\`web.ui: tailwind\`, Talaan 0.6.0 or later):

\`\`\`yaml
web:
  uiImage:
    tag: "${version}"
    digest: "${digest}"
\`\`\`

The chart requires the digest: the UI runs in your administrators' browsers, so pin the exact image you checked. See [Choosing a web UI](https://talaan-dev.github.io/docs/guides/choosing-a-web-ui.html).

Docs: published with Talaan 0.6.0.

${section}
`)
