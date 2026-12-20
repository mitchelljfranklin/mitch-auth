import {
  domainIsWildcardMatch,
  hasAmbiguousUrl,
  hrefIsWildcardMatch,
  isValidWildcardDomain,
  wildcardDomain,
  wildcardRedirect,
} from '../shared/url.ts'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (got ${String(actual)}, want ${String(expected)})`)
}

function checkThrows(name: string, fn: () => unknown, expected: boolean) {
  let threw = false
  try {
    fn()
  } catch {
    threw = true
  }
  check(name, threw, expected)
}

// ---- type guards for repeated HTTP parameters (arrays) ----
console.log('--- non-string input guards ---')
check('hasAmbiguousUrl accepts a clean URL string', hasAmbiguousUrl('https://example.com/path'), false)
check('hasAmbiguousUrl treats an array as ambiguous', hasAmbiguousUrl(['https://example.com/path']), true)
check('hasAmbiguousUrl treats undefined as ambiguous', hasAmbiguousUrl(undefined), true)
check('hasAmbiguousUrl treats a number as ambiguous', hasAmbiguousUrl(123), true)
check(
  'domainIsWildcardMatch rejects an array candidate',
  domainIsWildcardMatch('example.com', ['https://example.com/path'] as unknown as string),
  false,
)
check(
  'hrefIsWildcardMatch rejects an array candidate',
  hrefIsWildcardMatch('https://*.example.com/*', ['https://sub.example.com/x'] as unknown as string),
  false,
)

// ---- raw URL ambiguity checks ----
console.log('--- ambiguous URL detection ---')
check('backslash in raw URL is ambiguous', hasAmbiguousUrl('https://example.com/a\\b'), true)
check('encoded slash is ambiguous', hasAmbiguousUrl('https://example.com/%2fadmin'), true)
check('double-encoded slash is ambiguous', hasAmbiguousUrl('https://example.com/%252fadmin'), true)
check('percent in authority is ambiguous', hasAmbiguousUrl('https://exa%6dple.com/'), true)
check('dot-dot path segment is ambiguous', hasAmbiguousUrl('https://example.com/a/../b'), true)
check('semicolon path segment is ambiguous', hasAmbiguousUrl('https://example.com/a;b'), true)
check('clean URL is not ambiguous', hasAmbiguousUrl('https://example.com/a/b?next=%2Fx#frag'), false)

// ---- wildcard matching ----
console.log('--- wildcard matching ---')
check('wildcard domain matches path', domainIsWildcardMatch('example.com', 'https://example.com/path'), true)
check('wildcard domain path prefix matches', domainIsWildcardMatch('example.com/admin/', 'https://example.com/admin/users'), true)
check('wildcard domain path prefix does not over-match', domainIsWildcardMatch('example.com/admin/', 'https://example.com/other'), false)
check(
  'ambiguous encoded pattern path is rejected',
  domainIsWildcardMatch('example.com/%2fadmin', 'https://example.com/admin'),
  false,
)
check(
  'ambiguous encoded candidate path is rejected',
  domainIsWildcardMatch('example.com/*', 'https://example.com/a%2fb'),
  false,
)
check('encoded normal character pattern matches', domainIsWildcardMatch('example.com/%61dmin', 'https://example.com/admin'), true)
check('href wildcard matches', hrefIsWildcardMatch('https://*.example.com/*', 'https://sub.example.com/x'), true)
check('href wildcard rejects wrong host', hrefIsWildcardMatch('https://*.example.com/*', 'https://example.org/x'), false)
check('href wildcard rejects ambiguous candidate', hrefIsWildcardMatch('https://*.example.com/*', 'https://sub.example.com/a\\b'), false)

// ---- domain / redirect validation ----
console.log('--- domain and redirect validation ---')
check('plain domain is valid', isValidWildcardDomain('example.com'), true)
check('domain with path is valid', isValidWildcardDomain('example.com/admin/'), true)
check('domain with ambiguous encoding is invalid', isValidWildcardDomain('example.com/%2fadmin'), false)
check('domain with malformed encoding is invalid', isValidWildcardDomain('example.com/%'), false)
checkThrows('domain with encoded control character throws', () => wildcardDomain('example.com/%01'), true)
checkThrows('domain with backslash throws', () => wildcardDomain('example.com/a\\b'), true)
checkThrows('redirect with fragment throws', () => wildcardRedirect('https://example.com/cb#frag'), true)
checkThrows('redirect with wildcard protocol throws', () => wildcardRedirect('*://example.com/cb'), true)
check('valid redirect does not throw', typeof wildcardRedirect('https://example.com/cb'), 'object')

console.log(failures === 0 ? 'ALL PASS' : `${String(failures)} FAILURES`)
process.exit(failures === 0 ? 0 : 1)
