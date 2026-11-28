# Amar Boi — PDF reader

A personal PDF library and reader built with SvelteKit, Tailwind + shadcn-svelte and Turso.

- Library of PDFs by URL (direct links or Google Drive), collections, tags, reading status
- Reader: single page with page-flip animation, two-page spread, continuous scroll; zoom, rotate, page themes
- Highlights, underline, strikethrough, pen, marker, boxes, sticky notes; bookmarks; search; table of contents
- Scanned PDFs: box highlights everywhere, optional OCR (English + Bengali) to make them searchable
- Reading progress, time tracking, streaks and stats
- Google Drive: save PDFs to Drive, read private Drive files
- Page organizer: reorder, rotate, duplicate, delete pages and save back to Drive
- Works on phones (swipe to turn, pinch to zoom)

## Run locally

```sh
cp .env.example .env   # fill in the values
npm install
npm run dev
```

## Deploy to Render

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → select the repo (uses `render.yaml`).
3. Fill in the secret environment variables. `APP_PASSWORD` is required in production; use the same `TOKEN_SECRET` as locally.
4. In Google Cloud → OAuth client, add the redirect URI `https://<your-service>.onrender.com/api/drive/callback`.

## Scripts

- `npm run check` — type-check
- `npm test` — unit tests
- `npm run build` / `node build` — production build and server
