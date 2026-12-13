# 🚀 Mitch-Auth v1.24.0 — Account Lockout, Session Sign-Out & LDAP Resilience

> **TL;DR** — Failed passwords are now rate-limited per account: 10 failures in 10 minutes lock the account for 10 minutes. Changing a password no longer asks for the old one and signs out every session, and there is a **Sign Out All Sessions** button. Password-reset requests no longer reveal whether an account exists. LDAP directory outages are treated as outages, never as wrong passwords, so they can't lock anyone out. One new migration; no configuration changes.

---

## 📋 At a Glance

| Area | Summary |
|---|---|
| 🔒 Login | 10 failed password attempts in 10 minutes lock the account for 10 minutes |
| 🚪 Sessions | Password change ends every session; new "Sign Out All Sessions" action on the profile page |
| 🕵️ Reset privacy | Reset requests return the same response for known and unknown accounts, with no "email sent" signal |
| 🛡️ LDAP | Directory outages (`unavailable`) never count as failed attempts — login lockout and embedded-LDAP backoff stay clean |
| 🔗 Matching | ProxyAuth and OIDC redirect matching work on the raw URL with a full-URL ambiguity check |
| 🧰 Admin | New OIDC apps get a generated client ID; redirect URIs line-wrap; list layout fix |
| 📦 Upgrade | One migration (`password_failed_attempt`); no configuration changes |

---

## ✨ Highlights

### 🔒 Password attempt lockout

A new per-account counter backs login throttling:

- 10 failed password attempts within 10 minutes lock the account for 10 minutes.
- Failures live in the new `password_failed_attempt` table and are purged by the maintenance job.
- Locked responses are timing-equalized with wrong-password responses, so the lockout does not reveal whether an account exists (fork hardening H17).
- Only attempts that were actually **rejected** are counted: an unreachable LDAP directory reports `unavailable` and leaves the account untouched (fork hardening H19).
- Passkey login and the HTTP Basic auth used by ProxyAuth keep their own throttles.

### 🚪 Session-ending password changes

- Changing (or setting) a password no longer asks for the current password.
- Every session on the account, including the current one, is ended after the change; the UI asks for confirmation and returns to the login page.
- The profile page has a new **Sign Out All Sessions** button for the same effect without touching the password.
- LDAP-managed accounts are unchanged: the password form is replaced with "Your password is managed by your LDAP directory" and the API still returns `403`.

### 🕵️ Password reset privacy

- `send_password_reset` returns the same empty `200` for existing and unknown accounts.
- The Forgot Password page always shows one neutral confirmation and no longer reports whether the email was sent.
- A completed reset ends all sessions for the account.
- Reset requests for LDAP-managed accounts are acknowledged without creating a link or sending mail, since their password lives in the directory (fork hardening H18).

### 🛡️ LDAP resilience

LDAP bind outcomes are now tri-state (`ok` / `invalid` / `unavailable`) instead of a boolean:

- `invalid` (the directory rejected the credentials) counts toward the login lockout and the embedded LDAP server's per-source backoff.
- `unavailable` (connection/TLS error, disabled sync, malformed stored DN) counts toward neither, so an LDAP outage can no longer lock a working account out for 10 minutes after the directory recovers.
- Covered by `test:ldap-sync`, including real binds against the embedded LDAP server, and registered as fork divergence **H19** so upstream merges cannot silently regress it.

### 🔗 URL matching hardening

ProxyAuth and OIDC redirect matching now validate the raw URL string with a full-URL ambiguity check before parsing. Wildcard redirect/post-logout matches therefore reject ambiguous or double-encoded path segments in the same way as exact matches.

### 🧰 Admin, UI & CI

- Creating an OIDC app generates a random client ID.
- Long redirect URIs wrap instead of stretching the dialog.
- Admin list styling fix (no more empty placeholder rows).
- Declared Docker-label clients refresh on a one-minute poll.
- CodeQL `init`/`analyze` at v4.39.4, kept in lock-step by `fork:check`.

---

## 📦 Upgrade

- Image: `ghcr.io/mitchelljfranklin/mitch-auth:1.24.0` — multi-arch `linux/amd64` + `linux/arm64`
- **One migration** (`20261205123332_password_failed_attempts`) runs automatically at startup.
- No configuration changes are required.
- Behaviour changes to expect:
  - A user who fails 10 passwords within 10 minutes is locked for 10 minutes, including with the correct password.
  - Changing a password no longer requires the current one and signs the user out of every device.
  - The Forgot Password page no longer says whether an email was sent; point users at an admin if mail does not arrive.
- LDAP-managed users: no action needed. Outages no longer affect their lockout state.

---

## ✅ Verification

`tsc` / `eslint` clean; `dpdm` circular check and esbuild bundle pass; `fork:check` (27 seams + 36 divergences); production Angular AOT build; `test:integration` (`ldap-guard`, `totp`, `ldap-sync`) all pass, including the new tri-state bind classification and lockout-recording assertions; runtime smoke test with the embedded LDAP server; fork CI and CodeQL green.

---

**Full changelog:** [CHANGELOG.md](https://github.com/mitchelljfranklin/mitch-auth/blob/mitch-auth/CHANGELOG.md)
