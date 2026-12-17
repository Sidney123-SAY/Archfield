# Image de production d'Archfield : le serveur (API historique + API V1) et l'application construite (/v1).
# Construite par docker compose (compose.yaml) ; rien à faire à la main.

# 1. Construction de l'application (Ionic React → fichiers statiques dans dist/)
FROM node:22-alpine AS application
WORKDIR /build
COPY apps/app/package.json apps/app/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/app ./
RUN npm run build

# 2. Le serveur, sans les outils de développement
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY services ./services
COPY apps/web ./apps/web
COPY --from=application /build/dist ./apps/app/dist
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "--no-warnings", "services/api/server.js"]
