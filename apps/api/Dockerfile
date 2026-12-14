FROM node:20-alpine AS base
WORKDIR /app

COPY package.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm install --workspace=apps/api

COPY apps/api ./apps/api

WORKDIR /app/apps/api
EXPOSE 4000

CMD ["npx", "tsx", "src/index.ts"]
