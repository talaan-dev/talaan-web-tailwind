# Static files only. Talaan's chart runs this as an initContainer that copies the UI into an
# emptyDir (mounted at /assets here), which Talaan then serves at /ui. Nothing in it runs a server.

# Build once on the runner's own platform: the output is plain files, the same for every arch.
FROM --platform=$BUILDPLATFORM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && ! grep -rlE 'Old-password-1|mock-csrf' dist/

# busybox's static musl build (one binary: sh and the usual applets), multi-arch by digest.
# Only its cp is used; CI also runs its sh to check the image. No Node.js, npm or server.
FROM busybox:1.38-musl@sha256:80e38f9a1b39188b8bdb28879178edb322a4402b081a9aedda1924609decd6f6
COPY --from=build /src/dist /ui
USER 65532:65532
ENTRYPOINT ["/bin/cp", "-R", "/ui/.", "/assets/"]
