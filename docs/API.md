# API reference

All endpoints are Vercel serverless functions under `/api`. Requests and responses are JSON.

## `GET /api/judge`

Tells the front end whether the AI judge is available.

- **200**: JSON object with a `configured` flag. When it is false the app uses offline verdicts.

## `POST /api/judge`

Sends case facts and returns the AI verdict. The prompt is built on the server.

- Mess: `{ type: "mess", dish, notes?, image? }`
- Room: `{ type: "room", nameA, nameB, sideA, sideB, charges, mood, appeal, settlement }`

Anything else gets **400**.

Before the model is called, the request passes through `api/_guard.cjs`:

1. Per-IP rate limit.
2. Payload size cap (about 4 MB, enough for one resized photo).
3. Deep sanitizing of the body: text is trimmed and cleaned, nesting depth, array length and key count are capped, and prototype-pollution keys are removed. A few image payloads are kept intact.

| Status | Meaning                                              |
| ------ | ---------------------------------------------------- |
| 200    | Verdict JSON from the model                          |
| 413    | Payload too large                                    |
| 429    | Too many requests, or the AI provider rate limit hit |
| 502    | AI service unavailable, empty or invalid AI response |
| 500    | Judge request failed                                 |

On any error status the front end falls back to offline verdicts.

## `GET /api/rooms`

Returns the shared leaderboard.

- **200**: `{ "configured": true, "rooms": [ ... ] }`, newest updates first (at most 300 rooms).
- Without Redis credentials the response is `{ "configured": false, "rooms": [] }` and the app keeps progress in the browser only.
- **502** when the store is unreachable. Successful responses are cached at the edge for 10 seconds.

## `POST /api/rooms`

The body needs a `key` (32 hex characters). The first key to save a room owns it; other keys get **403**.

Stores or updates one room document. The body is a JSON object that must contain an `id`.

| Status | Meaning                                                           |
| ------ | ----------------------------------------------------------------- |
| 200    | Saved                                                             |
| 204    | Leaderboard not configured (no-op)                                |
| 400    | Body is not a JSON object, or `id` is missing                     |
| 413    | Request or room data too large (limits: 40 KB request, 16 KB doc) |
| 429    | Rate limit exceeded, or the leaderboard holds 1000 rooms already  |
| 502    | Store unavailable                                                 |

Documents are sanitized like judge requests, stored in Upstash Redis and expire after 30 days without an update.
Other HTTP methods return 405.

## `POST /api/social`

Accounts, friends and friend-vs-friend cases. One endpoint, selected by `action` in the JSON body. Everything except `status`, `register` and `login` needs an `Authorization: Bearer <token>` header.

| Action                             | What it does                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `status`                           | Returns `{ configured }`. Without Redis credentials it is false and every action reports that          |
| `register`                         | `{ username, passcode }` creates an account and returns `{ token, user }`                              |
| `login`                            | `{ username, passcode }` returns `{ token, user }`. Ten wrong attempts lock the account for 15 minutes |
| `sync`                             | Returns the signed-in user, friends, incoming and outgoing requests and the latest 50 cases            |
| `badge`                            | Cheap counts of friend requests and cases waiting for your defence                                     |
| `friend_request`                   | `{ to }` sends a request. If they already asked you, you become friends straight away                  |
| `friend_accept` / `friend_decline` | `{ from }` answers a request                                                                           |
| `friend_cancel`                    | `{ to }` withdraws a request you sent                                                                  |
| `friend_remove`                    | `{ user }` ends a friendship                                                                           |
| `case_file`                        | `{ against, category, title, statement }` files a case. Only friends can be named. Max 5 waiting cases |
| `case_respond`                     | `{ id, defense }` lets the defendant answer. The judge rules immediately                               |
| `case_default`                     | `{ id }` lets the claimant ask for a ruling without a defence after 48 hours                           |
| `case_withdraw`                    | `{ id }` cancels a case that is still waiting                                                          |

Passcodes are hashed with scrypt. Tokens are HMAC-signed and expire after 30 days. Text is stored as plain text with markup removed. Accounts expire after 180 days without a login, cases after 90 days.

## /api/fcourt (retired)

Returns `410 Gone`. Friends Court now uses `/api/social`
(hashed passcodes, expiring tokens, rate limiting, input guards).
