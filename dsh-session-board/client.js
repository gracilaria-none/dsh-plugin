/**
 * Client half of `@local/session-board`.
 *
 * Registers one right-sidebar tab type ("Session board") and its body. The body
 * reads the Session list snapshot the host already streams to the page, so it
 * needs no extra request:
 *
 * - branch shape from each row's `parentId` (indent depth, same rule the host
 *   lineage helper uses),
 * - live state from each row's `running` flag,
 * - task progress from the `todoBoard` projection this bundle's host half
 *   registers (`summary` carried, so cold rows have it too).
 *
 * Single click expands a conversation's tasks; double click opens it.
 */

window.__ModuleLoader__.load({
  id: '@local/session-board',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'session-board'
    const TAB_ID = '@local/session-board'
    const TAB_KIND = 'session-board'

    /** Copy, keyed by the two locales the shell ships. */
    const DICTS = {
      en: {
        tabTitle: 'Session board',
        guideTitle: 'Session board',
        guideDescription:
          'Branches, running conversations, and each conversation\u2019s task progress.',
        running: 'running',
        conversations: 'conversations',
        current: 'current',
        empty: 'No conversations yet.',
        noTasks: 'This conversation has no task list yet.',
        inProgress: 'In progress',
        pending: 'Not started',
        completed: 'Done',
        hint: 'Click a row to show its tasks \u00b7 double-click to open it',
        done: 'done',
        footerLabel: 'Session board',
        cannotOpen: 'Cannot open this conversation:',
      },
      zh: {
        tabTitle: '会话态势',
        guideTitle: '会话态势',
        guideDescription: '按分支展示全部对话、运行状态，以及每个对话的任务进度。',
        running: '运行中',
        conversations: '个对话',
        current: '当前',
        empty: '还没有对话。',
        noTasks: '这个对话还没有任务清单。',
        inProgress: '进行中',
        pending: '未完成',
        completed: '已完成',
        hint: '单击展开任务 · 双击跳转到该对话',
        done: '已完成',
        footerLabel: '会话态势',
        cannotOpen: '打不开这个对话：',
      },
    }

    /** Placeholder title `dsh-better-sidebar` pins on a side thread. */
    const SIDE_PREFIX = 'Side: '

    /** Status groups, in reading order: what happens now, what is left, what is done. */
    const GROUPS = [
      { status: 'in_progress', key: 'inProgress', mark: '\u25cf', tone: 'var(--dsw-alias-brand-primary)' },
      { status: 'pending', key: 'pending', mark: '\u25cb', tone: 'var(--dsw-alias-label-secondary)' },
      { status: 'completed', key: 'completed', mark: '\u2713', tone: 'var(--dsw-alias-state-success-primary)' },
    ]

    const CSS = `
.sb-root{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary)}
.sb-head{display:flex;align-items:center;gap:10px;flex:none;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.sb-pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.sb-pill-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-brand-primary);animation:sb-pulse 1.4s ease-in-out infinite}
.sb-pill-dot.is-idle{background:var(--dsw-alias-state-idle-primary);animation:none}
@keyframes sb-pulse{0%,100%{opacity:1}50%{opacity:.2}}
.sb-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:6px 6px 12px}
.sb-row{display:flex;align-items:center;gap:6px;width:100%;box-sizing:border-box;border:0;background:transparent;text-align:left;padding:7px 8px;border-radius:6px;cursor:pointer;color:inherit;font:inherit}
.sb-row:hover{background:var(--dsw-alias-bg-layer-2)}
.sb-row:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px}
.sb-row.is-current{background:var(--dsw-alias-bg-layer-2)}
.sb-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);flex:none}
.sb-dot.is-running{background:var(--dsw-alias-brand-primary);animation:sb-pulse 1.4s ease-in-out infinite}
.sb-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px}
.sb-branch{flex:none;width:12px;text-align:center;font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary);opacity:.75}
.sb-branch.is-running{color:var(--dsw-alias-brand-primary);opacity:1}
.sb-row.is-child{padding-top:5px;padding-bottom:5px}
.sb-row.is-child .sb-title{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.sb-row.is-child:hover .sb-title{color:var(--dsw-alias-label-primary)}
.sb-count{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.sb-count.is-done{color:var(--dsw-alias-state-success-primary)}
.sb-caret{flex:none;width:10px;height:10px;color:var(--dsw-alias-label-secondary);transition:transform .12s ease}
.sb-caret.is-open{transform:rotate(90deg)}
.sb-tasks{padding:1px 8px 8px}
.sb-group{margin:6px 0 3px;font-size:10.5px;letter-spacing:.04em;color:var(--dsw-alias-label-secondary)}
.sb-task{display:flex;align-items:flex-start;gap:6px;font-size:12px;line-height:1.5}
.sb-mark{flex:none;width:12px;text-align:center;font-size:11px;line-height:1.5}
.sb-task-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.sb-task.is-completed .sb-task-text{color:var(--dsw-alias-label-secondary);text-decoration:line-through}
.sb-note{padding:12px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.sb-foot{flex:none;padding:6px 12px 10px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.sb-foot.sb-error{color:var(--dsw-alias-state-error-primary)}
.sb-launch{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.sb-launch:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.sb-launch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px}
.sb-launch.is-rail{padding:0;width:32px;justify-content:center}
`

    /**
     * Read one row's task digest, from the row's summary block first and the
     * shared projection store second.
     * @param byId - Session rows by id.
     * @param projections - shared projection snapshots by Session.
     * @param id - the row's Session.
     * @returns the digest, or undefined before that Session ever listed a todo.
     */
    function projectionOf(byId, projections, id, key) {
      const row = byId[id]
      const summary = row && row.projectionValues
      if (summary !== undefined && summary !== null && summary[key] !== undefined) {
        return summary[key]
      }
      const snapshot = projections ? projections[id] : undefined
      if (snapshot !== undefined && snapshot !== null && snapshot.values !== undefined) {
        return snapshot.values[key]
      }
      return undefined
    }

    /** Placeholder hook used when a host omits an optional selector face. */
    function dormant() {
      return undefined
    }

    /**
     * Build the tab body bound to one client context and translator.
     * @param ctx - client context carrying workspace navigation.
     * @param t - translator bound to this bundle's namespace.
     * @returns the React component registered for the tab.
     */
    function createBoard(ctx, t) {
      return function Board(props) {
        const useSessions = props.useSessions
        const currentId = props.sessionId
        const ids = useSessions(function (state) {
          return state.ids
        })
        const byId = useSessions(function (state) {
          return state.byId
        })
        const projections = useSessions(function (state) {
          return state.projectionsBySession
        })

        const workspaces = props.useWorkspaces || dormant
        const archivedIds = workspaces(function (state) {
          return state && state.archivedSessionIds ? state.archivedSessionIds : undefined
        })

        // The on-screen conversation reads its digest straight from its projection
        // store, which stays authoritative when a list row's summary block omits
        // the key.
        const useProj = props.useProjection || dormant
        const currentBoard = useProj('todoBoard')
        const currentBrief = useProj('brief')

        const [expanded, setExpanded] = React.useState([])
        const [notice, setNotice] = React.useState('')
        const pendingClick = React.useRef(null)

        React.useEffect(
          function clearPending() {
            return function () {
              if (pendingClick.current !== null) {
                clearTimeout(pendingClick.current)
                pendingClick.current = null
              }
            }
          },
          [],
        )

        const rows = React.useMemo(
          function buildRows() {
            const archived =
              Array.isArray(archivedIds) && archivedIds.length > 0
                ? new Set(archivedIds)
                : undefined
            const visible = new Map()
            const list = Array.isArray(ids) ? ids : []
            for (const id of list) {
              const row = byId ? byId[id] : undefined
              if (row === undefined || row === null) continue
              if (row.blank) continue
              if (archived !== undefined && archived.has(id)) continue
              const board =
                id === currentId && currentBoard !== undefined && currentBoard !== null
                  ? currentBoard
                  : projectionOf(byId, projections, id, 'todoBoard')
              const rawTitle = row.displayTitle || row.title || String(id)
              const brief =
                id === currentId && currentBrief !== undefined && currentBrief !== null
                  ? currentBrief
                  : projectionOf(byId, projections, id, 'brief')
              const digest =
                rawTitle.startsWith(SIDE_PREFIX) &&
                brief !== undefined &&
                brief !== null &&
                typeof brief.text === 'string' &&
                brief.text !== ''
                  ? brief.text
                  : ''
              visible.set(id, {
                id,
                title: digest !== '' ? digest : rawTitle,
                hint: digest !== '' ? rawTitle + ' \u2014 ' + digest : rawTitle,
                running: row.running === true,
                parentId: row.parentId,
                board,
              })
            }
            // Nest every child under its parent. A row whose parent is filtered
            // out of this list becomes a root, so a filtered ancestor cannot push
            // a conversation to a phantom indentation level.
            const children = new Map()
            const roots = []
            for (const row of visible.values()) {
              if (row.parentId !== undefined && visible.has(row.parentId)) {
                const bucket = children.get(row.parentId)
                if (bucket === undefined) children.set(row.parentId, [row])
                else bucket.push(row)
              } else {
                roots.push(row)
              }
            }
            const ordered = []
            const placed = new Set()
            const emit = function (row, depth) {
              if (placed.has(row.id)) return
              placed.add(row.id)
              ordered.push({ ...row, depth })
              const kids = children.get(row.id)
              if (kids !== undefined) for (const kid of kids) emit(kid, depth + 1)
            }
            for (const root of roots) emit(root, 0)
            for (const row of visible.values()) if (!placed.has(row.id)) emit(row, 0)
            return ordered
          },
          [ids, byId, projections, archivedIds, currentId, currentBoard, currentBrief],
        )

        function toggle(id) {
          setExpanded(function (previous) {
            return previous.indexOf(id) === -1
              ? previous.concat([id])
              : previous.filter(function (entry) {
                  return entry !== id
                })
          })
        }

        function openConversation(id) {
          // `ctx.uiWorkspace` throws through the service proxy when the property
          // is not declared in `inject`; `ctx.get` resolves it regardless.
          const workspace = serviceOf(ctx, 'uiWorkspace')
          if (workspace === undefined || typeof workspace.openSession !== 'function') {
            setNotice(t('cannotOpen') + ' uiWorkspace')
            console.warn('[session-board] uiWorkspace is unavailable')
            return
          }
          try {
            workspace.openSession(id)
            setNotice('')
          } catch (error) {
            const reason = error !== null && error !== undefined && error.message ? error.message : String(error)
            setNotice(t('cannotOpen') + ' ' + reason)
            console.error('[session-board] open conversation failed', error)
          }
        }

        function onClick(id) {
          if (pendingClick.current !== null) {
            clearTimeout(pendingClick.current)
            pendingClick.current = null
            return
          }
          pendingClick.current = window.setTimeout(function () {
            pendingClick.current = null
            toggle(id)
          }, 230)
        }

        function onDoubleClick(id) {
          if (pendingClick.current !== null) {
            clearTimeout(pendingClick.current)
            pendingClick.current = null
          }
          openConversation(id)
        }

        function onKeyDown(event, id) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            toggle(id)
          } else if (event.key === 'o' || event.key === 'O') {
            event.preventDefault()
            openConversation(id)
          }
        }

        const runningCount = rows.reduce(function (total, row) {
          return row.running ? total + 1 : total
        }, 0)

        const head = h(
          'div',
          { className: 'sb-head', key: 'head' },
          h(
            'span',
            { className: 'sb-pill' },
            h('span', {
              className: runningCount > 0 ? 'sb-pill-dot' : 'sb-pill-dot is-idle',
            }),
            String(runningCount).concat(' ').concat(t('running')),
          ),
          h(
            'span',
            { className: 'sb-pill' },
            String(rows.length).concat(' ').concat(t('conversations')),
          ),
        )

        let body
        if (rows.length === 0) {
          body = h('div', { className: 'sb-note', key: 'empty' }, t('empty'))
        } else {
          body = h(
            'div',
            { className: 'sb-scroll', key: 'list' },
            rows.map(function (row) {
              const open = expanded.indexOf(row.id) !== -1
              const total = row.board ? row.board.total : 0
              const completed = row.board ? row.board.completed : 0
              const classes = ['sb-row']
              if (row.id === currentId) classes.push('is-current')
              if (row.depth > 0) classes.push('is-child')

              const caret = h(
                'svg',
                {
                  className: open ? 'sb-caret is-open' : 'sb-caret',
                  viewBox: '0 0 10 10',
                  'aria-hidden': 'true',
                },
                h('path', {
                  d: 'M3 1.5 L7 5 L3 8.5',
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 1.6,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                }),
              )

              const header = h(
                'div',
                {
                  key: 'row',
                  className: classes.join(' '),
                  role: 'button',
                  tabIndex: 0,
                  'aria-expanded': open,
                  title: row.hint,
                  style: { paddingLeft: String(8 + row.depth * 14).concat('px') },
                  onClick: function () {
                    onClick(row.id)
                  },
                  onDoubleClick: function () {
                    onDoubleClick(row.id)
                  },
                  onKeyDown: function (event) {
                    onKeyDown(event, row.id)
                  },
                },
                caret,
                row.depth === 0
                  ? h('span', {
                      className: row.running ? 'sb-dot is-running' : 'sb-dot',
                      'aria-hidden': 'true',
                    })
                  : h(
                      'span',
                      {
                        className: row.running ? 'sb-branch is-running' : 'sb-branch',
                        'aria-hidden': 'true',
                      },
                      '\u21b3',
                    ),
                h('span', { className: 'sb-title' }, row.title),
                total > 0
                  ? h(
                      'span',
                      {
                        className:
                          completed === total ? 'sb-count is-done' : 'sb-count',
                      },
                      String(completed).concat('/').concat(String(total)),
                    )
                  : null,
              )

              if (!open) return h('div', { key: row.id }, header)

              let tasks
              if (!row.board || row.board.items.length === 0) {
                tasks = h('div', { className: 'sb-note', key: 'none' }, t('noTasks'))
              } else {
                const children = []
                for (const group of GROUPS) {
                  const items = row.board.items.filter(function (item) {
                    return item.status === group.status
                  })
                  if (items.length === 0) continue
                  children.push(
                    h(
                      'div',
                      { className: 'sb-group', key: 'g-' + group.status },
                      t(group.key).concat(' \u00b7 ').concat(String(items.length)),
                    ),
                  )
                  for (let index = 0; index < items.length; index += 1) {
                    const item = items[index]
                    children.push(
                      h(
                        'div',
                        {
                          className:
                            item.status === 'completed'
                              ? 'sb-task is-completed'
                              : 'sb-task',
                          key: group.status + '-' + String(index),
                        },
                        h(
                          'span',
                          {
                            className: 'sb-mark',
                            style: { color: group.tone },
                            'aria-hidden': 'true',
                          },
                          group.mark,
                        ),
                        h('span', { className: 'sb-task-text' }, item.content),
                      ),
                    )
                  }
                }
                tasks = h(
                  'div',
                  {
                    className: 'sb-tasks',
                    style: { paddingLeft: String(8 + row.depth * 14 + 22).concat('px') },
                    key: 'tasks',
                  },
                  children,
                )
              }

              return h('div', { key: row.id }, header, tasks)
            }),
          )
        }

        return h(
          'div',
          { className: 'sb-root' },
          h('style', { key: 'css' }, CSS),
          head,
          body,
          h(
            'div',
            { className: notice === '' ? 'sb-foot' : 'sb-foot sb-error', key: 'foot' },
            notice === '' ? t('hint') : notice,
          ),
        )
      }
    }

    /** Small tree glyph used by the guide capsule. */
    function BoardGlyph() {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: 16,
          height: 16,
          fill: 'none',
          'aria-hidden': 'true',
        },
        h('rect', { x: 1, y: 1.5, width: 7, height: 3, rx: 1.5, fill: 'currentColor' }),
        h('rect', { x: 5, y: 6.5, width: 7, height: 3, rx: 1.5, fill: 'currentColor', opacity: 0.7 }),
        h('rect', { x: 5, y: 11.5, width: 7, height: 3, rx: 1.5, fill: 'currentColor', opacity: 0.45 }),
        h('path', { d: 'M4 4.5 V13', stroke: 'currentColor', strokeWidth: 1, opacity: 0.35 }),
      )
    }

    /** Resolve an optional client service without failing when it is absent. */
    function serviceOf(ctx, name) {
      try {
        const value = ctx.get(name)
        if (value !== undefined && value !== null) return value
      } catch (error) {
        /* fall through to the property face */
      }
      try {
        return ctx[name]
      } catch (error) {
        return undefined
      }
    }

    /**
     * Summon the board: expand the right column and focus this tab type.
     * @param ctx - client context carrying the right-bar services.
     * @returns whether a service accepted the request.
     */
    function openBoard(ctx) {
      const bar = serviceOf(ctx, 'sidebarRight')
      if (bar !== undefined && typeof bar.openTab === 'function') {
        try {
          bar.openTab(TAB_KIND)
          return true
        } catch (error) {
          console.warn('[session-board] openTab failed', error)
        }
      }
      const layout = serviceOf(ctx, 'layout')
      if (layout !== undefined && typeof layout.openRightbar === 'function') {
        try {
          layout.openRightbar(true, false)
          return true
        } catch (error) {
          console.warn('[session-board] openRightbar failed', error)
        }
      }
      return false
    }

    /**
     * The sidebar-foot launcher: one click opens the board, whatever tab the
     * column currently shows.
     * @param ctx - client context.
     * @param t - translator bound to this bundle's namespace.
     * @returns the React component registered beside Settings.
     */
    function createLauncher(ctx, t) {
      return function Launcher(props) {
        const wide = props !== undefined && props !== null && props.wide === true
        const label = t('footerLabel')
        return h(
          'button',
          {
            type: 'button',
            className: wide ? 'sb-launch' : 'sb-launch is-rail',
            title: label,
            'aria-label': label,
            onClick: function () {
              openBoard(ctx)
            },
          },
          h(BoardGlyph),
          wide ? h('span', { className: 'sb-launch-text' }, label) : null,
        )
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(function registerEn() {
          return ctx.locale.register(NS, 'en', DICTS.en)
        }, 'session-board: en dictionary')
        ctx.effect(function registerZh() {
          return ctx.locale.register(NS, 'zh', DICTS.zh)
        }, 'session-board: zh dictionary')

        const t = ctx.locale.bind(NS)

        ctx.effect(
          function registerTabType() {
            return ctx.sidebarRightTabs.register({
              id: TAB_ID,
              kind: TAB_KIND,
              title: function () {
                return t('tabTitle')
              },
              guide: [
                {
                  id: 'open',
                  order: 18,
                  title: function () {
                    return t('guideTitle')
                  },
                  description: function () {
                    return t('guideDescription')
                  },
                  icon: BoardGlyph,
                },
              ],
            })
          },
          'session-board: tab type',
        )

        const Board = createBoard(ctx, t)
        ctx.slots.inject('sidebar.right.pane.tab', function registerBody() {
          return ctx.slots.register(
            {
              name: 'sidebar.right.pane.tab',
              key: TAB_ID,
              locale: NS,
            },
            Board,
          )
        })

        const Launcher = createLauncher(ctx, t)
        ctx.slots.inject('sidebar.footer.action', function registerLauncher() {
          return ctx.slots.register(
            {
              name: 'sidebar.footer.action',
              id: TAB_KIND,
              order: 5,
              locale: NS,
              label: function () {
                return t('footerLabel')
              },
            },
            Launcher,
          )
        })
      },
    }
  },
})
