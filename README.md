# 确认并跟踪（confirm-and-track）

一个 DSH 技能。它把三件事写成一体的工作流：

1. **先复述再确认**——收到需求，先用专业化语言写清目标、范围、验收标准、以及你替用户补的假设，再用 `ask_user_question` 请用户确认。全权限 / 免审批模式**不取消**这一步，那只取消逐工具的授权弹窗。
2. **列清单、逐项打勾**——确认后用 `todo_write` 列 3–8 个可验证的有序条目，保持恰好一项进行中，每完成一项立刻改写为已完成，不攒到最后一起来。
3. **先查现成再动手**——实现前先找已有插件、技能、库或上游能力，并汇报结论；换方案就说明否掉了哪个候选、为什么。

它只提供工作流本身，**不含任何界面**，也不需要别的插件。

## 两种安装方式

### 方式一：当普通技能文件（最省事）

技能提供方扫描 `$DSH_HOME/skills`（默认 `~/.dsh/skills`）等目录，目录包 `<name>/SKILL.md` 与扁平文件 `<name>.md` 都识别，并且会监听目录变化——**放进去即可，不用重启**。

```bash
git clone -b skill/confirm-and-track git@github.com:gracilaria-none/dsh-plugin.git

# Linux / macOS
mkdir -p ~/.dsh/skills/confirm-and-track
cp dsh-plugin/dsh-confirm-and-track/SKILL.md ~/.dsh/skills/confirm-and-track/SKILL.md
```

```powershell
# Windows（PowerShell）
git clone -b skill/confirm-and-track git@github.com:gracilaria-none/dsh-plugin.git
New-Item -ItemType Directory -Force "$env:USERPROFILE\.dsh\skills\confirm-and-track" | Out-Null
Copy-Item .\dsh-plugin\dsh-confirm-and-track\SKILL.md "$env:USERPROFILE\.dsh\skills\confirm-and-track\SKILL.md"
```

也可以放到项目根目录的 `.dsh/skills/`，只对该项目生效。

### 方式二：当 bundle 安装

`dsh-confirm-and-track/index.js` 读取同一份 `SKILL.md`（剥掉 frontmatter 后注册），所以两种方式注册出的技能内容完全一致。

```bash
git clone -b skill/confirm-and-track git@github.com:gracilaria-none/dsh-plugin.git
```

然后在 DSH 里让 Agent 安装：

> 把 `/home/you/dsh-plugin/dsh-confirm-and-track` 作为 bundle 安装

规格要用**绝对路径**，且 `pnpm` 需在 `PATH` 上（插件管理器内部调用）。

bundle 注册前会先查技能名是否已被别的提供方占用；已占用就静默跳过，不会让安装失败，所以它能和别的注册了同名技能的插件共存。

## 验证

装完后新开或继续一个会话，技能目录里应出现 `confirm-and-track`。给它一个会改文件的需求，它应当先复述并提问，再列清单。

## 与「会话态势」插件的关系

同仓库 [`dsh-session-board/`](dsh-session-board/) 是**另一个独立插件**：它自带一段常驻系统提示实现同样三条约束，并额外提供右侧栏面板。两者内容同源、互不依赖：

- 只要工作流、不要界面 → 装本技能；
- 想要侧边栏面板 → 装插件即可，不必再装技能。

同时装也没有冲突（见上面的占用检查）。

## Windows

可用。技能发现走文件系统，默认根目录为 `%USERPROFILE%\.dsh\skills`。其余前置条件与自检方式见 [WINDOWS.md](WINDOWS.md)。

## 许可

[MIT](LICENSE)
