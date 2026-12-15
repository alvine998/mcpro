FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM dependencies AS tools
COPY .sequelizerc ./
COPY src ./src
USER node

FROM dependencies AS runtime-dependencies
RUN npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY src ./src
EXPOSE 4000 4080
USER node
CMD ["node", "src/server.js"]
