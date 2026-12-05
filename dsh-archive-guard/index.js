/**
 * Host half of `@local/archive-guard`.
 *
 * Enforces one rule on the agent: plugin and skill sources live in ONE archive
 * root, outside the DSH profile, and that root is chosen with the user on the
 * first install. Three pieces, no third-party dependencies:
 *
 *  - a state pointer at `$DSH_HOME/archive-guard.json` holding `{ root, confirmed }`,
 *    written by the agent after it asks the user;
 *  - a system-prompt section that states the current root, whether it is still
 *    unconfirmed, and the consequences of moving it, re-read on every assembly so
 *    an answer takes effect on the next turn without a restart;
 *  - the `unified-archive` skill, whose body is `SKILL.md` beside this file.
 */

import { mkdir, readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Cordis plugin name. */
export const name = 'archive-guard'

/** The prompt registry is required; the skill registry is optional. */
export const inject = ['systemPrompt']

/** Prompt section order: after the working protocol, before skill docs. */
const SECTION_ORDER = 3

/** Archive root used until the user confirms something else. */
export const DEFAULT_ROOT = join(homedir(), 'dsh-archive')

/** Harness home owning the pointer file. */
const HOME_DIR = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')

/** Where the agent records the chosen root and whether the user confirmed it. */
export const STATE_FILE = join(HOME_DIR, 'archive-guard.json')

/** Absolute path of the skill body beside this module. */
const SKILL_FILE = fileURLToPath(new URL('./SKILL.md', import.meta.url))

/**
 * Read the pointer file without throwing.
 * @param text - raw JSON, or undefined when the file does not exist.
 * @returns the parsed state, defaulting to the unconfirmed default root.
 */
function parseState(text) {
  if (typeof text !== 'string') return { root: DEFAULT_ROOT, confirmed: false }
  try {
    const parsed = JSON.parse(text)
    const root = typeof parsed.root === 'string' && parsed.root.trim() !== ''
      ? parsed.root.trim()
      : DEFAULT_ROOT
    return { root, confirmed: parsed.confirmed === true }
  } catch (error) {
    return { root: DEFAULT_ROOT, confirmed: false }
  }
}

/**
 * Current state, read synchronously so the prompt section is always fresh.
 * @returns the effective root and confirmation flag.
 */
export function readState() {
  try {
    return parseState(readFileSync(STATE_FILE, 'utf8'))
  } catch (error) {
    return parseState(undefined)
  }
}

/**
 * The five consequences of moving the root, as prompt-facing lines.
 * @returns the warning block.
 */
function consequences() {
  return [
    '- already-installed bundles keep symlinks to the old path; each must be removed and',
    '  reinstalled from the new root, or DSH fails to load them at startup;',
    '- a root on a partition that is not mounted at boot (external disk, unmounted NTFS)',
    '  makes the plugins silently disappear;',
    '- cross-filesystem roots (NTFS/exFAT) may not support symlinks, so `install_bundle`',
    '  fails or degrades to a copy that stops tracking edits;',
    '- a bare path with spaces, non-ASCII characters, or an existing symlink can break',
    '  pnpm link and patch resolution;',
    '- a root inside a cloud-sync directory can have its symlinks rewritten or removed.',
  ].join('\n')
}

/**
 * The prompt section text for the current state.
 * @param state - effective root and confirmation flag.
 * @returns the markdown block.
 */
export function sectionText(state) {
  const { root, confirmed } = state
  const head = [
    '# Archive: plugin and skill sources',
    '',
    `Archive root: \`${root}\`${confirmed ? '' : '  (NOT yet confirmed with the user)'}`,
    '',
    'Every plugin bundle and every skill source MUST live under that root:',
    `- bundle → \`${root}/plugins/<package-name>/\``,
    `- skill  → \`${root}/skills/<skill-name>/SKILL.md\``,
    '',
    'Install bundles from that absolute path. Never leave sources in `~/Desktop`, `/tmp`,',
    'a scratch clone, or inside the DSH profile.',
  ]
  if (confirmed) {
    return head.concat(['', 'The root is confirmed. Do not ask again unless the user asks to move it.']).join('\n')
  }
  return head.concat([
    '',
    '**The root is not confirmed yet.** Before the first plugin or skill install, call',
    '`ask_user_question`: offer to keep this default or change it, and state the cost of',
    'changing it:',
    consequences(),
    '',
    `Whatever the user answers, write \`${STATE_FILE}\` as`,
    '`{ "root": "<chosen absolute path>", "confirmed": true }` before installing anything.',
    'The next turn picks it up; no restart is needed to read it.',
  ]).join('\n')
}

/**
 * Ensure the archive layout exists.
 * @param root - absolute archive root.
 */
async function ensureLayout(root) {
  await mkdir(join(root, 'plugins'), { recursive: true })
  await mkdir(join(root, 'skills'), { recursive: true })
}

/**
 * Register the prompt section, create the layout, and register the skill.
 * @param ctx - plugin context carrying the prompt and optional skill registries.
 * @returns when the archive layout exists.
 */
export async function apply(ctx) {
  const initial = readState()
  await ensureLayout(initial.root)

  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: 'archive-guard:unified-archive',
        order: SECTION_ORDER,
        // Re-read on every assembly so a confirmation lands on the next turn.
        text: () => sectionText(readState()),
        interpolate: false,
      }),
    'archive-guard: archive section',
  )

  const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined
  if (skills === undefined || skills === null || typeof skills.register !== 'function') return

  const text = await readFile(SKILL_FILE, 'utf8')
  try {
    const listed = await skills.list()
    if (Array.isArray(listed) && listed.some((entry) => entry.name === 'unified-archive')) return
  } catch (error) {
    // A provider that cannot list still gets the registration attempt.
  }

  ctx.effect(
    () =>
      skills.register({
        name: 'unified-archive',
        description:
          'Keep every plugin and skill source in one archive directory outside the system disk, and ask about the root before the first install.',
        whenToUse:
          'Use whenever you install, update, move, or author a DSH plugin bundle or skill, and whenever the user asks where plugin or skill files live.',
        source: 'runtime',
        path: SKILL_FILE,
        content: text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trimStart(),
      }),
    'archive-guard: unified-archive skill',
  )
}
