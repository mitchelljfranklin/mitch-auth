import type { Entry } from 'ldapts'

process.env.DB_ADAPTER = 'postgres'
process.env.DB_HOST = 'localhost'
process.env.DB_PORT = '5433'
process.env.DB_PASSWORD = 'testpass123'
process.env.DB_USER = 'postgres'
process.env.DB_NAME = 'postgres'
process.env.STORAGE_KEY = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
process.env.APP_URL = 'http://localhost:3000'
process.env.LDAP_SYNC_ADMIN_GROUP_NAME = 'voidadmins'
process.env.LDAP_SYNC_ENABLED = 'true'
process.env.LDAP_SYNC_URL = 'ldap://127.0.0.1:1'
process.env.LDAP_SYNC_BIND_DN = 'cn=sync,dc=voidauth,dc=test'
process.env.LDAP_SYNC_BIND_PASSWORD = 'harness-sync-pass'
process.env.LDAP_SYNC_BASE_DN = 'dc=voidauth,dc=test'
process.env.LDAP_ENABLED = 'true'
process.env.LDAP_PORT = '3891'
process.env.LDAP_BIND_DN = 'cn=admin,dc=voidauth,dc=test'
process.env.LDAP_BIND_PASSWORD = 'harness-bind-pass'

const { assignAdminGroupToAdminLDAPUsers, syncSingleUser, verifyLDAPPassword } = await import('../server/ldap/sync.ts')
const { checkPassword, checkPasswordHash } = await import('../server/db/user.ts')
const { recordPasswordOutcome } = await import('../server/db/passwordAttempt.ts')
const { startLDAPServer } = await import('../server/ldap/server.ts')
const { argon2 } = await import('../server/util/argon2id.ts')
const { db } = await import('../server/db/db.ts')
const appConfig = (await import('../server/util/config.ts')).default

const ZERO = '00000000-0000-0000-0000-000000000000'
const ALICE_DN = 'uid=alice,ou=people,dc=voidauth,dc=test'
const BOB_DN = 'uid=bob,ou=people,dc=voidauth,dc=test'
const SERVICE_DN = 'cn=admin,dc=voidauth,dc=test'
const SERVICE_PASSWORD = 'harness-bind-pass'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (got ${String(actual)}, want ${String(expected)})`)
}

async function createUser(username: string, dn: string): Promise<string> {
  const id = crypto.randomUUID()
  await db().table('user').insert({
    id,
    username,
    passwordHash: '',
    approved: true,
    emailVerified: true,
    mfaRequired: false,
    skipPasskeyPrompt: false,
    ldapSource: 'ldap',
    ldapExternalId: dn,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
  return id
}

async function isAdmin(userId: string): Promise<boolean> {
  const row = (await db().table('user_group').where({ userId }).first()) as { userId: string } | undefined
  return !!row
}

// bootstrap: auth_admins group + an acting admin whose id represents a UI assigner
const adminGroupId = crypto.randomUUID()
await db().table('group').insert({
  id: adminGroupId,
  name: 'auth_admins',
  mfaRequired: false,
  autoAssign: false,
  createdBy: ZERO,
  updatedBy: ZERO,
  createdAt: new Date(),
  updatedAt: new Date(),
})
const uiAdminId = crypto.randomUUID()
await db().table('user').insert({
  id: uiAdminId,
  username: 'ui_admin',
  passwordHash: '',
  approved: true,
  emailVerified: true,
  mfaRequired: false,
  skipPasskeyPrompt: false,
  createdAt: new Date(),
  updatedAt: new Date(),
})

const alice = await createUser('alice', ALICE_DN)
const bob = await createUser('bob', BOB_DN)

// pre-state: alice's membership was sync-granted; bob's was assigned in the UI
async function grant(user: string, creator: string) {
  await db().table('user_group').insert({
    userId: user,
    groupId: adminGroupId,
    createdBy: creator,
    updatedBy: creator,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
}
await grant(alice, ZERO)
await grant(bob, uiAdminId)

const voidadminsGroup: Entry = { dn: 'cn=voidadmins,ou=groups,dc=voidauth,dc=test' }
const aliceEntry: Entry = { dn: ALICE_DN, memberOf: ['cn=voidadmins,ou=groups,dc=voidauth,dc=test'] }
const bobEntry: Entry = { dn: BOB_DN }

// ---- cycle 1: alice in LDAP admin group ----
console.log('--- cycle 1 (alice member) ---')
await assignAdminGroupToAdminLDAPUsers([aliceEntry, bobEntry], [voidadminsGroup])
check('sync-granted admin kept while member', await isAdmin(alice), true)
check('manually assigned admin survives (the fix)', await isAdmin(bob), true)

// ---- cycle 2: alice leaves the LDAP admin group ----
console.log('--- cycle 2 (alice removed) ---')
await assignAdminGroupToAdminLDAPUsers([bobEntry], [voidadminsGroup])
check('sync-granted admin revoked after leaving group', await isAdmin(alice), false)
check('manually assigned admin still survives', await isAdmin(bob), true)

// ---- diagnostics: configured group missing from directory ----
console.log('--- diagnostics: group missing (expect warning above) ---')
await assignAdminGroupToAdminLDAPUsers([bobEntry], [])
check('no memberships changed when group missing', await isAdmin(bob), true)

// ---- diagnostics: group exists but no user lists it in memberOf ----
console.log('--- diagnostics: no memberOf match (expect warning above) ---')
await assignAdminGroupToAdminLDAPUsers([bobEntry], [voidadminsGroup])
check('no memberships changed without memberOf matches', await isAdmin(bob), true)

// ---- new LDAP user provisioning (all NOT NULL user columns populated) ----
console.log('--- new LDAP user provisioning ---')
const carolDN = 'uid=carol,ou=people,dc=voidauth,dc=test'
const carolId = await syncSingleUser({
  dn: carolDN,
  uid: 'carol',
  mail: 'carol@voidauth.test',
  givenName: 'Carol',
  sn: 'Tester',
})
check('new LDAP user created', typeof carolId, 'string')
const carol = carolId
  ? await db().table('user').where({ id: carolId }).first() as
    { skipPasskeyPrompt?: boolean, ldapSource?: string, ldapExternalId?: string } | undefined
  : undefined
check('new LDAP user has skipPasskeyPrompt set', carol?.skipPasskeyPrompt, false)
check('new LDAP user is linked to LDAP', carol?.ldapSource, 'ldap')
check('new LDAP user stores the external DN', carol?.ldapExternalId, carolDN)

// ---- LDAP users ignore local password hashes ----
console.log('--- LDAP local password fallback removed ---')
const daveId = crypto.randomUUID()
await db().table('user').insert({
  id: daveId,
  username: 'dave',
  passwordHash: argon2.hash('local-secret'),
  approved: true,
  emailVerified: true,
  mfaRequired: false,
  skipPasskeyPrompt: false,
  ldapSource: 'ldap',
  ldapExternalId: 'uid=dave,ou=people,dc=voidauth,dc=test',
  createdAt: new Date(),
  updatedAt: new Date(),
})
check('LDAP user local password is ignored', await checkPasswordHash(daveId, 'local-secret'), false)
check('LDAP user behind an unreachable directory is unavailable', await checkPassword(daveId, 'local-secret'), 'unavailable')

// ---- local passwords still classify as ok/invalid ----
console.log('--- local password classification ---')
const erinId = crypto.randomUUID()
await db().table('user').insert({
  id: erinId,
  username: 'erin',
  passwordHash: argon2.hash('local-secret'),
  approved: true,
  emailVerified: true,
  mfaRequired: false,
  skipPasskeyPrompt: false,
  createdAt: new Date(),
  updatedAt: new Date(),
})
check('correct local password verifies as ok', await checkPassword(erinId, 'local-secret'), 'ok')
check('wrong local password verifies as invalid', await checkPassword(erinId, 'wrong-secret'), 'invalid')

// ---- LDAP bind outcome classification (issue #49) ----
console.log('--- LDAP bind outcome classification ---')
check('unreachable directory is unavailable, not invalid', await verifyLDAPPassword(ALICE_DN, 'pw'), 'unavailable')
check('empty password is invalid', await verifyLDAPPassword(ALICE_DN, ''), 'invalid')
check('malformed stored DN is unavailable', await verifyLDAPPassword('not-a-dn', 'pw'), 'unavailable')

const ldapServer = startLDAPServer()
if (!ldapServer) throw new Error('LDAP server failed to start')
if (!ldapServer.listening) {
  await new Promise<void>((resolve, reject) => {
    ldapServer.once('listening', resolve)
    ldapServer.once('error', reject)
  })
}

appConfig.LDAP_SYNC_URL = `ldap://127.0.0.1:${String(appConfig.LDAP_PORT)}`
try {
  check('directory rejection is invalid', await verifyLDAPPassword(SERVICE_DN, 'wrong-pass'), 'invalid')
  check('directory acceptance is ok', await verifyLDAPPassword(SERVICE_DN, SERVICE_PASSWORD), 'ok')
} finally {
  appConfig.LDAP_SYNC_URL = 'ldap://127.0.0.1:1'
  ldapServer.close()
}

// ---- outages never count toward the password lockout ----
console.log('--- lockout records credential rejections only ---')
async function failedAttempts(userId: string) {
  const rows = await db().table('password_failed_attempt').where({ userId })
  return rows.length
}
await recordPasswordOutcome(alice, 'unavailable')
check('outage writes no failed attempt', await failedAttempts(alice), 0)
await recordPasswordOutcome(alice, 'ok')
check('success writes no failed attempt', await failedAttempts(alice), 0)
await recordPasswordOutcome(alice, 'invalid')
check('rejected credentials write a failed attempt', await failedAttempts(alice), 1)

await db().destroy()
console.log(failures === 0 ? 'ALL PASS' : `${String(failures)} FAILURES`)
process.exit(failures === 0 ? 0 : 1)
