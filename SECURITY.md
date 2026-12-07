# Security Policy

## Reporting a vulnerability

Please open a private security advisory on GitHub (Security tab, "Report a vulnerability") or contact the maintainer through the profile at https://github.com/Aditiw14. Do not file public issues for vulnerabilities.

## Scope and design notes

- The Gemini API key is only read from server-side environment variables.
- The judge endpoint sanitizes input, caps payload size and rate-limits per IP.
- The rate limiter is per serverless instance. For production use, back it with a shared store.
- The PIN gate in the UI is a cosmetic lock, not authentication.

## Online accounts

- Passcodes are hashed with scrypt and a per-user salt and are never logged or stored in plain text.
- Login tokens are HMAC-signed, expire after 30 days and are checked on every request.
- Ten wrong passcodes lock an account for 15 minutes. Sign-ups, logins, friend requests and filings are rate limited.
- Cases can only be filed against accepted friends. Case text is stripped of markup and rendered as plain text.
