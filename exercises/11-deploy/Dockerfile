# Task 03. The image of the API. Build it from the repo root:
#   docker build -f exercises/11-deploy/Dockerfile -t tickets-api .
# It works. It is also huge, it runs as root, it carries your .env, and it cannot shut down
# gracefully.
FROM node:24

RUN npm install -g pnpm@12.15.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter tickets-api exec prisma generate && pnpm --filter tickets-api build

EXPOSE 3000
CMD pnpm --filter tickets-api start
