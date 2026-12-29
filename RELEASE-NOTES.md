# 🔧 Mitch-Auth v1.26.1 — Login & NGINX Compatibility Fixes

> **TL;DR** — Fixes two regressions from v1.26.0: OIDC login/consent flows no longer fail due to an over-strict grant check (eligibility checks remain on token issuance and consent), and ProxyAuth `auth-request` works again with nginx setups where `Host` and `X-Original-Url` hosts differ. All other v1.26.0 protections — OIDC sensitive rate limiting, 2 KB URL cap, lockout on all password routes, forced sign-out payload cleanup, GET-only healthcheck — are unchanged.

---

## 📋 At a Glance

| Area | Summary |
|---|---|
| 🔐 OIDC login | Removed the `loadExistingGrant` override that caused login issues; eligibility (approved, expired, email, MFA/AMR) still re-checked when token claims are added, and client group access is still checked at the consent prompt |
| ✉️ Errors | `LoginRequired` messages no longer say "fresh" (plain "authentication is required" / "MFA authentication is required") |
| 🔗 ProxyAuth | `auth-request` no longer rejects requests whose `X-Original-Url` hostname differs from `Host` (broke some nginx topologies); missing or malformed `X-Original-Url` still returns `400` |
| 📦 Upgrade | No migrations or configuration changes |

---

## ✨ Fixes

### 🔐 OIDC login and consent flow restored

v1.26.0 added an `loadExistingGrant` override that re-checked account eligibility and client groups while oidc-provider loaded an existing grant. That broke normal login flows for some clients. Upstream removed the override:

- Account eligibility is still enforced when token claims are produced (`extraTokenClaims` on authorization-code exchange, refresh token and device code flows), with the correct AMR source for each token type.
- Client group access is still enforced at the consent prompt and on token claims.
- Forced sign-out still deletes account-scoped OIDC payloads.

### 🔗 ProxyAuth `auth-request` compatibility

v1.26.0 added a `Host` vs `X-Original-Url` hostname equality check to `auth-request`, which rejected requests on some valid nginx topologies. Upstream removed that check. The endpoint still validates the `X-Original-Url` header and returns `400` when it is missing or not a valid URL, and `forward-auth` still validates the forwarded headers.

---

## 📦 Upgrade

- Image: `ghcr.io/mitchelljfranklin/mitch-auth:1.26.1` — multi-arch `linux/amd64` + `linux/arm64`
- **No database migrations or configuration changes.**
- No action required for reverse proxies; v1.26.0 behaviour changes that remain in effect:
  - OIDC request URLs over 2 KB return `414`; OIDC endpoints use the sensitive rate limiter.
  - `/healthcheck` responds to `GET` only.
  - Basic-auth ProxyAuth and embedded LDAP binds can lock an account after 10 failed attempts in 10 minutes.

---

## ✅ Verification

`tsc` / `eslint` clean; `dpdm` circular check and esbuild bundle pass; `fork:check` (27 seams + 41 divergences); production Angular AOT build; `test:integration` (`ldap-guard`, `totp`, `ldap-sync`, `url`) all pass; runtime smoke test with the embedded LDAP server (18/18); CodeQL 0 results / 0 open alerts; fork CI and CodeQL green.

---

**Full changelog:** [CHANGELOG.md](https://github.com/mitchelljfranklin/mitch-auth/blob/mitch-auth/CHANGELOG.md)
