FROM node:22-alpine AS build
WORKDIR /app
COPY shared ./shared
COPY backend/package*.json ./backend/
WORKDIR /app/backend
RUN npm install
COPY backend/tsconfig.json ./tsconfig.json
COPY backend/src ./src
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache curl
WORKDIR /app/backend
COPY --from=build /app/backend/package*.json ./
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/shared ../shared
RUN mkdir -p /data/uploads
EXPOSE 10000
CMD ["node", "dist/backend/src/server.js"]
