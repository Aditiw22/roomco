# Architecture

RoomCo is a static front end plus a few Vercel serverless functions.

```mermaid
flowchart LR
  B[Browser] -->|loads| S[index.html and assets]
  B -->|case facts| J[api/judge.js]
  J --> P[api/_prompts.cjs]
  P --> M[Gemini API]
  B -->|leaderboard| R[api/rooms.js]
  B -->|Friends Court| F[api/social.js]
  R --> D[(Upstash Redis)]
  F --> D
  F --> V[api/_verdict.cjs]
  V --> M
  B --> L[(localStorage progress)]
```

## Design decisions

- **No build step.** Browser code is native ES modules (`<script type="module">`), so each file imports what it uses. The only global is the `RC` progress bus on `window`.
- **Server-side key and prompts.** The browser sends case facts only. The key and the prompt stay on the server.
- **Input guards.** Payload size caps, per-instance rate limits and text sanitizing apply before anything reaches the model.
- **Room ownership.** The first device to save a room owns it. Only a hash of its key is stored.
- **Graceful degradation.** Without the AI the app gives offline verdicts. Without Redis, progress stays in the browser.

## Friends Court

`api/social.js` handles accounts, friends and cases (helpers: `_auth.cjs`, `_redis.cjs`, `_verdict.cjs`). `09-friends-court.js` builds the dialog with DOM calls only. The defendant's answer triggers the verdict.
