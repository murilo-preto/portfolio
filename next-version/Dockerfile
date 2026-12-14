
# ---------- Base ----------
FROM node:20-alpine AS base
WORKDIR /app

# ---------- Dependencies ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Build ----------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- Test ----------
# Inherits the builder's node_modules, which npm ci installs with devDependencies
# included, so vitest is already here. Used by the `nextjs-test` service in
# docker-compose.test.yml; not part of the image that ships.
FROM builder AS test
CMD ["npm", "test"]

# ---------- Tarot export (android-tarot/build_apk.sh) ----------
# The tarot section alone, as static files for the Android app. Everything
# that cannot be exported goes first: the API routes, the Namu app, the
# portfolio pages and proxy.ts need a server, and the route tests import the
# API routes, so they would fail the typecheck. Only build_apk.sh builds these
# two stages; the image compose builds is still the last stage, `runner`.
FROM base AS tarot-export
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN rm -rf app/api app/namu "app/(main)" proxy.ts __tests__ e2e \
 && TAROT_EXPORT=1 npm run build

FROM scratch AS tarot-site
COPY --from=tarot-export /app/out/ /

# ---------- Runner ----------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV HOSTNAME=0.0.0.0

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 5000

CMD ["node", "server.js"]
