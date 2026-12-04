/**
 * Client half of the DSH cookie cleaner.
 *
 * The Host persists a new browser-session signing secret when the weekly
 * cleanup is due. This module notices the pending rotation and asks the Host
 * to activate it, which also returns a freshly signed cookie for this browser.
 * The response replaces the cookie in the shared browser jar, so the page keeps
 * its session and other devices are the ones that must sign in again.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-cookie-cleaner',
  factory(require) {
    // Relative URLs follow the page's mount prefix; the Host route is `/api/...`.
    const STATUS_URL = 'api/cookie-cleaner.status'
    const APPLY_URL = 'api/cookie-cleaner.apply'
    const FIRST_DELAY_MS = 8_000
    const POLL_MS = 60_000

    /** Read the Host schedule state; undefined when unauthenticated or offline. */
    async function readStatus() {
      const response = await fetch(STATUS_URL, {
        cache: 'no-store',
        credentials: 'same-origin',
      })
      if (!response.ok) return undefined
      try {
        return await response.json()
      } catch {
        return undefined
      }
    }

    /** Renew this browser's cookie when a rotation is waiting to be activated. */
    async function reconcile() {
      const status = await readStatus()
      if (status === undefined || status.pendingApply !== true) return
      const applied = await fetch(APPLY_URL, {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
      })
      if (!applied.ok) return
      // Confirm the new cookie authenticates before reporting success; a
      // failed confirmation is left to the next poll instead of reloading
      // into a 401 page.
      const confirmed = await readStatus()
      if (confirmed !== undefined) console.info('[cookie-cleaner] browser login cookie renewed')
    }

    return {
      inject: [],
      apply(ctx) {
        ctx.effect(() => {
          let stopped = false
          const run = () => {
            if (stopped) return
            void reconcile().catch(() => {})
          }
          const first = setTimeout(run, FIRST_DELAY_MS)
          const timer = setInterval(run, POLL_MS)
          return () => {
            stopped = true
            clearTimeout(first)
            clearInterval(timer)
          }
        }, 'cookie-cleaner: renewal poll')
      },
    }
  },
})
