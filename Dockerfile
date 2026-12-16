# syntax=docker/dockerfile:1.7
# Ein Image für Web, Bot, Worker und Migrationen – der Befehl wird in docker-compose festgelegt.

FROM node:24-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Platzhalter nur für "prisma generate" während des Builds – wird zur Laufzeit überschrieben
ENV DATABASE_URL=mysql://build:build@localhost:3306/build
RUN npm ci --no-audit --no-fund

FROM deps AS build
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
# mariadb-client: mariadb-dump für npm run backup · ffmpeg: Wartemusik im Support-Warteraum · fontconfig + ttf-dejavu: Schrift auf der Willkommenskarte
RUN apk add --no-cache libc6-compat tini mariadb-client ffmpeg fontconfig ttf-dejavu \
 && addgroup -S nexora && adduser -S nexora -G nexora
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 FFMPEG_PATH=/usr/bin/ffmpeg PORT=3000 HOSTNAME=0.0.0.0 UPLOAD_DIR=/data/uploads BACKUP_DIR=/data/backups
COPY --from=build --chown=nexora:nexora /app ./
RUN mkdir -p /data/uploads /data/backups /data/app-downloads && chown -R nexora:nexora /data
# yt-dlp für YouTube-Links im Musik-Bot (offizielles Release; aktualisiert sich zur Laufzeit selbst mit -U, daher dem App-Nutzer gehörig)
RUN apk add --no-cache python3 \
 && mkdir -p /opt/yt-dlp \
 && wget -qO /opt/yt-dlp/yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
 && chmod 755 /opt/yt-dlp/yt-dlp && chown -R nexora:nexora /opt/yt-dlp
ENV YTDLP_PATH=/opt/yt-dlp/yt-dlp
USER nexora
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["npm", "run", "start"]
