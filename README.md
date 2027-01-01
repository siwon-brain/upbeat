# Upbeat
Installable web app: meal checks, an AI coach, a plan you build with it, outfit feedback and a posture self-check.

- The site is in `docs/`. On GitHub: Settings > Pages > Deploy from a branch > `main` and `/docs`.
- `npm install && npm run build` rebuilds `docs/app.js` from `src/`. `npm test` runs the browser test (needs Playwright).
- Never commit an API key. It is entered inside the app and stays in that browser.
