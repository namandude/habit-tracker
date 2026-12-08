# Habitly

A mobile-first threshold habit tracker built with React, TypeScript, Vite, and Supabase.

## Local development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Persistence

Habitly stores progress immediately in `localStorage` under `habitly_tracker_v1`. No anonymous Supabase authentication is used on page load.

## Optional Google sync

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Run `supabase/migrations/001_init.sql` in the Supabase SQL editor.
4. Enable Google under Supabase Authentication > Providers.
5. Add your production URL as a Supabase redirect URL and Google authorized origin.

On Vercel, add the same two `VITE_` environment variables and deploy normally.
