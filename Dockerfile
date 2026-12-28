FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY server ./server
COPY src ./src
COPY package.json ./
COPY --from=build /app/dist ./dist
RUN mkdir /data && chown node /data
USER node
ENV HOST=0.0.0.0 PORT=4190 RUTINA_DB=/data/rutina.db
VOLUME /data
EXPOSE 4190
HEALTHCHECK CMD wget -qO- http://127.0.0.1:4190/rutina/api/salud || exit 1
CMD ["node", "server/index.mjs"]
