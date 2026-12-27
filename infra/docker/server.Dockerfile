FROM node:22-bookworm AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages ./packages
RUN pnpm install --frozen-lockfile --filter @tl/server...
COPY apps/server ./apps/server
RUN pnpm --filter @tl/server build
# production node_modules only; the workspace packages are already bundled into dist
RUN pnpm --filter @tl/server deploy --prod --legacy /out && cd /out && npx prisma generate
# Prisma needs OpenSSL, which the slim image lacks
RUN mkdir /ssl && cp --parents /usr/bin/openssl /usr/lib/*-linux-gnu/libssl.so.3 /usr/lib/*-linux-gnu/libcrypto.so.3 /ssl

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 CHECKPOINT_DISABLE=1 JWT_SECRET_FILE=/data/jwt-secret
COPY --from=build /ssl/ /
RUN ldconfig && mkdir /data && chown node:node /data
VOLUME /data
COPY --from=build --chown=node:node /out ./
COPY --from=build --chown=node:node /app/apps/server/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
