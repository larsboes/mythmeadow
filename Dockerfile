FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18

LABEL org.opencontainers.image.source="https://github.com/larsboes/fablefurrow"

WORKDIR /app
COPY package.json bun.lock ./
COPY patches ./patches
# Match the toolchain used to write the lockfile and to verify the game in CI.
# Clear the download cache in this layer so it stays out of the image.
RUN bun -e 'if (require("./package.json").packageManager !== "bun@" + Bun.version) throw Error("Update the Docker base to packageManager")' \
    && bun install --frozen-lockfile --production \
    && bun pm cache rm \
    && install -d -m 0700 -o bun -g bun /var/lib/fablefurrow

COPY index.html tsconfig.json ./
COPY src ./src
COPY art ./art

ENV FABLEFURROW_DB=/var/lib/fablefurrow/fablefurrow.sqlite
USER bun
EXPOSE 3010
CMD ["bun", "src/server/server.ts", "--host", "0.0.0.0", "--port", "3010"]
