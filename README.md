# 会话态势（dsh-session-board）

DeepSeek Harness 插件。两块东西：

1. **常驻工作协议**——每轮都注入系统提示，约束 Agent：
   - 收到需求先用专业化语言复述目标、范围、验收标准，再请你确认；**即使处于全权限/免审批模式也一样**（免审批只管工具授权，不等于你同意了方案）；
   - 确认后先用 `todo_write` 列出有序清单，逐项执行、完成一项立刻打勾；
   - 动手前先检索是否已有现成插件/技能/库，并汇报检索结论。
2. **右侧栏「会话态势」面板**——按分支展示所有对话、运行状态，以及每个对话的任务进度：**单击**展开该对话的三分状态任务（进行中 / 未完成 / 已完成），**双击**跳转到该对话。
   子对话（分叉、`Side:` 侧线程、子代理）会**缩进挂在父对话下面**，以灰色小字 + `↳` 标记呈现，不再与父对话并列；父对话被过滤（空白/已归档）时，子项回到一级，不会出现没有父行的悬空缩进。
   侧线程的标题是 `dsh-better-sidebar` 写死的占位符 `Side: New thread`，面板会把它替换成**该会话首条真实用户消息**（自动跳过后台注入的上下文与侧线程边界提示），原占位标题保留在悬停提示里。

任务进度由 `todoBoard` 会话投影折叠 `todo/write` 事件得到，随会话列表摘要一起下发，所以**没打开过的会话也能显示进度**，不需要逐个 retain。

本仓库另一个目录 [`dsh-confirm-and-track/`](dsh-confirm-and-track/) 是同一套工作流的独立技能，**与本插件相互独立、二选一即可**：插件自带协议段，装了插件就不必再装那个技能。

## 安装

### 前置条件

- DSH 已安装并运行，当前 profile 能装 bundle。
- `pnpm` 在 `PATH` 上：插件管理器安装本地目录时会调用它。
- 规格必须是**绝对路径**。裸相对路径会被当成 npm 包名去仓库里找，从而报"找不到包"。

### 步骤

```bash
git clone -b plugin/session-board git@github.com:gracilaria-none/dsh-plugin.git
```

克隆后记下 `dsh-session-board` 目录的绝对路径，例如：

- Linux / macOS：`/home/you/dsh-plugin/dsh-session-board`
- Windows：`C:\Users\you\dsh-plugin\dsh-session-board`

**方式 A（验证过）**：在 DSH 里对 Agent 说

> 把 `/home/you/dsh-plugin/dsh-session-board` 作为 bundle 安装

它内部调用插件管理器的本地目录安装，成功时回报 `application: applied`。

**方式 B**：设置 → 插件 → 安装输入框，粘贴同一个绝对路径。

两种方式都是把该目录链接进当前 profile。仓库更新后**重新安装一次**即可升级（链接指向本地目录，会加载新代码；Host 半的改动需重启 DSH）。

### 安装后

1. **刷新页面一次**。客户端半由浏览器加载，不刷新不会注册任何界面元素——这也是"装了却看不到"最常见的原因。
2. **点左下角、设置齿轮旁边的「会话态势」按钮**。它常驻在侧边栏底部，点一下会自动展开右侧栏并切到该面板，不管右栏当前停在哪个标签页。
3. 也可以走引导（Guide）页：展开右侧栏 → 引导页 → 点「会话态势」胶囊。
4. 确认面板顶部出现「运行中 N · M 个对话」，每行右侧有 `已完成/总数`。

系统提示是否生效，可以直接问 Agent：

> 你现在的工作协议第 1 条是什么？

它应当复述"先复述需求并请用户确认，即使免审批也一样"。

### 卸载

设置 → 插件 → 找到「会话态势」→ 停用或移除；也可以让 Agent 移除该 bundle。移除后工作协议段与右侧栏标签页同时消失。

## 调参

改完源码重新安装即可：

| 位置 | 含义 |
| --- | --- |
| `dsh-session-board/index.js` 的 `PROTOCOL` | 注入系统提示的协议正文 |
| `dsh-session-board/index.js` 的 `MAX_ITEMS` / `MAX_CONTENT` | 每个会话摘要最多带多少条任务、单条截断长度 |
| `dsh-session-board/index.js` 的 `SECTION_ORDER` | 该段提示在系统提示中的排序 |
| `dsh-session-board/client.js` 的 `GROUPS` | 三分状态的分组与顺序 |
| `dsh-session-board/client.js` 的 `createLauncher` | 左下角唤出按钮的样式与行为 |

## 已知限制

- 面板只显示**有任务清单**的对话进度；没调用过 `todo_write` 的对话只显示标题与运行状态。
- 空白会话与已归档会话不出现在面板里。
- 客户端插件更新后必须刷新页面；Host 半的改动需要重启 DSH 才会重新加载。
- 单条任务超过 `MAX_CONTENT` 会被截断；超过 `MAX_ITEMS` 的条目不计入摘要条目（但仍计入 `总数`）。
- 面板的视觉呈现尚未在真实浏览器中截图验证；逻辑层已用桩环境跑过渲染、分支缩进、单击/双击与过滤行为。

## Windows

可用，前置条件与 PowerShell 步骤见 [WINDOWS.md](WINDOWS.md)。

## 许可

[MIT](LICENSE)
