FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY content/dialogue ./content/dialogue
COPY content/voice ./content/voice
COPY content/music ./content/music
COPY content/sounds ./content/sounds
COPY content/voices.json content/glossary.json content/novel-kanji.json ./content/
COPY src ./src
COPY server ./server
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY --from=build /app/dist ./dist
USER 1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --start-interval=1s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz
CMD ["node", "server/index.ts"]
