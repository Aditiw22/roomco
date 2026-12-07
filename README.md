# RoomCo 🏛️ — Hostel ka apna Supreme Court

**Live demo:** https://roomco-ten.vercel.app

[![CI](https://github.com/Aditiw22/roomco/actions/workflows/ci.yml/badge.svg)](https://github.com/Aditiw22/roomco/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Aditiw22/roomco/actions/workflows/codeql.yml/badge.svg)](https://github.com/Aditiw22/roomco/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

RoomCo is an AI-powered hostel court. Upload a mess thali photo or file a roommate dispute and get a funny, fair verdict in about 30 seconds, powered by Google Gemini.

<!-- coverage:start -->

> CI runs lint, format check, unit tests and browser tests on every push.

<!-- coverage:end -->

## The problem

Hostel life runs on small disputes: bad mess food, shared expenses, roommate rules. They usually end in arguments or in nothing at all. RoomCo turns them into a structured, light-hearted process: submit the case, get an impartial AI verdict with a fair split of blame and expenses, and a punishment to carry out.

## Features

- **Mess Court**: rate the food, get a roast and an auto-written complaint letter for the warden.
- **Room Court**: both roommates argue, the judge assigns blame percentages, punishments and an expense split.
- **Saza Wheel**: punishment tracker with 48-hour deadlines.
- **Friends Court**: add friends online and file a case against any of them. They answer, the AI judge rules.
- **Rankings, XP, streaks and achievements**: gamified progress stored in the browser.
- **Offline fallback verdicts** when the Gemini key is missing or rate-limited.
- **Accessible by design**: skip link, landmarks, ARIA labels, keyboard support, visible focus and reduced-motion support.

## Tech stack

Vanilla HTML, CSS and JavaScript (no build step), Vercel serverless functions, Google Gemini API, Node test runner, ESLint, Prettier and GitHub Actions.

## Project structure

```text
index.html              markup only
assets/css/             app styles
e2e/                    browser tests (Playwright)
assets/js/NN-*.js       app logic as ES modules, one file per feature, explicit imports
assets/js/a11y.js       runtime accessibility enhancements
api/judge.js            Gemini proxy (POST verdicts, GET availability)
api/_prompts.cjs        server-side judge prompts
api/_guard.cjs          rate limiting, payload cap and input sanitizing
api/rooms.js            shared leaderboard (Upstash Redis, optional)
api/social.js           Friends Court accounts, friends and cases
api/_auth.cjs           passcode hashing and signed expiring tokens
api/_redis.cjs          shared Upstash Redis client
api/_verdict.cjs        shared verdict prompt and parsing
tests/                  unit, API, accessibility and header tests
docs/ARCHITECTURE.md    request flow and design decisions
```

## Getting started

    git clone https://github.com/Aditiw22/roomco.git
    cd roomco
    npm ci
    npm run check
    npx vercel dev

Set `GEMINI_API_KEY` in your environment (or in Vercel under Settings, Environment Variables) to enable the AI judge.

| Variable         | Required | Purpose                               |
| ---------------- | -------- | ------------------------------------- |
| `GEMINI_API_KEY` | Yes      | Authenticates calls to the Gemini API |

## Scripts

| Command                 | What it does                          |
| ----------------------- | ------------------------------------- |
| `npm test`              | Runs the unit and structure tests     |
| `npm run test:coverage` | Runs tests with a coverage report     |
| `npm run lint`          | Lints with ESLint                     |
| `npm run format`        | Formats with Prettier                 |
| `npm run format:check`  | Verifies formatting (used in CI)      |
| `npm run check`         | Lint, format check and tests together |

## Security

- API key lives only in server-side environment variables.
- Input sanitizing, payload size limits and per-IP rate limiting on the judge endpoint.
- Security headers via `vercel.json`: Content-Security-Policy where compatible, HSTS, nosniff, frame denial, referrer and permissions policies.
- Friends Court accounts use `/api/social` (hashed passcodes, expiring signed tokens, rate limits, input guards). The local PIN gate is only a convenience lock. See [SECURITY.md](SECURITY.md).

## Known limitations

The shared leaderboard needs Upstash Redis credentials; without them progress stays in the browser. Verdicts are for fun.

<!-- hardening -->

## Performance and reliability

- **Offline-ready PWA**: service worker caches the app shell, falls back to `offline.html`, and never intercepts `/api/`.
- **Caching**: assets served with `stale-while-revalidate`, service worker always revalidated.
- **Isolation headers**: COOP and CORP set to same-origin on top of CSP, HSTS and nosniff.
- **Disclosure**: `/.well-known/security.txt` and a security policy.
- **Supply chain**: Dependabot for npm and GitHub Actions, `npm run audit` for high-severity issues.

## API

See [docs/API.md](docs/API.md) for the endpoints, status codes and request guards.

## Roadmap

- Hindi and English toggle for verdict text.
- Per-hostel rooms with invite codes.

## Contributing and changelog

Contributions are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md). Notable changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Shared leaderboard (optional)

Rooms can compete across devices through a small Upstash Redis database. Create a free database at upstash.com and add these variables in Vercel (Settings, Environment Variables), then redeploy:

| Variable                   | Purpose                       |
| -------------------------- | ----------------------------- |
| `UPSTASH_REDIS_REST_URL`   | REST endpoint of the database |
| `UPSTASH_REDIS_REST_TOKEN` | REST token (keep it secret)   |

Vercel's own Upstash integration sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which work too. Without these variables the app keeps progress in the browser only. Room data expires after 30 days without an update.

## Friends Court (online)

Create an online account, add friends by username and file a case against any friend. The friend answers with their side, then the AI judge rules with a blame split and a light punishment. It uses the same Upstash Redis database as the shared leaderboard, so no extra services are needed.

| Variable      | Required         | Purpose                                                                                       |
| ------------- | ---------------- | --------------------------------------------------------------------------------------------- |
| `AUTH_SECRET` | Yes (production) | Signs login tokens. Set a long random value in production, for example `openssl rand -hex 32` |

Privacy: usernames, friend links and case text are stored in your Upstash database. Accounts expire after 180 days without a login and cases after 90 days.

### Security note

Friends Court runs only on `/api/social`. The legacy `/api/fcourt` endpoint is retired (410) and covered by tests. See `docs/API.md`.

<!-- quality-matrix -->

## Quality, security and accessibility

- **Security:** strict CSP, HSTS, X-Frame-Options, nosniff and Referrer-Policy set in `vercel.json`; API keys live only in environment variables (`.env.example` provided, `.env` git-ignored); a test fails the build if a key is committed.
- **Accessibility:** page language, viewport and description set; skip-to-content link; visible focus rings; `prefers-reduced-motion` respected (`assets/css/a11y.css`).
- **Efficiency:** static assets served with cache headers; no runtime dependencies added.
- **Testing:** `npm test` runs automated audit tests (`tests/audit.test.cjs`) on accessibility, headers, secrets and environment hygiene.
- **Google services:** verdicts are generated by Google Gemini.

## License

[MIT](LICENSE)
