# Contracts and the trial runner
FROM rust:1.95-bookworm AS contracts
RUN rustup target add wasm32v1-none && apt-get update && apt-get install -y --no-install-recommends libdbus-1-3 libudev1
ADD --checksum=sha256:3b63e324c205273d06bced9a629b8b797b39bd160c75badfc261cebf0fcba67b https://github.com/stellar/stellar-cli/releases/download/v30.1.0/stellar-cli-30.1.0-x86_64-unknown-linux-gnu.tar.gz /tmp/stellar.tgz
RUN tar -xzf /tmp/stellar.tgz -C /usr/local/bin stellar
WORKDIR /app/contracts
COPY contracts/ .
RUN stellar contract build --package trial-token && cargo build --locked --profile harness -p trial

# The site
FROM node:24-bookworm-slim AS site
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 TRIAL_BIN=/app/bin/trial SAMPLE_WASM=/app/bin/trial_token.wasm
COPY --from=site /app/node_modules node_modules
COPY --from=site /app/dist dist
COPY --from=site /app/server server
COPY --from=site /app/src/trial src/trial
COPY --from=site /app/package.json .
COPY --from=contracts /app/contracts/target/harness/trial bin/trial
COPY --from=contracts /app/contracts/target/wasm32v1-none/release/trial_token.wasm bin/trial_token.wasm
USER node
CMD ["node", "server/index.ts"]
