# AIELTS — IELTS Academic Self-Study Prototype

Interactive frontend prototype with a built-in Mock API covering IELTS Academic Writing, Speaking, Vocabulary (SM-2), Personalized Study Plan, and Teacher Review workflows.

## Project Structure

- `apps/web/` — React 18 + Vite 6 + TypeScript web application (`src/services/mockApi.ts` provides standalone mock API endpoints)

## Local Setup

```powershell
npm --prefix apps/web install
npm run dev
```

Open `http://127.0.0.1:5173`.

### Demo Accounts (`/login`)

- **Learner:** any username (e.g. `hocvien`) + any password
- **Teacher:** username starting with `teacher` or `giaovien` (e.g. `teacher`) + any password

## Verification

```powershell
npm --prefix apps/web run check
```
