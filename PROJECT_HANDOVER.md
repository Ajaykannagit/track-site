# Project Handover Guide — Site & Steel

## 1. Architecture & Tech Stack
- **Frontend:** React 19 + TypeScript, Vite, Tailwind CSS 4, shadcn/ui
- **Routing & Data:** TanStack Router / Start (`src/routes/`), TanStack Query
- **Backend / Database:** Supabase (`@supabase/supabase-js`) with PostgreSQL + Row Level Security (RLS)
- **Deployment Target:** Vercel (via Nitro / Vite)

## 2. Prerequisites
- Node.js 22+ and npm
- Git
- A Supabase account (free tier works)
- A Vercel account (for hosting)

## 3. Local Installation
```bash
git clone <your-repo-url>
cd track-site-main
npm install
cp .env.example .env
```

## 4. Supabase Project & Migration Setup
1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Go to **Project Settings → API** and copy the **Project URL** and **anon public key** into `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Apply all SQL migrations from `supabase/migrations/` in chronological order via the Supabase **SQL Editor** (or `supabase db push` if using the Supabase CLI).
4. **Authentication Setup:** In Supabase **Authentication → Providers**, ensure **Email** is enabled.
5. **User Roles:** Users are assigned roles (`md`, `supervisor`, `accounts`, `viewer`) in `public.user_roles` (and manageable from **Settings** once an `md` user exists).
6. **Storage Buckets:** Verify any required storage buckets/policies from `supabase/migrations/` are active in **Storage**.

## 5. Running & Testing Locally
- **Dev server:** `npm run dev` (runs on `http://localhost:8080`)
- **Typecheck:** `npm run typecheck`
- **Lint (logic & hooks):** `npx eslint src --quiet --rule "prettier/prettier: off" --rule "@typescript-eslint/no-explicit-any: off"`
- **Unit & DB tests:** `npm test` (or `npx vitest run --coverage`)
- **Production build:** `npm run build`

## 6. GitHub & Vercel Deployment
1. Push the repository to your own GitHub repository.
2. In GitHub **Settings → Branches**, add a branch protection rule on `main` requiring the `verify` job from `.github/workflows/ci.yml`.
3. Import the GitHub repository into **Vercel**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel **Environment Variables**, and deploy.

## 7. Known Limitations
- `eslint .` reports Windows CRLF (`prettier/prettier`) and legacy `no-explicit-any` warnings; CI enforces logic, React Hooks, and restricted-import rules.
- Protected backup branch `backup/pre-zoho-v1-stable-DO-NOT-DELETE` and tag `v1.0-pre-zoho-stable-DO-NOT-DELETE` should be preserved.
