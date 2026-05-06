FROM oven/bun:1

WORKDIR /app

COPY package.json .
COPY bun.lock .

RUN bun install --production

COPY . .

RUN mkdir -p /app/uploads && chown -R bun:bun /app/uploads

EXPOSE 4000

USER bun

CMD ["bun", "run", "src/index.ts"]
