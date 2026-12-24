# Two images: `web` (nginx serving the game under /badminton/) and `match` (the match server).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS source
COPY . .

FROM source AS web-build
# Public Reverb settings, compiled into the client. Use the same values as Jbam's web build.
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT
ARG VITE_REVERB_SCHEME
ENV VITE_REVERB_APP_KEY=$VITE_REVERB_APP_KEY \
    VITE_REVERB_HOST=$VITE_REVERB_HOST \
    VITE_REVERB_PORT=$VITE_REVERB_PORT \
    VITE_REVERB_SCHEME=$VITE_REVERB_SCHEME
RUN npm run build

FROM source AS match-build
RUN npm run build:server

FROM nginx:1.27-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/dist /usr/share/nginx/html/badminton
EXPOSE 80

FROM node:22-alpine AS match
WORKDIR /app
ENV NODE_ENV=production
# Self-contained: the bundle, its package.json and the athlete.glb it reads at run time. No node_modules.
COPY --from=match-build /app/dist-server ./
# Match history. A new named volume mounted here takes over this owner.
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 5195
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||5195)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "main.js"]
