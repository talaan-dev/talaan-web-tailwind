# Static files only. Talaan's chart runs this as an initContainer that copies the UI into an
# emptyDir (mounted at /assets here), which Talaan then serves at /ui. Nothing in it runs a server.

# Build once on the runner's own platform: the output is plain files, the same for every arch.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
# No mock code, and only regular files and directories: Talaan refuses to start on anything else
# in assets_dir (talaan-web#13, LOW-2).
RUN npm run build && ! grep -rlE 'Old-password-1|mock-csrf' dist/ && test -z "$(find dist ! -type f ! -type d)"

# busybox's static musl build (one binary: sh and the usual applets), multi-arch by digest.
# Only its cp is used; CI also runs its sh to check the image. No Node.js, npm or server.
FROM busybox:1.38-musl@sha256:80e38f9a1b39188b8bdb28879178edb322a4402b081a9aedda1924609decd6f6
COPY --from=build /src/dist /ui
USER 65532:65532
# -L: copy what links point to, never the links. Talaan serves this volume, and a symlink here
# could point at its own files (security review LOW-2). A broken link fails the copy.
ENTRYPOINT ["/bin/cp", "-RL", "/ui/.", "/assets/"]
