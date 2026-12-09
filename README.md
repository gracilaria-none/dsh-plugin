# dsh-plugin

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的插件与技能仓库。

## 内容（本分支 `main`）

| 目录 | 是什么 | 对应分支 |
| --- | --- | --- |
| [`dsh-session-board/`](dsh-session-board/) | 插件：常驻工作协议 + `todoBoard` 会话投影 + 右侧栏「会话态势」面板 | `plugin/session-board` |
| [`dsh-confirm-and-track/`](dsh-confirm-and-track/) | 技能：确认—计划—先查现成的独立 skill | `skill/confirm-and-track` |
| [`dsh-archive-guard/`](dsh-archive-guard/) | 插件 + 技能：统一归档守卫（插件与技能源码归拢到系统盘之外的统一目录，首次安装时询问） | `plugin/archive-guard` · `skill/unified-archive` |
| [`tools/check-win32-paths.mjs`](tools/check-win32-paths.mjs) | Windows 兼容性自检脚本 | 全部 |
| [`WINDOWS.md`](WINDOWS.md) | Windows 结论、依据与前置条件 | 全部 |

## 分支总览

| 分支 | README 讲什么 |
| --- | --- |
| `main`（本分支） | 仓库索引与总览 |
| `plugin/session-board` | 会话态势插件的安装流程 |
| `skill/confirm-and-track` | 确认并跟踪技能的两条安装流程 |
| `plugin/archive-guard` | 统一归档守卫插件的安装与目录迁移 |
| `skill/unified-archive` | 统一归档技能的两条安装流程 |
| `plugin/cookie-cleaner` | 定期轮换 Web 登录 cookie 的插件（另一会话产出） |
| `skill/github-ssh-upload` | GitHub 上传优先使用 SSH 的技能（另一会话产出） |

> 早先各分支的文件树完全一致、只有根 `README.md` 不同。`plugin/cookie-cleaner` 与
> `skill/github-ssh-upload` 两个分支由另一次会话创建，只带了自己的目录与 README，
> 因此这个不变式已不再成立：**取用请按分支说明，而不是假设任取一个分支都完整**。

## 安装

前置：DSH 已安装并运行；`pnpm` 在 `PATH` 上（插件管理器内部调用它）；安装规格必须给**绝对路径**，裸相对路径会被当成 npm 包名。

```bash
git clone git@github.com:gracilaria-none/dsh-plugin.git
```

在 DSH 会话里让 Agent 安装（验证过的路径）：

> 把 `<克隆路径>/dsh-session-board` 作为 bundle 安装

也可以走界面：设置 → 插件 → 安装输入框，粘贴同一个绝对路径。客户端插件装完需要**刷新页面一次**；Host 半的改动需要重启 DSH。

## 兼容性

Linux ✅ · macOS ✅ · Windows ✅

结论来自源码审查 + 用 `node:path` 的 `win32` 实现做的等价测试，**未在真实 Windows 主机上安装运行过**。详见 [WINDOWS.md](WINDOWS.md)。

```bash
node tools/check-win32-paths.mjs
```

## 许可

[MIT](LICENSE)
