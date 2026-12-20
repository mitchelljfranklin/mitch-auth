# 🚀 Mitch-Auth v1.25.0 — URL Hardening, LDAP DoS Fixes & Non-Root Container

> **TL;DR** — Both critical CodeQL alerts are fixed: URL validators now reject non-string inputs (repeated query parameters delivered as arrays) instead of risking type confusion. ProxyAuth path matching rejects ambiguous/double-encoded paths, backslashes and control characters, and the embedded LDAP server rejects malformed BER integers. The container can now run as a non-root user via `user:`, and the theme works in older browsers without `light-dark()`. No migrations or configuration changes.

---

## 📋 At a Glance

| Area | Summary |
|---|---|
| 🛡️ Security | Fixed two critical `js/type-confusion-through-parameter-tampering` alerts in `shared/url.ts`; non-string URL inputs are rejected (fork hardening H20) |
| 🔗 ProxyAuth | Path normalization rejects ambiguous encodings, backslashes, control characters and query/fragment delimiters; forward-auth accepts all HTTP methods |
| 🐘 LDAP | Embedded LDAP server rejects malformed BER integers (empty, negative, oversized, overflow) and message ID 0 |
| 🎨 Theme | Explicit light/dark theme styles instead of `light-dark()` for older browsers |
| 📦 Container | Runs as any UID/GID with `docker --user` / compose `user:`; `config` and `db` directories are writable in the image |
| ✉️ Email | `send_verify_email` returns `400` when the address is already verified |
| 🌍 i18n | French, Italian, Dutch, Brazilian Portuguese and Russian translation updates |
| 🛠 CI / Tooling | CodeQL `init`/`analyze` at v4.39.6; new `test:url` harness; `SECURITY.md` URL validation model |
| 📦 Upgrade | No migrations or configuration changes |

---

## ✨ Highlights

### 🛡️ Critical CodeQL alerts fixed (type confusion)

CodeQL flagged `shared/url.ts` (`hasAmbiguousRawUrl`) because the `proxyauth_url` query parameter could reach string methods as an array (repeated query parameter).

Now:
- `hasAmbiguousUrl` / `hasAmbiguousRawUrl` accept `unknown` and treat any non-string input (arrays, undefined, numbers) as ambiguous, so callers reject it.
- `proxyAuth()` and `/api/proxyauth_cb` reject non-string URLs explicitly before use.
- Registered as fork divergence **H20** (`FORK.md`, enforced by `fork:check`) and covered by the new `test:url` harness.
- Re-analysis on `mitch-auth`: **0 results**, both alerts closed as **fixed**.

### 🔗 ProxyAuth URL path hardening

- Pattern and candidate paths are normalized before matching: ambiguous percent-encoding (`%2f`, `%25`, `%3b`, `%3f`, `%23`, `%5c`), double-encoding, malformed encoding, backslashes, control characters and query/fragment delimiters inside paths are rejected.
- Normal percent-encoded characters (e.g. `%61`) still match, and encoded path characters previously rejected are allowed when unambiguous.
- `/api/authz/forward-auth` and `/api/authz/auth-request` accept all HTTP methods (previously `GET` only), matching reverse proxies that issue other methods.
- Wildcard domain patterns are validated for ambiguity too, not just the candidate URL.

### 🐘 Embedded LDAP server DoS hardening

- BER integer decoding rejects empty values, negative integers (high bit set) and oversized/overflowing values; encoding rejects negative or non-safe integers.
- LDAP messages with message ID `0` are rejected.
- Fork seams for the bind-failure backoff and connection limits remain intact (H2).

### 📦 Non-root container support

- The image creates writable `/app/config` and `/app/db` directories so the server can run as any user, e.g.:
  ```yaml
  voidauth:
    image: ghcr.io/mitchelljfranklin/mitch-auth:1.25.0
    user: 1000:1000
  ```
- `Dockerfile.fork` mirrors upstream's change; the Getting Started docs include the fork image in the new tip.

### 🎨 Theme compatibility & other changes

- `theme-styles.scss` compiles explicit light and dark palettes keyed to `html.light` / `html.dark` (plus `prefers-color-scheme` fallback) instead of relying on CSS `light-dark()`, restoring colors in older browsers.
- Primary/contrast color extraction in `generateTheme()` updated for the new compiled CSS.
- `send_verify_email` now returns `400 Email is already verified.` for verified accounts; the fork's active-verification gate (H6) still prevents re-sending.
- Upstream removed the blanket `https:` origin allowance from its inline `clientBasedCORS`; the fork keeps its stricter `corsForClient` seam (H11).
- Translation updates for fr-FR, it-IT, nl-NL, pt-BR and ru-RU.

---

## 📦 Upgrade

- Image: `ghcr.io/mitchelljfranklin/mitch-auth:1.25.0` — multi-arch `linux/amd64` + `linux/arm64`
- **No database migrations or configuration changes.**
- Behaviour changes to expect:
  - ProxyAuth domain patterns or client redirect URIs that contain ambiguous encodings (for example `%2f` inside a path) are now rejected; normal encoded characters still work.
  - `POST /api/auth/send_verify_email` returns `400` when the email is already verified.
  - Non-root deployments can use `user: 1000:1000` with writable mounted `config`/`db` directories.

---

## ✅ Verification

`tsc` / `eslint` clean; `dpdm` circular check and esbuild bundle pass; `fork:check` (27 seams + 39 divergences); production Angular AOT build; `test:integration` (`ldap-guard`, `totp`, `ldap-sync`, `url`) all pass; runtime smoke test with the embedded LDAP server (18/18); CodeQL re-analysis 0 results with both alerts fixed; fork CI and CodeQL green.

---

**Full changelog:** [CHANGELOG.md](https://github.com/mitchelljfranklin/mitch-auth/blob/mitch-auth/CHANGELOG.md)
