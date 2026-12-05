# 统一归档守卫（dsh-archive-guard）

把插件与技能的**源码**收拢到一个统一目录，规定安装一律从该目录取，并在**首次安装**时问你要不要改这个目录、改了会有什么后果。

这是插件 + 技能的双形态交付：`index.js` 是 Host 插件，`SKILL.md` 是同一套规则的可加载技能。

## 它做什么

一条规则：插件 bundle 与技能源码只放在

```
<root>/plugins/<package-name>/       ← 插件 bundle 目录
<root>/skills/<skill-name>/SKILL.md  ← 技能文件
```

根目录由 `$DSH_HOME/archive-guard.json` 记录：

```json
{ "root": "/home/<you>/dsh-archive", "confirmed": true }
```

`confirmed: false` 表示**首次安装尚未发生**。此时系统提示会要求 Agent 在任何安装动作之前，先用 `ask_user_question` 问你：沿用默认目录，还是换一个；换的话必须说明后果（见下节）。你答完，Agent 把结果写回该文件，下一轮生效，不用重启。

`index.js` 每次组装系统提示时**重新读取**这个文件，所以改目录不需要重启；但它注册的技能只在启动时加载。

## 安装

```bash
git clone -b plugin/archive-guard git@github.com:gracilaria-none/dsh-plugin.git
```

在 DSH 里让 Agent 安装（绝对路径，`pnpm` 需在 `PATH`）：

> 把 `/home/you/dsh-plugin/dsh-archive-guard` 作为 bundle 安装

装完**需要重启 DSH**：该 bundle 是 Host 半，Linux 上实测安装返回 `restart-required`（原因 `package-moved`），启停 bundle 无法绕过。

## 安装后验证

```bash
# 1. 归档目录被创建
ls ~/dsh-archive/plugins ~/dsh-archive/skills

# 2. 状态文件存在
cat ~/.dsh/archive-guard.json

# 3. 技能出现在会话的技能目录里：unified-archive
# 4. 系统提示里出现「Archive: plugin and skill sources」一段
```

## 更改统一目录的后果

这段文字同时写在 `SKILL.md` 里，首次询问时会原样呈现：

1. 已装 bundle 的软链仍指向旧路径，必须逐个移除再从新目录重装，否则 DSH 启动时找不到包；
2. 新目录若在需要手动挂载的分区（外置盘、未挂载的 NTFS），开机未挂载时插件会静默消失；
3. 跨文件系统（NTFS/exFAT）可能不支持符号链接，`install_bundle` 会失败或退化成拷贝，之后编辑不再跟随；
4. 路径含空格、非 ASCII 字符或本身是符号链接，会让 pnpm link 与 patch 解析失败；
5. 放在云同步目录里，同步进程可能改写或删除软链。

跨机器迁移时同理：迁移不是拷贝，是"移动 + 逐个重装 + 重新记录 `root`"。

## 已知限制

- **没有工具**。原计划注册一个 `archive_status` 工具，但工具定义要求真正的 zod schema（运行时用它生成 JSON Schema），而本仓库的包是软链安装，解析不到 `zod`/`schemastery`。所以做成了零依赖的"状态文件 + 系统提示 + 技能"三件套：**靠提示约束，不是硬拦截**。
- 程序无法可靠判断"哪个盘是系统盘"，所以默认值只保证"不在 DSH profile 与 `~/.dsh` 内"，不能保证不在 `/` 分区上。真正的"非系统盘"需要你把 `root` 指到独立挂载点。
- 本机实测：安装返回 `restart-required`，必须重启进程才生效。

## Windows

可用，但需要注意路径含义不同：Windows 上 `C:\` 是系统盘，建议 `root` 指到 `D:\` 等数据盘。其余见仓库根目录的 [WINDOWS.md](WINDOWS.md)。

## 许可

[MIT](LICENSE)
