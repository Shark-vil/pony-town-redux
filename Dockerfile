# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
WORKDIR /app
# Use Node's CA bundle for the first HTTPS request on the slim base image.
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && node -p "require('node:tls').rootCertificates.join('\n')" > /tmp/debian-ca.pem \
    && apt-get -o Acquire::https::CaInfo=/tmp/debian-ca.pem -o Acquire::Retries=4 update \
    && apt-get -o Acquire::https::CaInfo=/tmp/debian-ca.pem -o Acquire::Retries=4 install -y --no-install-recommends \
    ca-certificates libcairo2 libpango-1.0-0 libpangocairo-1.0-0 libjpeg62-turbo libgif7 librsvg2-2 \
    && rm -rf /var/lib/apt/lists/* /tmp/debian-ca.pem

FROM base AS build
RUN apt-get -o Acquire::Retries=4 update && apt-get -o Acquire::Retries=4 install -y --no-install-recommends \
    build-essential python3 pkg-config libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json .npmrc ./
COPY tools/patch-ag-sockets.cjs ./tools/
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund
COPY . .
RUN cp config-template.json config.json && mkdir -p tools/output/images \
    && npx --no-install gulp sprites --fast && npm run build -- --fast

FROM base
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json /app/pony-town.js /app/cli.js ./
COPY LICENSE ./
COPY licenses/ ./licenses/
COPY --from=build /app/build ./build
COPY --from=build /app/src/scripts ./src/scripts
COPY --from=build /app/src/maps ./src/maps
COPY --from=build /app/src/ts/generated/terrain.bin ./src/ts/generated/terrain.bin
COPY --from=build /app/views ./views
COPY --from=build /app/public ./public
COPY --from=build /app/favicons ./favicons
RUN install -d -o node -g node build-copy logs settings store
USER node
EXPOSE 8090
CMD ["node", "pony-town.js", "--login", "--admin", "--game"]
