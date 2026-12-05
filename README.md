# 统一归档（unified-archive）

一个 DSH 技能，管三件事：

1. **一份源码**：插件 bundle 与技能源码只放在 `<root>/plugins/` 与 `<root>/skills/`，安装从那里取，不再散落在 `~/Desktop`、`/tmp` 或 DSH profile 里。
2. **首次询问**：`root` 有默认值；`$DSH_HOME/archive-guard.json` 里 `confirmed: false` 时，任何安装之前必须先问用户是否沿用默认目录。
3. **改就说明代价**：用户要换目录时，把下面的后果讲清楚，再动手迁移。

它不含任何界面，也不需要别的插件；同一套规则另有插件形态 [`dsh-archive-guard/`](dsh-archive-guard/)（带系统提示约束）。

## 目录约定

```
<root>/
├── plugins/<package-name>/    ← 一个 bundle 目录
└── skills/<skill-name>/SKILL.md
```

默认 `root`：`~/dsh-archive`。指针文件：`$DSH_HOME/archive-guard.json`
（`{ "root": "<绝对路径>", "confirmed": true }`）。

## 安装

### 方式一：当普通技能文件

技能提供方扫描 `$DSH_HOME/skills`（默认 `~/.dsh/skills`）等目录，**放进去即可，不用重启**。

```bash
git clone -b skill/unified-archive git@github.com:gracilaria-none/dsh-plugin.git

mkdir -p ~/.dsh/skills/unified-archive
cp dsh-plugin/dsh-archive-guard/SKILL.md ~/.dsh/skills/unified-archive/SKILL.md
```

```powershell
# Windows（PowerShell）
New-Item -ItemType Directory -Force "$env:USERPROFILE\.dsh\skills\unified-archive" | Out-Null
Copy-Item .\dsh-plugin\dsh-archive-guard\SKILL.md "$env:USERPROFILE\.dsh\skills\unified-archive\SKILL.md"
```

### 方式二：装成 bundle

bundle 里的 `index.js` 读取同一份 `SKILL.md` 注册它，所以两种方式内容一致；bundle 额外提供系统提示约束。

```bash
git clone -b skill/unified-archive git@github.com:gracilaria-none/dsh-plugin.git
```

在 DSH 里让 Agent 安装（绝对路径，`pnpm` 需在 `PATH`）：

> 把 `/home/you/dsh-plugin/dsh-archive-guard` 作为 bundle 安装

Host 半的改动需要重启 DSH 才生效。

## 首次安装时会问什么

`confirmed: false` 时，Agent 会先问：沿用默认目录，还是换一个？换的话会同时给出五条后果：

1. 已装 bundle 的软链仍指向旧路径，必须逐个移除再从新目录重装；
2. 新目录若在需手动挂载的分区，开机未挂载时插件静默消失；
3. 跨文件系统（NTFS/exFAT）可能不支持符号链接，安装会失败或退化成拷贝；
4. 路径含空格、非 ASCII 或本身是软链，会让 pnpm link 与 patch 解析失败；
5. 放在云同步目录里，同步进程可能改写或删除软链。

确认后写回 `$DSH_HOME/archive-guard.json` 即视为已确认，之后不再问，除非用户主动要求搬迁。

## 验证

- `~/.dsh/archive-guard.json` 存在且 `root` 指向预期目录；
- 目标目录下 `plugins/`、`skills/` 已创建；
- 技能目录里出现 `unified-archive`。

## 已知限制

- 策略靠提示约束，没有硬拦截（原因见插件 README：工具注册需要 zod，而本仓库的包是软链安装）。
- 只保证默认目录不在 DSH profile 与 `~/.dsh` 内，无法自动判定"是否位于系统盘分区"。

## 许可

[MIT](LICENSE)
