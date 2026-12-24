# TalkTime web

React + TypeScript + Vite + Tailwind CSS v4 + React Router.

## Start

Needs Node 22.12+. Run `npm run setup` once in the repository root to install dependencies and git hooks.

```sh
cd frontend
cp .env.example .env
npm run dev
```

The app runs at http://localhost:5173. Requests to `/api` are forwarded to the backend on port 8000.

## Scripts

| Command             | Does                            |
| ------------------- | ------------------------------- |
| `npm run dev`       | Dev server                      |
| `npm run build`     | Type check and production build |
| `npm run lint`      | Lint (oxlint)                   |
| `npm run typecheck` | Type check only                 |
| `npm run format`    | Format with Prettier            |

## Layout

```
src/
  components/  shared UI pieces
  layouts/     page shells (header, navigation)
  pages/       one file per screen
  lib/         API client and helpers
  router.tsx   routes
  index.css    Tailwind import and design tokens
```

Import with the `@/` alias, for example `import { api } from '@/lib/api'`.

## Design

Screens to build are in `project-documentation/ERP-web-UI/TalkTime-web-UI`
(open `web-pages/index.html` in a browser). Behaviour is described in
`project-documentation/03-modules-and-features.md`.
