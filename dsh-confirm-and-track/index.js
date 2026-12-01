/**
 * Host half of `@local/confirm-and-track`.
 *
 * Registers one runtime skill whose body is `SKILL.md` next to this file, so the
 * same file serves both installation routes:
 *
 * - copy it under a scanned skill root (`$DSH_HOME/skills/confirm-and-track/`),
 *   where the filesystem provider reads the frontmatter itself;
 * - install this bundle, where this module reads the file and registers it.
 *
 * Registration is skipped when the name is already owned by another provider, so
 * installing this bundle next to a plugin that registers the same skill cannot
 * fail activation.
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** Cordis plugin name. */
export const name = 'confirm-and-track'

/** The skill registry is optional: a profile that mounts no provider gets nothing. */
export const inject = []

/** Absolute path of the single-source skill body, resolved from this module. */
const SKILL_FILE = fileURLToPath(new URL('./SKILL.md', import.meta.url))

/**
 * Read the three scalar fields this module needs from the frontmatter.
 * The filesystem provider parses the same file with a full YAML reader; this is
 * only enough to register the identical catalog entry from a bundle install.
 * @param text - the whole `SKILL.md`.
 * @returns the frontmatter fields, empty when the file has none.
 */
function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (match === null) return {}
  const fields = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (pair === null) continue
    const value = pair[2].trim()
    if (value !== '') fields[pair[1]] = value
  }
  return fields
}

/**
 * Strip the frontmatter so the registered body matches what the filesystem
 * provider loads from the same file.
 * @param text - the whole `SKILL.md`.
 * @returns the instruction body.
 */
function body(text) {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trimStart()
}

/**
 * Register the skill unless another provider already owns the name.
 * @param ctx - plugin context carrying the optional skill registry.
 * @returns when the registration attempt settles.
 */
export async function apply(ctx) {
  const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined
  if (skills === undefined || skills === null || typeof skills.register !== 'function') return

  const text = await readFile(SKILL_FILE, 'utf8')
  const meta = frontmatter(text)
  const skillName = meta.name || 'confirm-and-track'

  try {
    const listed = await skills.list()
    if (Array.isArray(listed) && listed.some((entry) => entry.name === skillName)) return
  } catch (error) {
    // A provider that cannot list still gets the registration attempt below.
  }

  ctx.effect(
    () =>
      skills.register({
        name: skillName,
        description: meta.description || 'Confirm, plan, research, track.',
        whenToUse: meta.whenToUse,
        source: 'runtime',
        path: SKILL_FILE,
        content: body(text),
      }),
    'confirm-and-track: skill registration',
  )
}
