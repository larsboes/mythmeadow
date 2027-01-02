FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8

LABEL org.opencontainers.image.source="https://github.com/larsboes/mythmeadow"

WORKDIR /app
# A restrictive checkout umask can leave inputs readable only by root after COPY.
# Give the runtime user read access without making it the owner.
COPY --chmod=644 package.json bun.lock ./
# Match the toolchain used to write the lockfile and to verify the game in CI.
# Clear the download cache in this layer so it stays out of the image.
RUN bun -e 'if (require("./package.json").packageManager !== "bun@" + Bun.version) throw Error("Update the Docker base to packageManager")' \
    && bun install --frozen-lockfile --production \
    && bun pm cache rm \
    && install -d -m 0700 -o bun -g bun /var/lib/mythmeadow

COPY --chmod=644 index.html tsconfig.json ./
# Use octal modes. With u=rwX,go=rX, the image built on GitHub's runner could not read /app/src as the runtime user.
COPY --chmod=755 src ./src
COPY --chmod=755 art ./art

ENV MYTHMEADOW_DB=/var/lib/mythmeadow/mythmeadow.sqlite
USER bun
EXPOSE 3010
CMD ["bun", "src/server/server.ts", "--host", "0.0.0.0", "--port", "3010"]
