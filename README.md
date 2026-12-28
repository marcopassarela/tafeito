# Tafeito

## API (apps/api)
    cd apps/api
    npm ci
    cp .env.example .env            # preencha GOOGLE_CLIENT_ID
    npx prisma migrate dev --name init
    npm run typecheck && npm test && npm run build
    npm run dev

Turso: `turso db shell <banco> < prisma/migrations/<pasta>/migration.sql`
