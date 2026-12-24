# TalkTime ERP

Web ERP for TalkTime mobile stores: sales and billing, stock, old phones, discounts, CRM and reports.

| Folder                   | What it is                                         |
| ------------------------ | -------------------------------------------------- |
| `frontend/`              | Web app: React, TypeScript, Vite, Tailwind CSS     |
| `backend/`               | API: Express, Prisma, PostgreSQL                   |
| `project-documentation/` | Architecture, flows, modules, roles and UI designs |

The web app in `frontend/` is the main client. The documentation was written for the earlier
Expo mobile app, which has been removed from this repository (it is still in the git history).
Use the documents for behaviour and business rules, not for client file paths.

## Requirements

- Node 22.12 or newer
- For the backend: Bun 1.3+ and a PostgreSQL database

## Frontend

```sh
npm run setup                     # installs root (git hooks) and frontend dependencies
cp frontend/.env.example frontend/.env
npm run dev                       # http://localhost:5173
```

Other commands, run from the repository root: `npm run build`, `npm run lint`,
`npm run typecheck`, `npm run format`. More in [frontend/README.md](frontend/README.md).

## Backend

```sh
cd backend
bun install
cp .env.example .env              # then fill in the values
bun run prisma:generate
bun run prisma:migrate
bun run dev                       # http://localhost:8000
```

## Git hooks

Husky installs these during `npm run setup`:

| Hook         | Does                                                              |
| ------------ | ----------------------------------------------------------------- |
| `pre-commit` | Lints (oxlint) and formats (Prettier) staged files in `frontend/` |
| `commit-msg` | Checks the message with commitlint                                |
| `pre-push`   | Type checks the frontend                                          |

Backend files are not linted by these hooks yet: the existing code has lint errors to fix first.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org): `type(scope): subject`.

```
feat(billing): add payment step
fix(stock): show correct variant count
docs: update setup steps
chore: bump dependencies
```

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
