/**
 * Host half of the DSH cookie cleaner.
 *
 * The DSH Web UI authenticates every browser with an `dsh-auth-*` cookie signed
 * by the `client-connection/browser-session` credential record. DSH has no
 * logout operation, so the only way to revoke cookies is to replace that
 * signing secret. This plugin replaces it on a fixed cadence.
 *
 * Cookie revocation is two-phase so a running page is not broken mid-session:
 *   1. on schedule, a new secret is persisted (old cookies are now worthless
 *      on the next process start);
 *   2. the connected browser polls `/api/cookie-cleaner.status`; when it sees
 *      the pending rotation it calls `/api/cookie-cleaner.apply`, receives a
 *      fresh cookie for its own authority, and keeps its session.
 * A browser that never renews (another device, another profile) keeps only its
 * old cookie and is refused after the rotation is applied. With no browser
 * connected, the rotation waits for the next process start, which loads the
 * new secret before the launch URL exchanges its token for a fresh cookie.
 *
 * @module @local/dsh-cookie-cleaner
 */
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Stable Cordis plugin name. */
export const name = 'cookie-cleaner'

/** Services this plugin needs before it can revoke or renew browser cookies. */
export const inject = ['connection', 'credentials']

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const DEFAULT_INTERVAL_DAYS = 7
const DEFAULT_CHECK_INTERVAL_MINUTES = 15

/** Owner record shared with `@deepseek-ai/dsh-client-connection`. */
const CREDENTIAL_KEY = 'client-connection/browser-session'
const COOKIE_PREFIX = 'dsh-auth-'
const COOKIE_VERSION = 1
const STATUS_PATH = '/api/cookie-cleaner.status'
const APPLY_PATH = '/api/cookie-cleaner.apply'

const HOME_DIR = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
const STATE_FILE = join(HOME_DIR, 'cookie-cleaner', 'state.json')

/**
 * Scheduled cleanup state. Only timestamps live here; the signing secret stays
 * in the credential store.
 * @typedef {{ lastCleanupAt: number, appliedAt: number }} CleanupState
 */

/**
 * Resolve one numeric option, clamping it into a usable range.
 * @param {unknown} value - raw config value.
 * @param {number} fallback - value used when the raw value is not a number.
 * @param {number} min - inclusive lower bound.
 * @param {number} max - inclusive upper bound.
 * @returns {number} resolved option.
 */
function readNumber(value, fallback, min, max) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

/**
 * Read the row config without requiring a Schemastery schema, so the bundle
 * stays dependency-free and installable by linking a workspace directory.
 * @param {unknown} config - raw Loader row config.
 * @returns {{ enabled: boolean, intervalDays: number, checkIntervalMinutes: number }} resolved options.
 */
function resolveOptions(config) {
  const source = config !== null && typeof config === 'object' ? config : {}
  return {
    enabled: source.enabled !== false,
    intervalDays: readNumber(source.intervalDays, DEFAULT_INTERVAL_DAYS, 1, 365),
    checkIntervalMinutes: readNumber(source.checkIntervalMinutes, DEFAULT_CHECK_INTERVAL_MINUTES, 1, 1440),
  }
}

/**
 * Read persisted cleanup state. A missing or malformed file reads as never
 * cleaned, which the caller turns into "start counting from now".
 * @returns {Promise<CleanupState>} persisted state or its default.
 */
async function readState() {
  try {
    const parsed = JSON.parse(await readFile(STATE_FILE, 'utf8'))
    return {
      lastCleanupAt: Number.isFinite(parsed?.lastCleanupAt) ? parsed.lastCleanupAt : 0,
      appliedAt: Number.isFinite(parsed?.appliedAt) ? parsed.appliedAt : 0,
    }
  } catch {
    return { lastCleanupAt: 0, appliedAt: 0 }
  }
}

/**
 * Persist cleanup state atomically so a crash cannot leave a half-written file.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context for logging.
 * @param {CleanupState} state - state to persist.
 * @returns {Promise<void>} settles after the rename.
 */
async function writeState(ctx, state) {
  try {
    await mkdir(dirname(STATE_FILE), { recursive: true })
    const temporary = `${STATE_FILE}.${process.pid}.tmp`
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    await rename(temporary, STATE_FILE)
  } catch (error) {
    ctx.logger.warn('cookie-cleaner: could not persist cleanup state: %s', messageOf(error))
  }
}

/**
 * Read the browser-session signing secret from the credential store.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {Promise<string | undefined>} base64url secret when the record is valid.
 */
async function readSecret(ctx) {
  try {
    const record = await ctx.credentials.readRecord(CREDENTIAL_KEY)
    if (record?.kind !== 'grant' || record.payload === null || typeof record.payload !== 'object') return undefined
    const secret = record.payload.secret
    return typeof secret === 'string' && secret.length > 0 ? secret : undefined
  } catch {
    return undefined
  }
}

/**
 * The live BrowserAuth instance. Its `secret` and `maxAgeMilliseconds` fields
 * are runtime state rather than public methods; missing or renamed fields
 * degrade to "persist only, apply on next start" instead of throwing.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {any} BrowserAuth, or undefined when the carrier is absent.
 */
function browserAuth(ctx) {
  const connection = ctx.get('connection')
  const auth = connection?.browserAuth
  return auth !== null && typeof auth === 'object' ? auth : undefined
}

/**
 * Whether the listening Web carrier serves TLS, which decides the cookie's
 * `Secure` attribute and its authority spelling.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {boolean} true for an HTTPS listener.
 */
function listenerSecure(ctx) {
  const server = ctx.get('webServer')
  if (typeof server?.protocol === 'string') return server.protocol === 'https:'
  try {
    return new URL(server?.getOrigin?.() ?? '').protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Resolve the authority when a request carries no `Host` header.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {string | undefined} host[:port].
 */
function hostFromOrigin(ctx) {
  try {
    return new URL(ctx.get('webServer').getOrigin()).host
  } catch {
    return undefined
  }
}

/**
 * Whether the live secret differs from the persisted one. The difference is
 * the pending-rotation signal, so it survives a plugin reload without a
 * separate flag that could go stale.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @returns {Promise<boolean>} true when a persisted rotation has not been activated.
 */
async function computePending(ctx) {
  const auth = browserAuth(ctx)
  const secret = await readSecret(ctx)
  if (auth?.secret === undefined || secret === undefined) return false
  try {
    return !Buffer.from(auth.secret).equals(Buffer.from(secret, 'base64url'))
  } catch {
    return false
  }
}

/**
 * Mint a browser cookie in the exact format `dsh-client-connection` verifies:
 * v1 payload, HMAC-SHA256 over the base64url body, authority-bound name.
 * @param {object} input - cookie inputs.
 * @param {Buffer} input.secret - 32-byte signing secret.
 * @param {string} input.host - request authority, host[:port].
 * @param {boolean} input.secure - whether the listener serves TLS.
 * @param {number} input.maxAgeMs - absolute cookie lifetime.
 * @returns {string | undefined} `Set-Cookie` value, or undefined for a bad authority.
 */
function mintCookie({ secret, host, secure, maxAgeMs }) {
  let authority
  try {
    authority = secure ? new URL(`https://${host}`).origin : new URL(`http://${host}`).host
  } catch {
    return undefined
  }
  const issuedAt = Date.now()
  const expiresAt = issuedAt + maxAgeMs
  const body = Buffer.from(JSON.stringify({
    version: COOKIE_VERSION,
    authority,
    issuedAt,
    expiresAt,
  }), 'utf8').toString('base64url')
  const signature = createHmac('sha256', secret).update(body).digest('base64url')
  const cookieName = COOKIE_PREFIX + createHash('sha256').update(authority).digest('base64url')
  const attributes = `${cookieName}=v${COOKIE_VERSION}.${body}.${signature}; Max-Age=${Math.floor(maxAgeMs / 1000)}; Path=/; Expires=${new Date(expiresAt).toUTCString()}; HttpOnly; SameSite=Strict`
  return secure ? `${attributes}; Secure` : attributes
}

/**
 * Turn a value into a loggable message.
 * @param {unknown} error - thrown value.
 * @returns {string} message.
 */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * @param {number} timestamp - epoch milliseconds or 0.
 * @returns {string | null} ISO timestamp, or null when unset.
 */
function isoTimestamp(timestamp) {
  return Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toISOString() : null
}

/**
 * Host plugin body: register the two authenticated routes, compute the initial
 * pending state, and start the schedule that rotates the signing secret.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {unknown} config - row config (plain object; no schema).
 * @returns {Promise<void>} settles after initial state is resolved.
 */
export async function apply(ctx, config) {
  const options = resolveOptions(config)
  let state = await readState()
  if (state.lastCleanupAt <= 0) {
    state = { ...state, lastCleanupAt: Date.now() }
    await writeState(ctx, state)
  }

  let pending = await computePending(ctx)

  /** @returns {Response} current schedule and rotation status. */
  const status = () => Response.json({
    ok: true,
    enabled: options.enabled,
    intervalDays: options.intervalDays,
    lastCleanupAt: isoTimestamp(state.lastCleanupAt),
    nextCleanupAt: isoTimestamp(state.lastCleanupAt + options.intervalDays * DAY_MS),
    lastAppliedAt: isoTimestamp(state.appliedAt),
    pendingApply: pending,
  }, { headers: { 'cache-control': 'no-store' } })

  /**
   * Renew the calling browser's cookie and activate the pending secret. The
   * cookie is minted before the in-memory secret changes, so a failure here
   * leaves the current session untouched.
   * @param {Request} request - authenticated browser request.
   * @returns {Promise<Response>} 204 with the fresh cookie, or an error status.
   */
  const renew = async (request) => {
    if (!pending) return Response.json({ ok: true, pendingApply: false }, { headers: { 'cache-control': 'no-store' } })
    const auth = browserAuth(ctx)
    const maxAgeMs = auth?.maxAgeMilliseconds
    if (auth === undefined || !Number.isSafeInteger(maxAgeMs) || maxAgeMs <= 0) {
      return Response.json({ ok: false, error: 'browser-auth-unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
    const host = request.headers.get('host') ?? hostFromOrigin(ctx)
    if (host === undefined) {
      return Response.json({ ok: false, error: 'authority-unavailable' }, { status: 400, headers: { 'cache-control': 'no-store' } })
    }
    const secret = await readSecret(ctx)
    if (secret === undefined) {
      return Response.json({ ok: false, error: 'credential-missing' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
    const secretBuffer = Buffer.from(secret, 'base64url')
    const cookie = mintCookie({
      secret: secretBuffer,
      host,
      secure: listenerSecure(ctx),
      maxAgeMs,
    })
    if (cookie === undefined) {
      return Response.json({ ok: false, error: 'cookie-mint-failed' }, { status: 500, headers: { 'cache-control': 'no-store' } })
    }

    auth.secret = secretBuffer
    pending = false
    state = { ...state, appliedAt: Date.now() }
    await writeState(ctx, state)
    ctx.logger.info('cookie-cleaner: rotated the browser-session secret and renewed the requesting browser')
    return new Response(null, {
      status: 204,
      headers: {
        'cache-control': 'no-store',
        'set-cookie': cookie,
      },
    })
  }

  ctx.effect(
    () => ctx.connection.fetch.register({
      path: STATUS_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: () => Promise.resolve(status()),
    }),
    'cookie-cleaner: status route',
  )

  ctx.effect(
    () => ctx.connection.fetch.register({
      path: APPLY_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: renew,
    }),
    'cookie-cleaner: apply route',
  )

  /**
   * Persist the next secret. Old cookies stay valid for the current process
   * until the rotation is activated, so this step alone never interrupts a
   * running page.
   * @returns {Promise<boolean>} whether a rotation was persisted.
   */
  const rotate = async () => {
    if (pending) return false
    const now = Date.now()
    if (now < state.lastCleanupAt + options.intervalDays * DAY_MS) return false
    const secret = randomBytes(32).toString('base64url')
    await ctx.credentials.modifyRecord(CREDENTIAL_KEY, async () => ({
      kind: 'grant',
      payload: { version: 1, secret },
    }))
    pending = true
    state = { ...state, lastCleanupAt: now }
    await writeState(ctx, state)
    ctx.logger.info('cookie-cleaner: rotated the browser-session secret; old browser cookies are now stale')
    return true
  }

  /**
   * Scheduled check. A 15-minute cadence tolerates sleep, clock changes, and
   * long-running sessions better than one week-long timer. The rotation is
   * persisted only; a connected browser activates it through the apply route,
   * and an offline deployment activates it at its next process start.
   * @returns {Promise<void>} settles after the check.
   */
  const tick = async () => {
    if (!options.enabled || pending) return
    await rotate()
  }

  ctx.effect(() => {
    let stopped = false
    const run = () => {
      if (stopped) return
      void tick().catch((error) => {
        ctx.logger.warn('cookie-cleaner: scheduled check failed: %s', messageOf(error))
      })
    }
    const first = setTimeout(run, 2_000)
    const timer = setInterval(run, options.checkIntervalMinutes * MINUTE_MS)
    return () => {
      stopped = true
      clearTimeout(first)
      clearInterval(timer)
    }
  }, 'cookie-cleaner: schedule')

  ctx.logger.info(
    'cookie-cleaner: loaded; interval=%d day(s), check=%d minute(s), pending=%s',
    options.intervalDays,
    options.checkIntervalMinutes,
    String(pending),
  )
}
