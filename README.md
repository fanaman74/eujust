# EU JUST

EU JUST is a source-first research site for European workplace law: Court of Justice and General Court rulings on harassment, discrimination and staff cases, pending actions, institutional rules and budget discharge records. Every record links to its official EUR-Lex, Ombudsman or Commission source. The official document is always the authority.

## Layout

- `build.mjs` generates every public page as static HTML into the repository root, then assembles `.static-site/` for serving.
- `serve.js` serves `.static-site/` (GET and HEAD only, no fallback to the repository).
- `data/*.json` holds the collected records and the run log. `daily-check.mjs` refreshes them.
- `sources.mjs` holds the EUR-Lex / Cellar SPARQL queries shared by the daily check and `harvest-pending.mjs`.
- `styles.css`, `pages.css`, `privacy.css`, `main.js`, `pages.js`, `cookie-consent.js` are the front-end. Vendored libraries are in `assets/vendor/`, fonts in `assets/fonts/`.
- `content/privacy-policy.html` is the privacy policy source, rendered to `/privacy/`.
- `docs/` holds review notes, the privacy and search-visibility notes, and the redesign plan.
- `video/` is a separate Remotion project for the homepage map animation.

## Run locally

Requirements: Node 22 or newer (Node 24 is the target in Railway's configuration).

```sh
npm install
npm run build      # regenerate pages and .static-site/
npm start          # serve on 127.0.0.1:4173 (set HOST and PORT to change)
```

## Daily source check

`npm run daily-check` queries the Publications Office Cellar SPARQL endpoint for OJ C "case brought" notices and for new staff judgments and orders. It rewrites `data/pending.json` and `data/inbox.json`, appends the run to `data/monitoring.json`, then rebuilds. A pending list that shrinks by more than half is refused and the previous file is kept. `.github/workflows/daily-check.yml` runs it every day at 05:30 UTC (06:30 Europe/Brussels in winter), commits the data files to `main` so Railway redeploys, and opens a "Daily check failed" issue when a source fails. It can also be started by hand from the Actions tab. The old Windows task (`run-daily-check.cmd`, `register-daily-task.ps1`) still works for local runs but does not publish anything. Every page shows a warning banner when the last recorded check is more than 36 hours old (`freshness-banner.js`).

The Belgian Law check scans Belgian Official Gazette edition summaries for the past 14 calendar days and catches up on missed editions. It matches legislation titles on workplace wellbeing, harassment and criminal-law topics and links each discovery to its Gazette entry by NUMAC. The T3 project runs `node belgian-check.mjs --once-per-day` at 08:45 Brussels time and publishes `data/belgian-laws.json`, which retains the last successful results and records any failed attempts. The hosted GitHub workflow checks EUR-Lex independently because the Gazette resets connections from that runner.

`npm run harvest` refreshes the pending-case list. `node harvest-pending.mjs --enrich` also pulls parties and pleas from each notice text.

## AI News

AI News publishes European Parliament budget discharge texts for EU joint undertakings and AI-written trade union perspectives. The daily editorial agent uses the [review instructions](docs/ai-news-agent.md) and checks Parliament’s adopted-texts API with `node scripts/ai-news-sources.mjs`.

## Deployment

Railway runs `npm run build` and then `npm start` (see `railway.json`). Nothing else is needed at runtime: no database, no secrets.

## Tests and checks

```sh
npm test
npm audit --omit=dev
```

The tests cover the static server's path and method rules and the static publication manifest.

## Search visibility and privacy

The canonical address is `https://www.eujust.online`. See [docs/search-visibility.md](docs/search-visibility.md) for sitemap and verification notes, and [docs/privacy-policy-notes.md](docs/privacy-policy-notes.md) for the open organisational items behind the privacy policy.

EU JUST is research support only, not legal advice.
