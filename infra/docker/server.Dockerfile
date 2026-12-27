FROM node:22-alpine AS build
RUN apk add --no-cache openssl && corepack enable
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

FROM node:22-alpine
RUN apk add --no-cache openssl tini
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /out ./
COPY --from=build --chown=node:node /app/apps/server/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/main.js"]
