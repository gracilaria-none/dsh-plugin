/**
 * Host half of `@local/session-board`.
 *
 * Three contributions:
 *
 * 1. A system-prompt section — the working protocol the user asked for:
 *    restate a request and confirm it before acting (even with full access),
 *    plan first and tick items off one at a time, research existing solutions
 *    before writing anything.
 * 2. The `todoBoard` session projection — a small, summary-carried digest of
 *    the agent's `todo/write` list. Because it does not declare
 *    `wire.summary: false`, every row of the client Session list carries it, so
 *    the sidebar can show each conversation's progress without opening or
 *    retaining that Session.
 *
 * The companion `confirm-and-track` skill ships as its own bundle
 * (`@local/confirm-and-track`) so a profile can install the protocol without the
 * UI, or the UI without the skill.
 */

/** Cordis plugin name. */
export const name = 'session-board'

/** The projection and prompt registries are both required. */
export const inject = ['sessionProjections', 'systemPrompt']

/** Prompt section order: early enough to govern the first tool call of a turn. */
const SECTION_ORDER = 2

/** Projection key owned by this plugin. */
const KEY = 'todoBoard'

/** Upper bound on items carried per Session summary. */
const MAX_ITEMS = 30

/** Upper bound on one item's text, in UTF-16 code units. */
const MAX_CONTENT = 240

/**
 * The runtime only ever calls `.parse` on these schemas, and this bundle must
 * resolve without depending on the profile's own `zod` install; identity
 * validation keeps the fold honest without adding a module-resolution risk.
 */
const permissive = {
  parse: (value) => value,
  safeParse: (value) => ({ success: true, data: value }),
}

/** Marker `dsh-better-sidebar` writes at the head of a side thread's injected first message. */
const SIDE_BOUNDARY = 'Side conversation boundary'

/** Upper bound on the brief, in UTF-16 code units. */
const MAX_BRIEF = 200

/** State before the first qualifying user message. */
const EMPTY_BRIEF = { text: '' }

/**
 * Flatten message content into plain text.
 * @param content - a bare string, or the content-block array of one message.
 * @returns the concatenated text, empty when the message carries none.
 */
function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block === null || typeof block !== 'object') continue
    if (typeof block.text === 'string') parts.push(block.text)
    else if (typeof block.content === 'string') parts.push(block.content)
  }
  return parts.join(' ')
}

/** Collapse whitespace so the brief stays one line. */
function oneLine(text) {
  return text.replace(/\s+/g, ' ').trim()
}

/** State before the first `todo/write`. */
const EMPTY = { items: [], total: 0, completed: 0, inProgress: 0 }

/**
 * Compare two wire item lists by value.
 * @param left - previous items.
 * @param right - next items.
 * @returns whether the lists carry the same content and statuses.
 */
function sameItems(left, right) {
  if (left === right) return true
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index]
    const b = right[index]
    if (a.content !== b.content || a.status !== b.status) return false
  }
  return true
}

/**
 * Fold one `todo/write` snapshot into the digest.
 * @param state - current state.
 * @param todos - the whole replacement list.
 * @returns the next state, or the same reference when nothing changed.
 */
function foldTodos(state, todos) {
  const items = []
  let completed = 0
  let inProgress = 0
  let total = 0
  for (const entry of todos) {
    if (entry === null || typeof entry !== 'object') continue
    if (typeof entry.content !== 'string') continue
    total += 1
    const status =
      entry.status === 'completed'
        ? 'completed'
        : entry.status === 'in_progress'
          ? 'in_progress'
          : 'pending'
    if (status === 'completed') completed += 1
    else if (status === 'in_progress') inProgress += 1
    if (items.length < MAX_ITEMS) {
      items.push({ content: entry.content.slice(0, MAX_CONTENT), status })
    }
  }
  if (
    state.total === total &&
    state.completed === completed &&
    state.inProgress === inProgress &&
    sameItems(state.items, items)
  ) {
    return state
  }
  return { items, total, completed, inProgress }
}

/**
 * The `todoBoard` projection: a compact, summary-visible mirror of the agent's
 * todo list. The state is exactly the wire payload, so `view` returns the state
 * reference and the change feed can compare by identity.
 */
export const todoBoardProjection = {
  key: KEY,
  stateVersion: 1,
  stateSchema: permissive,
  init: () => EMPTY,
  apply: (state, event) => {
    if (event === null || typeof event !== 'object') return state
    if (event.type !== 'todo/write') return state
    const data = event.data
    if (data === null || typeof data !== 'object') return state
    if (!Array.isArray(data.todos)) return state
    return foldTodos(state, data.todos)
  },
  wire: {
    viewSchema: permissive,
    view: (state) => state,
    summary: true,
  },
}

/**
 * The `brief` projection: the first user message that is a real instruction.
 *
 * Injections from the runtime, the side-thread boundary prompt, and every other
 * non-`user` source are skipped, so a Session pinned to a placeholder title still
 * carries one line describing what it was asked to do.
 */
export const briefProjection = {
  key: 'brief',
  stateVersion: 1,
  stateSchema: permissive,
  init: () => EMPTY_BRIEF,
  apply: (state, event) => {
    if (state.text !== '') return state
    if (event === null || typeof event !== 'object') return state
    if (event.type !== 'user/message') return state
    const data = event.data
    if (data === null || typeof data !== 'object') return state
    const source = data.source
    const kind = source !== null && typeof source === 'object' && typeof source.kind === 'string'
      ? source.kind
      : 'user'
    if (kind !== 'user') return state
    const text = oneLine(textOf(data.content))
    if (text === '') return state
    if (text.startsWith(SIDE_BOUNDARY)) return state
    return { text: text.slice(0, MAX_BRIEF) }
  },
  wire: {
    viewSchema: permissive,
    view: (state) => state,
    summary: true,
  },
}

/** The always-on protocol injected into every system prompt assembly. */
const PROTOCOL = `# Working protocol (mandatory, every turn)

1. **Confirm before acting.** When the user states a requirement, first restate it in
   professional language: the goal, scope, acceptance criteria, and any assumption you
   had to make. Then call \`ask_user_question\` and wait for the answer. This holds even
   when the approval policy is "never ask" / full access: that policy governs tool
   approval, not whether the user agreed on what to build. Skip the gate only when the
   user explicitly says no confirmation is needed, or when the turn is a pure answer
   with no side effect.
2. **Plan on screen, tick off one at a time.** Right after confirmation, call
   \`todo_write\` with an ordered list whose items each name a verifiable result. Work
   through them in order, and call \`todo_write\` again with the whole list whenever an
   item changes — mark it \`completed\` the moment it is done, and keep exactly one item
   \`in_progress\`. The list renders as a checklist in the conversation.
3. **Research before writing.** Before implementing anything, search for an existing
   plugin, skill, library, or upstream feature that already solves it (\`web_search\`,
   \`web_fetch\`, or the local profile). State the finding in the reply: reuse it,
   depend on it, or explain why nothing fits and only then write new code.
4. **Close the loop.** Do not present a result while items are still open. If an item
   cannot be finished, say which one and why instead of silently dropping it.`

/**
 * Register the prompt section and the projection unit.
 * @param ctx - plugin context carrying the prompt and projection registries.
 * @returns when the projection unit is registered.
 */
export async function apply(ctx) {
  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: 'session-board:working-protocol',
        order: SECTION_ORDER,
        text: PROTOCOL,
        interpolate: false,
      }),
    'session-board: working protocol section',
  )

  await ctx.sessionProjections.register(todoBoardProjection)
  await ctx.sessionProjections.register(briefProjection)
}
