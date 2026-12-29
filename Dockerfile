FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:server

FROM node:24-alpine
ENV NODE_ENV=production DATABASE_PATH=/data/expenses.sqlite
WORKDIR /app
COPY --from=build /app/.output-server ./
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/api/time || exit 1
CMD ["node", "server/index.mjs"]
