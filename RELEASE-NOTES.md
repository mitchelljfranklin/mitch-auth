# 🚀 Mitch-Auth v1.26.0 — Eligibility Re-checks, OIDC Rate Limiting & ProxyAuth Host Check

> **TL;DR** — OIDC grants and tokens now re-verify account eligibility (approval, expiry, email verification, required MFA factors and groups) on every grant load and token claim instead of trusting the login-time decision. All OIDC routes get the sensitive rate limiter and reject URLs over 2 KB. ProxyAuth `auth-request` rejects an `X-Original-Url` hostname that does not match the `Host` header (nginx authentication-bypass fix), and the password lockout now also covers Basic-auth ProxyAuth and embedded LDAP binds. No migrations or configuration changes.

---

## 📋 At a Glance

| Area | Summary |
|---|---|
| 🛡️ OIDC access | Account eligibility (approved, not expired, verified email, required MFA/AMR, client group access) re-checked on grant load, token issuance and device flows; forced sign-out deletes account-scoped OIDC payloads |
| ⏱️ OIDC rate limiting | Sensitive limiter on all `/oidc` routes; request URLs over 2 KB rejected with HTTP 414 |
| 🔗 ProxyAuth | `auth-request` requires the `X-Original-Url` hostname to match `Host` (nginx bypass fix); NGINX example updated for request ports |
| 🔒 Password lockout | Enforced on Basic-auth ProxyAuth and embedded LDAP user binds as well as the login route |
| 🩺 Healthcheck | GET only (previously matched all methods) |
| 🛠 CI / Docs | CodeQL `init`/`analyze` at v4.39.7; `upload-pages-artifact` v5.0.1; `SESSION_DOMAIN` docs clarified |
| 📦 Upgrade | No migrations or configuration changes; check reverse-proxy headers for `auth-request` |

---

## ✨ Highlights

### 🛡️ Account eligibility on every OIDC grant and token path

Previously a user who was approved and verified at login could keep refreshing tokens or exchanging authorization codes after losing eligibility. Now every grant load and token claim re-checks:

- Account still exists; `approved`; not expired; email verified (when required); required MFA setup and completed MFA factors (including per-client `require_mfa`); required authentication factors are present (fresh login/MFA errors when not).
- Client group access is re-verified on the same paths.
- Access tokens are granted correctly for authorization codes, refresh tokens and device codes (AMR is read from the right token type).
- Force-ending sessions now also deletes account-scoped OIDC payloads (authorization codes, refresh tokens, device codes), matching the existing cleanup on account deletion.

### ⏱️ OIDC rate limiting and URL size cap

- Every `/oidc` request is rate-limited with the sensitive limiter.
- OIDC request URLs longer than 2 KB are rejected with `414 URL too long.` before hitting the provider.
- Server helpers were reorganised; behaviour of existing routes is unchanged.
- `/healthcheck` now responds to `GET` only.

### 🔗 ProxyAuth `auth-request` host verification

- `/api/authz/auth-request` rejects requests where the hostname in `X-Original-Url` does not match the `Host` header. This closes an authentication-bypass pattern on some nginx configurations where the headers could disagree.
- Both ProxyAuth endpoints (`forward-auth` and `auth-request`) validate the header URL before calling `proxyAuth()`, returning `400` on malformed or missing headers (previously handled inside `proxyAuth()`).
- The NGINX example in the docs now sets `Host`, `X-Original-URL` and `X-Forwarded-Host` with request-port variables so the hosts always agree.

### 🔒 Password lockout on all password routes

- Basic-auth ProxyAuth requests and user binds against the embedded LDAP server now honour the account lockout and record rejected credentials.
- Fork hardening **H19** is preserved on both new sites: the fork's tri-state bind result means an unreachable LDAP directory (`unavailable`) is never recorded as a password failure and never penalises the source backoff, so infrastructure outages cannot lock accounts out.

### 🛠 Docs, CI and fixes

- `actions/upload-pages-artifact` bumped to v5.0.1.
- CodeQL `init` and `analyze` pinned to v4.39.7 (kept in lock-step by `fork:check`).
- `docs/Configuration.md` clarifies `SESSION_DOMAIN` (Public Suffix List derivation, example).
- `.github/README.md` and `SECURITY.md` updated to describe OIDC rate limiting, eligibility re-checks and lockout coverage.

---

## 📦 Upgrade

- Image: `ghcr.io/mitchelljfranklin/mitch-auth:1.26.0` — multi-arch `linux/amd64` + `linux/arm64`
- **No database migrations or configuration changes.**
- Behaviour changes to expect:
  - Reverse proxies using ProxyAuth `auth-request` must send a `Host` header whose hostname matches `X-Original-Url`; update your NGINX snippet from the docs if needed.
  - Unapproved, expired or unverified accounts are rejected when refreshing tokens or exchanging codes, not only at login.
  - OIDC request URLs over 2 KB return `414`.
  - `/healthcheck` only responds to `GET`.
  - Basic-auth ProxyAuth and embedded LDAP binds can lock an account after 10 failed attempts in 10 minutes and are rejected while locked.

---

## ✅ Verification

`tsc` / `eslint` clean; `dpdm` circular check and esbuild bundle pass; `fork:check` (27 seams + 41 divergences); production Angular AOT build; `test:integration` (`ldap-guard`, `totp`, `ldap-sync`, `url`) all pass; runtime smoke test with the embedded LDAP server (18/18); CodeQL 0 results / 0 open alerts; fork CI and CodeQL green.

---

**Full changelog:** [CHANGELOG.md](https://github.com/mitchelljfranklin/mitch-auth/blob/mitch-auth/CHANGELOG.md)
