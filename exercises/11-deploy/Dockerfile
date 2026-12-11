FROM node:24-slim AS build


RUN npm install -g pnpm@12.15.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ./api/package.json ./api/package.json
RUN pnpm install --frozen-lockfile 
COPY . .
RUN pnpm --filter tickets-api exec prisma generate && pnpm --filter tickets-api build
RUN pnpm --filter tickets-api deploy --prod --legacy /prod/api

FROM node:24-slim 

WORKDIR /app
COPY --from=build  /prod/api/package.json .
COPY --from=build  /prod/api/node_modules ./node_modules
COPY --from=build  /app/api/dist ./dist

EXPOSE 3000
USER node
CMD ["node", "dist/main.js"]
