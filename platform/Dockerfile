# Production image for the Content Workspace app (also used for migrations and scheduled jobs).
#   docker build -t content-workspace .
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
# The build imports server modules; the database client needs a URL here but never connects.
# Afterwards dev dependencies are removed, except the CLIs the container runs (migrations, jobs).
RUN npx prisma generate \
  && DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build \
  && npm prune --omit=dev --ignore-scripts \
  && npm install --no-save --ignore-scripts prisma tsx dotenv

FROM node:24-bookworm-slim AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app ./
RUN mkdir -p /data/storage && chown node:node /data/storage
USER node
EXPOSE 3000
# Apply pending database migrations, then start the server.
CMD ["sh", "-c", "npx prisma migrate deploy && npx next start -p ${PORT}"]
