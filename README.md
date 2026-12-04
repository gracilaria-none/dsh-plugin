# Cookie Cleaner（dsh-cookie-cleaner）

一个 DeepSeek Harness 插件：定期轮换 Web 登录签名密钥，让旧设备/旧浏览器持有的 `dsh-auth-*` cookie 失效；当前正在使用的窗口会自动续签，不需要退出登录。

本分支 `plugin/cookie-cleaner` 新增该插件；仓库里的其他插件不受影响。

## 背景

DSH 的 Web 界面没有 logout 接口：每个浏览器持有一枚 `dsh-auth-*` 签名 cookie，默认 30 天有效，签名密钥保存在 `$DSH_HOME/.credentials.yaml` 的 `client-connection/browser-session` 记录里。要吊销 cookie，只能轮换这把签名密钥。

## 工作方式

插件默认每 7 天轮换一次，分两步生效：

1. **到期时**：把新的签名密钥写入 credential 记录。此时进程内仍使用旧密钥，已有页面不会被打断。
2. **当前浏览器续签**：页面里的隐形 Client 每分钟查询一次 `GET /api/cookie-cleaner.status`；发现 `pendingApply: true` 就调用 `POST /api/cookie-cleaner.apply`。Host 在同一响应里换用新密钥并下发新 cookie，于是当前浏览器继续有效，其他设备/浏览器的旧 cookie 全部失效。
3. **没有浏览器在线时**：轮换只落盘，等下次 DSH 启动时加载新密钥；启动 URL 会重新换取 cookie，所以不会把当前窗口锁在 401。

## 安装

### 前置条件

- DSH 已安装并运行，当前 profile 能装 bundle。
- `pnpm` 在 `PATH` 上：插件管理器安装本地目录时会调用它。
- 规格必须是**绝对路径**。裸相对路径会被当成 npm 包名去仓库里找，从而报“找不到包”。

### 步骤

```bash
git clone -b plugin/cookie-cleaner https://github.com/gracilaria-none/dsh-plugin.git
```

克隆后记下 `dsh-cookie-cleaner` 目录的绝对路径，例如：

- Linux / macOS：`/home/you/dsh-plugin/dsh-cookie-cleaner`
- Windows：`C:\Users\you\dsh-plugin\dsh-cookie-cleaner`

在 DSH 里让 Agent 安装（验证过的路径）：

> 把 `<克隆路径>/dsh-cookie-cleaner` 作为 bundle 安装

也可以走界面：设置 → 插件 → 安装输入框，粘贴同一个绝对路径。成功时回报 `application: applied`。

### 安装后

刷新页面一次——客户端半要重新加载才会开始轮询续签。Host 日志应出现：

```text
cookie-cleaner: loaded; interval=7 ...
```

## 配置

`cordis.patch.yml` 里的行 config（无 Schemastery schema，字段缺省即用默认值）：

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 关闭后不再轮换，已有轮换也不会激活 |
| `intervalDays` | `7` | 轮换周期（天），限制在 1–365 |
| `checkIntervalMinutes` | `15` | 检查周期（分钟），限制在 1–1440 |

状态文件：`$DSH_HOME/cookie-cleaner/state.json`，只存 `lastCleanupAt` / `appliedAt` 两个时间戳，不含密钥。

## 验证

- 安装结果应为 `application: applied`。
- 已登录的页面内 `GET /api/cookie-cleaner.status` 返回 `pendingApply`、`lastCleanupAt`、`nextCleanupAt`。
- 到期后 Host 日志出现 `rotated the browser-session secret`，页面侧出现 `browser login cookie renewed`，`appliedAt` 更新。
- 其他浏览器（不同 cookie jar）在轮换激活后访问会得到 401，需要用启动 URL 重新登录。

## 已知限制

- **依赖内部字段**：Host 半侧读取 `ctx.connection.browserAuth.secret` / `maxAgeMilliseconds`，并按 `dsh-client-connection` 的 v1 cookie 格式（HMAC-SHA256 + authority 绑定名）续签。这两个字段不是公开 API；DSH 升级若改名或改格式，轮换仍会落盘，但“当前窗口自动续签”会退化为“下次启动生效”。升级后请先看 Host 日志。
- **其他设备需要重新登录**：这正是清理目的；它们必须重新打开 `dsh web` 打印的启动 URL。
- **不会删除磁盘上的 cookie 行**：Electron 的 `Cookies` SQLite 里仍留有失效记录；本插件吊销的是会话有效性，不是浏览器存储文件。
- **瞬时并发**：激活密钥的瞬间，同一页面并行发出的请求可能收到一次 401；概率很低（每周一次、单次同步切换）。
- **卸载/停用**：停用后不再轮换；已经写入的新密钥在下次启动时生效，不会自动回滚。

完整说明、文件清单与更多细节见 [`dsh-cookie-cleaner/README.md`](dsh-cookie-cleaner/README.md)。

## 许可

[MIT](LICENSE)
