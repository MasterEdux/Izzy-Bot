# =============================================================================
# Stage 1 — deps
#   Install all node_modules (production + dev) so the builder can compile.
# =============================================================================
FROM node:20-alpine AS deps

WORKDIR /app

# Copy package manifests first to take advantage of layer caching.
COPY package.json package-lock.json ./

# Clean install respecting the lockfile (--legacy-peer-deps handles any
# npm overrides declared in package.json).
RUN npm ci --legacy-peer-deps

# =============================================================================
# Stage 2 — builder
#   Build the Next.js application in standalone mode so we get a self-
#   contained server bundle without shipping node_modules to production.
# =============================================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Inherit installed modules from the deps stage.
COPY --from=deps /app/node_modules ./node_modules

# Copy the rest of the source tree.
COPY . .

# ── Build-time public env vars ────────────────────────────────────────────────
# NEXT_PUBLIC_* variables are inlined into the client bundle at build time.
# Pass them as build args so they are baked in without leaking into the final
# image's environment (only the ARG values are embedded, not persisted as ENV).
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_LOCALE=en

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_APP_LOCALE=$NEXT_PUBLIC_APP_LOCALE

# Enable Next.js standalone output so the production stage is lean.
# This is done via an env var respected by next.config.ts rather than
# editing the config file, keeping the file untouched.
ENV NEXT_OUTPUT=standalone

# Disable Next.js telemetry during CI/build.
ENV NEXT_TELEMETRY_DISABLED=1

# Build the application.
RUN npm run build

# =============================================================================
# Stage 3 — runner (production image)
#   Only the standalone server + static assets; no source, no dev tooling.
# =============================================================================
FROM node:20-alpine AS runner

WORKDIR /app

# Run as a non-root user (good practice, reduces attack surface).
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

# Copy the standalone server bundle produced by Next.js.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./

# Copy static assets referenced by the HTML pages.
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy the public folder (favicons, OG images, etc.).
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# ── Runtime env vars ─────────────────────────────────────────────────────────
# NEXT_PUBLIC_* are already baked into the bundle; only server-side secrets
# need to be supplied at runtime (via docker run -e / docker-compose env_file).
#
# Required at runtime:
#   NEXT_PUBLIC_SUPABASE_URL        (also needed server-side for SSR)
#   NEXT_PUBLIC_SUPABASE_ANON_KEY   (also needed server-side for SSR)
#   SUPABASE_SERVICE_ROLE_KEY
#   ENCRYPTION_KEY
#   META_APP_SECRET
#
# Optional:
#   AUTOMATION_CRON_SECRET
#   META_APP_ID
#   WHATSAPP_TEMPLATES_DRY_RUN
#   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT  (Web Push)
#   AI_REQUEST_TIMEOUT_MS
#   AI_CONTEXT_MESSAGE_LIMIT
#   ALLOWED_INVITE_HOSTS
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

USER nextjs

EXPOSE 3000

# The standalone output ships its own server.js; no extra CLI flags needed.
CMD ["node", "server.js"]
