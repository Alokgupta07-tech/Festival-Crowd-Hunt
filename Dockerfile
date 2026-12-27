# Festival Crowd Hunt — one image, one process, both pages and the match server.
#
#   docker build -t festival-crowd-hunt .
#   docker run -p 8080:8080 -e MP_SECRET=change-me festival-crowd-hunt
#   → http://localhost:8080/        The Last Guest
#   → http://localhost:8080/index.html Classic
#   → http://localhost:8080/mp.html online play
#
# The image serves dist/ + dist-server/standalone.mjs, which answers the static files, /mp-socket,
# /api/mp/*, /api/leaderboard and /healthz on the same origin.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:online

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    MP_DATA_FILE=data/multiplayer.json
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
RUN mkdir -p data && chown -R node:node /app
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist-server/standalone.mjs"]
