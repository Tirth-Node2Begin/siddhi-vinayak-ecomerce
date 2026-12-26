# Siddhi Vinayak store — frontend

Next.js 16 (App Router, TypeScript, Tailwind CSS v4): the store pages and the CRM screens. The plan for this app is in [../docs/frontend.md](../docs/frontend.md); colours are in [../docs/color-theme.md](../docs/color-theme.md).

All data comes from the **core PHP API** (the `backend/` folder, see [../docs/backend.md](../docs/backend.md)) on a MySQL database. This app never connects to the database. Local setup without Docker: [../docs/backend.md §16.1](../docs/backend.md).

Use **npm** (not pnpm or yarn). Run every command from this folder.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server on http://localhost:3000 |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |

## Where things are

| Path | Contents |
|---|---|
| `src/app/(store)/` | Store pages (home for now) and the store layout |
| `src/app/api/v1/` | **Temporary:** the guest-cart price preview on sample data. Deleted once the PHP API serves `/api/v1`. |
| `src/components/ui/` | Primitives: Button, Sheet |
| `src/components/store/` | Header, footer, product card, price block, cart drawer, home sections |
| `src/server/` | Server-only code. For now: the sample catalogue, services and DTOs. Later: the client that calls the PHP API. Never import it from a client component. |
| `src/shared/` | Code used on the server and in the browser: GST display maths, Zod schemas, API types |
| `src/styles/` | `color-theme.css` (brand scales) and `globals.css` (Tailwind tokens) |

The catalogue is **sample data** (`src/server/catalog/sample-data.ts`) until the PHP API and the client's product list are ready. Photos in `public/images/sample/` are free Unsplash placeholders.
