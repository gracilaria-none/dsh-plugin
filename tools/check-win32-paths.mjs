#!/usr/bin/env node
/**
 * Windows compatibility check for the bundles in this repository.
 *
 * The plugins here are plain ESM plus browser React: no native modules, no
 * build step, no shell-out, no filesystem paths. The parts that could still
 * differ on Windows are the install-spec parsing the Harness performs, the
 * slash convention `exports` requires, and line endings. This script checks
 * those with `node:path`'s `win32` implementation, so it gives the same verdict
 * whether you run it on Windows, macOS, or Linux.
 *
 * Usage: node tools/check-win32-paths.mjs
 * Exit code 0 means every check passed; 1 means at least one failed.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLES = ['dsh-session-board', 'dsh-confirm-and-track']

const results = []
const check = (name, fn) => {
  try {
    const note = fn()
    results.push({ name, ok: true, note: note || '' })
  } catch (error) {
    results.push({ name, ok: false, note: error.message })
  }
}

/** Every regular file below `dir`, as paths relative to it. */
function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, base, out)
    else out.push(full.slice(base.length + 1))
  }
  return out
}

/** Read one bundle's manifest. */
const manifest = (bundle) => JSON.parse(readFileSync(join(ROOT, bundle, 'package.json'), 'utf8'))

// 1. Manifests declare ESM, a bundle patch, and POSIX-style subpath keys.
check('manifests use forward slashes and ESM fields', () => {
  const notes = []
  for (const bundle of BUNDLES) {
    const pkg = manifest(bundle)
    if (pkg.type !== 'module') throw new Error(`${bundle}: type must be "module"`)
    if (!pkg.dsh?.bundle?.patch) throw new Error(`${bundle}: missing dsh.bundle.patch`)
    for (const [key, value] of Object.entries(pkg.exports ?? {})) {
      if (key.includes('\\') || String(value).includes('\\')) {
        throw new Error(`${bundle}: exports entry "${key}" uses a backslash`)
      }
    }
    for (const entry of pkg.files ?? []) {
      if (entry.includes('\\')) throw new Error(`${bundle}: files entry "${entry}" uses a backslash`)
    }
    const deps = Object.keys(pkg.dependencies ?? {})
    if (deps.length > 0) throw new Error(`${bundle}: runtime dependencies present (${deps.join(', ')})`)
    notes.push(`${bundle}@${pkg.version}`)
  }
  return notes.join(', ')
})

// 2. Install-spec parsing, under Windows path semantics.
check('install specs resolve under win32 path rules', () => {
  /** Mirrors the Harness: an absolute path or a file:/link: spec, else a registry spec. */
  const classify = (raw) => {
    const spec = raw.trim()
    if (spec === '') throw new Error('empty spec')
    const path = spec.replace(/^(?:file|link):/, '')
    if (path !== spec || win32.isAbsolute(path)) {
      if (!win32.isAbsolute(path)) throw new Error('a local path must be absolute')
      return /\.(?:tgz|tar\.gz)$/i.test(path) ? 'tarball' : 'path'
    }
    return 'spec'
  }
  const cases = [
    ['C:\\Users\\me\\dsh-plugin\\dsh-session-board', 'path'],
    ['C:/Users/me/dsh-plugin/dsh-session-board', 'path'],
    ['file:C:\\Users\\me\\dsh-plugin\\dsh-session-board', 'path'],
    ['link:C:/Users/me/dsh-plugin/dsh-session-board', 'path'],
    ['\\\\fileserver\\share\\dsh-session-board', 'path'],
    ['C:\\Users\\me\\pkg.tgz', 'tarball'],
    ['dsh-session-board', 'spec'],
  ]
  for (const [input, expected] of cases) {
    const actual = classify(input)
    if (actual !== expected) throw new Error(`${input}: expected ${expected}, got ${actual}`)
  }
  let rejected = false
  try {
    classify('file:.\\dsh-session-board')
  } catch {
    rejected = true
  }
  if (!rejected) throw new Error('a relative path behind file: must be rejected')
  // A bare relative path is not a local install at all: the Harness reads it as a
  // registry spec, which is why the READMEs insist on an absolute path.
  if (classify('.\\dsh-session-board') !== 'spec') throw new Error('a bare relative path must be a registry spec')

  // Home expansion accepts both separators, as the profile manifest writer does.
  const home = /^~(?=$|[\\/])/
  if (!home.test('~/a') || !home.test('~\\a')) throw new Error('"~" expansion misses a separator form')
  return `${cases.length} specs + 1 rejection`
})

// 3. The bundle sources contain no platform-specific or POSIX-only constructs.
check('sources avoid platform-specific APIs', () => {
  const banned = [
    [/process\.platform/g, 'process.platform'],
    [/process\.env/g, 'process.env'],
    [/child_process/g, 'child_process'],
    [/["']\/tmp\//g, 'hard-coded /tmp'],
    [/["']\/home\//g, 'hard-coded /home'],
    [/["']\/usr\//g, 'hard-coded /usr'],
    [/chmod|chown/g, 'POSIX file modes'],
    [/["'](?:sh|bash)["']/g, 'POSIX shell'],
    [/\.node\b/g, 'native addon'],
    [/binding\.gyp/g, 'native build'],
  ]
  let scanned = 0
  for (const bundle of BUNDLES) {
    for (const file of walk(join(ROOT, bundle))) {
      if (!/\.(?:js|json|ya?ml|md)$/.test(file)) continue
      if (file === 'locale' || file.startsWith('locale' + '/')) continue
      const text = readFileSync(join(ROOT, bundle, file), 'utf8')
      scanned += 1
      for (const [pattern, label] of banned) {
        if (pattern.test(text)) throw new Error(`${bundle}/${file}: contains ${label}`)
        pattern.lastIndex = 0
      }
    }
  }
  return `${scanned} files`
})

// 4. Checked-out sources keep LF endings, so Windows editors cannot introduce CRLF drift.
check('sources use LF line endings', () => {
  let scanned = 0
  for (const bundle of BUNDLES) {
    for (const file of walk(join(ROOT, bundle))) {
      if (!/\.(?:js|json|ya?ml|md|svg)$/.test(file)) continue
      const text = readFileSync(join(ROOT, bundle, file), 'utf8')
      if (text.includes('\r\n')) throw new Error(`${bundle}/${file}: CRLF found`)
      scanned += 1
    }
  }
  return `${scanned} files`
})

// 5. Every module parses as ESM without a build step.
check('modules parse as ESM', () => {
  const parsed = []
  for (const bundle of BUNDLES) {
    for (const file of walk(join(ROOT, bundle))) {
      if (!file.endsWith('.js')) continue
      execFileSync(process.execPath, ['--check', join(ROOT, bundle, file)], { stdio: 'pipe' })
      parsed.push(`${bundle}/${file}`)
    }
  }
  return `${parsed.length} modules`
})

for (const { name, ok, note } of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  —  ' + note : ''}`)
}

const failed = results.filter((entry) => !entry.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed on ${process.platform}`)
process.exit(failed === 0 ? 0 : 1)
