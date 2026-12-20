# Integration Harnesses

On-demand integration tests that exercise real fork behavior against a real
database. These exist because the codebase has no unit test suite; they are the
regression net for fork changes across upstream merges (see `FORK.md`).

## Prerequisites

A throwaway Postgres on localhost:5433:

```bash
docker run -d --name voidauth-test-db -p 5433:5432 -e POSTGRES_PASSWORD=testpass123 postgres:18
```

## Run

From the repo root (both scripts create and clean up their own fixtures):

```bash
npm run test:totp        # TOTP enrollment/replay semantics (server/db/totp.ts)
npm run test:ldap-sync   # LDAP sync admin-group provenance + diagnostics (server/ldap/sync.ts)
npm run test:url         # URL ambiguity, wildcard matching and non-string input guards (shared/url.ts)
```

Each script exits 0 only when all assertions pass. Tear the database down when done:

```bash
docker rm -f voidauth-test-db
```

## What they cover

- **totp-harness**: enrollment confirm accepts the current code without consuming a
  timestep; immediate same-window login accepted; replay after a real login rejected;
  next-window codes accepted; previous-window codes rejected; one-window-old code
  accepted on first use (clock-skew tolerance).
- **admin-sync-harness**: sync-granted `auth_admins` membership survives while the
  user is in the configured LDAP admin group and is revoked when they leave it;
  manually assigned memberships are never touched; both `LDAP_SYNC_ADMIN_GROUP_NAME`
  diagnostics (group missing from directory; no `memberOf` match) fire; new LDAP
  users are provisioned with `skipPasskeyPrompt`/provenance columns; LDAP users
  ignore local password hashes; LDAP bind outcomes are tri-state (`ok`/`invalid`/
  `unavailable`), with a real bind against the embedded LDAP server for the
  credential cases and an unreachable URL for the outage case; only rejected
  credentials write a `password_failed_attempt` row (issue #49).
- **url-harness**: `hasAmbiguousUrl`/`hasAmbiguousRawUrl` reject non-string input
  (arrays, undefined, numbers) and detect backslashes, encoded/double-encoded
  slashes, percent-encoded authorities, dot segments and semicolons; wildcard
  domain/href matching handles path normalization and rejects ambiguous encoded
  paths; domain and redirect validators reject malformed, control-character and
  ambiguous input.

These import real server modules (database layer, crypto, LDAP sync logic), so they
catch wiring and SQL regressions that type checking cannot.
