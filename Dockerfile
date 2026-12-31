# ── Build stage ───────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Build-time env stubs (real values injected at runtime).
ARG MONGODB_URI=mongodb://mongo:27017/cvinsight
ARG NEXTAUTH_URL=http://localhost:3000
ARG NEXTAUTH_SECRET=change-me-in-production
ARG GOOGLE_CLIENT_ID=placeholder
ARG GOOGLE_CLIENT_SECRET=placeholder
ARG GEMINI_API_KEY=placeholder
ARG USERNAME=admin
ARG PASSWORD=admin

ENV MONGODB_URI=$MONGODB_URI \
    NEXTAUTH_URL=$NEXTAUTH_URL \
    NEXTAUTH_SECRET=$NEXTAUTH_SECRET \
    GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID \
    GOOGLE_CLIENT_SECRET=$GOOGLE_CLIENT_SECRET \
    GEMINI_API_KEY=$GEMINI_API_KEY \
    USERNAME=$USERNAME \
    PASSWORD=$PASSWORD

RUN npm run build

# ── Runtime stage ────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Copy only the production artifacts.
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000

CMD ["node", "server.js"]
