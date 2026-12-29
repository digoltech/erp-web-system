# AI Assistant Rules (`rulesme.md`)

This file defines strict boundaries and operating rules for any AI assistant working on the **ERP Web System (`erp-web-system-main`)** repository. You **must** follow these rules at all times without exception.

## 1. Strictly Restricted Files & Directories (DO NOT READ OR ACCESS)

For security, privacy, and scope reasons, you are **strictly forbidden** from reading, indexing, printing, or referencing the contents of the following files and directories:

- **Environment & Secret Files:**
  - Any `.env` files anywhere in the repository, including:
    - `.env`
    - `.env.local`
    - `.env.development`
    - `.env.production`
    - `backend/.env`
    - `frontend/.env`
  - Any secret keys, certificates, credentials, or token files (e.g., `*.pem`, `*.key`, `secrets.*`).
- **Mobile / App UI Mockups:**
  - `project-documentation/ERP-App-Ui/` (and all `.dc.html` or `README.md` files inside it). **Do not read or reference these files**, as this work is strictly for the **web version**, not the mobile app.

> **Note:** You may read `.env.example` files (`frontend/.env.example`) **only** if you need to check required environment variable names. Never ask for or inspect actual secret values.

## 2. Scope of Work: Web Frontend ONLY

I am working **exclusively on the web frontend** of this project.

- **Allowed Workspace:** `frontend/`
  - You may create, edit, and refactor files inside `frontend/` (e.g., `frontend/src/components/`, `frontend/src/pages/`, `frontend/src/layouts/`, `frontend/src/lib/`, `frontend/src/index.css`, `frontend/src/router.tsx`, etc.).
- **Documentation Reference (Read-Only):**
  - You may read the core markdown documentation files inside `project-documentation/` (`01-system-architecture.md`, `02-system-flow.md`, `03-modules-and-features.md`, `04-roles-and-ownership.md`) to understand system flows and requirements.
  - **Do not read** `project-documentation/ERP-App-Ui/`.
  - **Do not modify** any files in `project-documentation/`.

## 3. Strictly Forbidden Modifications (DO NOT CHANGE)

You **must NEVER** create, edit, delete, or suggest code changes to any of the following:

1. **Backend Codebase (`backend/`):**
   - Do not modify any controllers, services, middlewares, utils, cron jobs, events, workers, or tests under `backend/src/` or `backend/tests/`.
2. **Database & Schemas (`backend/prisma/`):**
   - Do not modify `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, or any files inside `backend/prisma/migrations/` or `backend/prisma/_migrations_backup/`.
   - Do not run Prisma migration or database push commands.
3. **APIs & Validation Schemas:**
   - Do not modify any API routes (`backend/src/routes/`), request/response schemas (`backend/src/schemas/`), or backend configurations (`backend/src/configs/`).
   - Treat all existing backend API endpoints and response structures as **fixed contracts**.
4. **Root & Tooling Configurations:**
   - Do not modify root-level config files (`.husky/`, `commitlint.config.js`, root `package.json`, `backend/package.json`) unless explicitly instructed.

## 4. Handling API or Backend Issues

If a web frontend feature requires a change that appears to need a backend API update or database schema change:

1. **Stop** — do not touch any file in `backend/`.
2. **Inform me** clearly what API endpoint, payload, or field is missing or mismatched.
3. **Suggest** a frontend-side workaround or mock if appropriate, and wait for my instructions.

## 5. Web Frontend Development Guidelines

When working inside `frontend/`:

- Design and build strictly for the **web version** (desktop/responsive web UI).
- Keep changes focused strictly on the requested UI/UX, state management, routing, or API integration (`frontend/src/lib/api.ts`).
- Respect existing formatting and linting configurations (`frontend/.prettierrc`, `frontend/.oxlintrc.json`, `frontend/tsconfig.app.json`).
- Keep components modular, clean, and consistent with the project's React + Vite + TypeScript setup.

- on the logo of this project use (ERP SYS) for throughout the project.no logo use.
