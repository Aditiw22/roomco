# Changelog

<!-- boost -->

## [Unreleased]

### Changed

- Fixed README repo references (badges, clone URL) and added live demo link.
- Added Dependabot config and pull request template.
- Added `lint:fix` script.

- Converted the browser code to native ES modules with explicit imports, enabled no-undef for it, and added import-wiring tests.

- Added askJudge behavior tests, script integrity tests, JSDoc for auth helpers and GitHub issue and PR templates.

- Guarded verdict cleaning against null judge responses, warned when AUTH_SECRET is unset in production, added auth and frontend hygiene tests and Dependabot.

- Fixed README badges and clone URL, synced .env.example, added CODEOWNERS and a docs hygiene test, removed relaxed lint config.

### Added

- Service worker, offline page and sitemap.
- COOP/CORP headers, asset caching headers, security.txt, Dependabot, PR template.
- Hardening test suite.

### Fixed

- Home no longer overflows on small phones; the login gate traps focus; photo upload shows focus.
- The judge rate limit is shared across server instances when Redis is configured.
- Removed two duplicate Friends Court clients and the legacy `/api/friends` endpoint.
- Judge prompts are built server-side; rooms can only be updated by their owner.
- Skip link works. Added browser tests.
- README badges and clone instructions now point at Aditiw22/roomco.

All notable changes to this project are documented here.

## [1.3.0] - 2026-12-02

### Added

- Friends Court: online accounts, friend list and friend-vs-friend cases with an AI verdict (`api/social.js`)
- Floating Friends Court dialog (`assets/js/*-friends-court.js`) with keyboard and screen-reader support

## [1.2.0] - 2026-12-02

### Added

- Shared leaderboard: `api/rooms.js` now stores room documents in Upstash Redis (optional, falls back to browser-only progress)
- `.env.example` and endpoint tests against an in-memory Redis fake

## [1.1.0] - 2026-12-02

### Added

- Deep request-body sanitizing on the judge endpoint (depth, size and prototype-pollution protection)
- CodeQL workflow, issue and pull request templates, CODEOWNERS, security.txt and robots.txt
- Open Graph and Twitter meta tags and a favicon
- API reference in docs/API.md

## [1.0.0] - 2026-12-01

### Added

- Rate limiting, payload cap and input sanitizing on /api/judge
- ESLint, Prettier, EditorConfig, CI, tests, Content-Security-Policy and accessibility improvements
- App JavaScript split into feature modules
