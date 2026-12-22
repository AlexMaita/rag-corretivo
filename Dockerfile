FROM node:24-alpine AS tela
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY pacotes/contratos/package.json pacotes/contratos/
RUN npm ci --workspace @rag/web --workspace @rag/contratos
COPY pacotes/contratos pacotes/contratos
COPY apps/web apps/web
RUN npm run build --workspace @rag/web

FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY pacotes pacotes
COPY apps/api apps/api
RUN npm ci --omit=dev --workspace @rag/api
COPY gravacoes gravacoes
COPY --from=tela /app/apps/web/dist apps/web/dist
USER node
EXPOSE 4221
HEALTHCHECK --start-period=60s CMD node -e "fetch('http://127.0.0.1:4221/api/saude').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "apps/api/src/ligar.ts"]
