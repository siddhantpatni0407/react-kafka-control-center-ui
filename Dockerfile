# syntax=docker/dockerfile:1

# ---- build stage: install dependencies and create the static bundle ----------
FROM node:22-alpine AS build
WORKDIR /app

# Dependency layer is cached until package files change.
COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

# ---- runtime stage: nginx serves the static files ----------------------------
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Scripts in /docker-entrypoint.d run before nginx starts. This one writes config.js from
# environment variables, so URLs can change without rebuilding the image.
COPY docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-runtime-config.sh && chmod +x /docker-entrypoint.d/40-runtime-config.sh

# Defaults point at the services published on the Docker host.
ENV PRODUCER_URL=http://localhost:8081 \
    CONSUMER_URL=http://localhost:8082 \
    ADMIN_USERNAME=kafka-admin

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/healthz || exit 1
