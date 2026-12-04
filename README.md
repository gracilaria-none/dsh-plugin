# dsh-plugin

三个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）扩展：一个把「先复述确认、再列清单逐项打勾、动手前先查现成」变成常驻规则，并配一块会话态势侧边栏；一个只提供这套工作流本身；还有一个把「GitHub 上传优先 SSH」固化成可复用的技能。

## 内容

| 目录 | 是什么 | 对应分支 |
| --- | --- | --- |
| [`dsh-session-board/`](dsh-session-board/) | DSH 插件：常驻工作协议 + `todoBoard` 会话投影 + 右侧栏「会话态势」面板 | `plugin/session-board` |
| [`dsh-confirm-and-track/`](dsh-confirm-and-track/) | DSH 技能：确认—计划—先查现成的独立 skill | `skill/confirm-and-track` |
| [`github-ssh-upload/`](github-ssh-upload/) | DSH 技能：GitHub 上传时按优先级查找并使用 SSH key | `skill/github-ssh-upload` |
| [`tools/check-win32-paths.mjs`](tools/check-win32-paths.mjs) | Windows 兼容性自检脚本 | 全部 |
| [`WINDOWS.md`](WINDOWS.md) | Windows 结论、依据与前置条件 | 全部 |

## 分支

| 分支 | README 讲什么 |
| --- | --- |
| `main`（本分支） | 仓库索引与总览 |
| `plugin/session-board` | 会话态势插件的完整安装流程 |
| `skill/confirm-and-track` | 技能的两条安装流程 |
| `skill/github-ssh-upload` | GitHub SSH 上传技能的安装与使用 |

`main`、`plugin/session-board`、`skill/confirm-and-track` 三个分支的**文件树完全相同**，只有根目录 `README.md` 的内容不同，所以任取一个分支单独 clone 都是完整的；`skill/github-ssh-upload` 在此基础上多一个 `github-ssh-upload/` 目录。

## 安装

前置：DSH 已安装并运行；`pnpm` 在 `PATH` 上（插件管理器内部调用它）；规格必须给**绝对路径**。

```bash
git clone git@github.com:gracilaria-none/dsh-plugin.git
```

在 DSH 会话里让 Agent 安装（这是验证过的路径）：

> 把 `<克隆路径>/dsh-session-board` 作为 bundle 安装

也可以走界面：设置 → 插件 → 安装输入框，粘贴同一个绝对路径。

装完**刷新页面一次**——客户端半要重新加载才会注册界面元素。之后点左下角、设置齿轮旁的**「会话态势」按钮**即可唤出面板（也可走右侧栏引导页的同名胶囊）。

技能如果不想装 bundle，最省事的是把 `dsh-confirm-and-track/SKILL.md` 复制到 `~/.dsh/skills/confirm-and-track/SKILL.md`，文件系统技能提供方会自动发现，不用重启。GitHub 上传技能同理：把 `github-ssh-upload/SKILL.md` 复制到 `~/.dsh/skills/github-ssh-upload/SKILL.md`。

## 兼容性

Linux ✅ · macOS ✅ · Windows ✅

结论来自源码审查 + 用 `node:path` 的 `win32` 实现做的等价测试，**未在真实 Windows 主机上安装运行过**。前置条件、PowerShell 步骤与未验证项见 [WINDOWS.md](WINDOWS.md)；随时可跑：

```bash
node tools/check-win32-paths.mjs
```

## 许可

[MIT](LICENSE)
