# AIELTS Web Frontend

React 18 + Vite 6 + TypeScript web application with standalone Mock API support.

## Commands

```powershell
npm --prefix apps/web install
npm --prefix apps/web run dev        # http://127.0.0.1:5173
npm --prefix apps/web run check      # typecheck + vitest + production build
npm --prefix apps/web run preview    # preview production build
npm --prefix apps/web run format     # Prettier formatting
```

## Source Layout

- `src/app/` — Routing, layout shells, and context providers
- `src/design-system/` — Design tokens, surfaces, primitives, patterns, layout, and motion
- `src/brand/` — Brand assets and mascot components
- `src/features/` — Domain feature modules (`dashboard`, `auth`, `writing`, `speaking`, `vocabulary`, `study`, `panel`, `reporting`)
- `src/services/` — HTTP client, API adapters, and standalone mock API (`mockApi.ts`)
- `src/types/` — Shared TypeScript API contracts
