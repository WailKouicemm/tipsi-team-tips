FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/mock-payment-provider/package.json apps/mock-payment-provider/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY apps/mock-payment-provider apps/mock-payment-provider
RUN npm run build -w apps/mock-payment-provider && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/mock-payment-provider/dist apps/mock-payment-provider/dist
USER node
EXPOSE 4001
CMD ["node", "apps/mock-payment-provider/dist/server.js"]
