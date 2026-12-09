# Windows 兼容性

**结论：可以。** 两个 bundle 都是纯 ESM + 浏览器 React，没有原生模块、没有构建步骤、不调用 shell、不读写操作系统路径；安装路径由 Harness 自己的安装器解析，而该解析器对 Windows 有显式分支。

下表把结论拆到每一项，并写明依据。

| 检查项 | 结论 | 依据 |
| --- | --- | --- |
| 能否安装 | 可以 | 安装器接受绝对路径与 `file:` / `link:` 规格，内部用 `isAbsolute` + `path.resolve` 解析；`~` 展开同时接受 `/` 与 `\` |
| 是否有平台专有代码 | 没有 | 两个包源码中不含 `process.platform`、`process.env`、`child_process`、硬编码 `/tmp` `/home` `/usr`、POSIX 文件模式、`.node` 原生插件或 `binding.gyp` |
| 是否需要编译 | 不需要 | 无 `dependencies`，无 `postinstall`，`type: module` 直接运行 |
| 是否需要构建工具 | 不需要 | 客户端半是手写的 `window.__ModuleLoader__` 工厂，浏览器直接加载 |
| 路径分隔符 | 安全 | `package.json` 的 `exports` / `files` 全部使用正斜杠（Node 的硬性要求） |
| 换行符 | 安全 | 仓库含 `.gitattributes`，强制以 LF 检出，Windows 编辑器不会造成 CRLF 漂移 |
| 宿主是否支持 Windows | 支持 | DSH 自身发布 `dsh-sandbox-windows-acl` 与 `dsh-win32-process` 两个 Windows 专用包，并在 Windows 预设中使用 PowerShell 作为 shell 执行器 |

## 前置条件

1. **Node.js**：按你所装 DSH 版本的要求。
2. **pnpm 在 `PATH` 上**：`install_bundle` 内部调用 pnpm 完成链接，pnpm 不可用会直接失败。
3. **绝对路径**：安装规格必须是绝对路径（或 `file:` / `link:` 开头的绝对路径）。裸相对路径会被当成 npm 包名去仓库里找，从而报"找不到包"——这不是 Windows 的问题，Windows 和 Linux 一样。

## 在 Windows 上安装

以 PowerShell 为例，把插件克隆到一个**不含空格**的路径，例如 `C:\Users\<你>\dsh-plugin`：

```powershell
git clone -b plugin/session-board git@github.com:gracilaria-none/dsh-plugin.git $env:USERPROFILE\dsh-plugin
Resolve-Path $env:USERPROFILE\dsh-plugin\dsh-session-board
```

`Resolve-Path` 打印出来的就是可直接使用的绝对路径（形如 `C:\Users\you\dsh-plugin\dsh-session-board`）。把这个路径交给 DSH：

- **让 Agent 装（已验证的路径）**：在 DSH 里对该 Agent 说"把 `C:\Users\you\dsh-plugin\dsh-session-board` 作为 bundle 安装"，它会调用插件管理器的本地目录安装。
- **在界面里装**：设置 → 插件 → 安装输入框，粘贴同一个绝对路径。

安装完成后刷新页面一次（客户端半需要重新加载才会注册右侧栏标签页）。

## 自检

仓库自带跨平台检查脚本，在 Windows 上跑得到同样的判定：

```powershell
node tools\check-win32-paths.mjs
```

它用 `node:path` 的 `win32` 实现验证安装规格解析（含盘符路径、UNC 路径、`file:` / `link:` 前缀、`~` 展开、相对路径拒绝），并静态扫描两个 bundle 的平台专有用法、换行符与 ESM 语法。当前 5/5 通过。

## 未验证的部分

- **没有在真实 Windows 主机上执行过安装与渲染**。上面的结论来自源码审查与 `win32` 路径语义的等价测试，不是真机运行证据。
- 若你的 DSH 版本尚未在 Windows 提供带有本地目录安装入口的插件页，请改用上面"让 Agent 装"的方式，那条路径由插件管理器直接调用，与本仓库的代码无关。
