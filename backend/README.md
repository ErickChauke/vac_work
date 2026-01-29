# Backend

Node.js backend API with Express, TypeScript, and Prisma.

## Setup

From project root:
```bash
npm run db:start
npm run prisma:generate
npm run prisma:migrate
```

## Development

Run from project root:
```bash
npm run dev
```

Or run backend only:
```bash
cd backend
npm run dev
```

## Environment Variables

Copy `.env.example` to `.env`. Default values work with Docker setup.

## Database

PostgreSQL runs in Docker. See `docker-compose.yml` for configuration.

Default connection:
```
postgresql://sms_user:sms_password@localhost:5432/sms_db
```
