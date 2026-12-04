# DSH Cookie Cleaner

定期吊销 DSH Web 界面的浏览器登录 cookie（`dsh-auth-*`），让旧设备/旧浏览器会话失效；当前正在使用的窗口会收到新 cookie，不需要退出登录。

## 背景

DSH 的 Web 界面没有 logout 接口：每个浏览器持有一枚 `dsh-auth-*` 签名 cookie，默认 30 天有效，签名密钥保存在 `$DSH_HOME/.credentials.yaml` 的 `client-connection/browser-session` 记录里。要吊销 cookie，只能轮换这把签名密钥。

本插件每周轮换一次密钥，分两步生效：

1. **到期时**：把新的签名密钥写入 credential 记录。此时进程内仍使用旧密钥，已有页面不会被打断。
2. **当前浏览器续签**：页面里的隐形 Client 每分钟查询一次 `GET /api/cookie-cleaner.status`；发现 `pendingApply: true` 就调用 `POST /api/cookie-cleaner.apply`。Host 在同一响应里换用新密钥并下发新 cookie，于是当前浏览器继续有效，其他设备/浏览器的旧 cookie 全部失效。
3. **没有浏览器在线时**：轮换只落盘，等下次 DSH 启动时加载新密钥；启动 URL 会重新换取 cookie，所以不会把当前窗口锁在 401。

## 安装

```powershell
# 通过 plugin_manager 安装本目录
plugin_manager action=install_bundle target=D:\project\dsh-cookie-cleaner
```

安装后 bundle 会插入 Host 行 `cookie-cleaner`，Client 半侧随 Web 页面加载。

## 配置

`cordis.patch.yml` 里的行 config（无 Schemastery schema，字段缺省即用默认值）：

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 关闭后不再轮换，已有轮换也不会激活 |
| `intervalDays` | `7` | 轮换周期（天），限制在 1–365 |
| `checkIntervalMinutes` | `15` | 检查周期（分钟），限制在 1–1440 |

状态文件：`$DSH_HOME/cookie-cleaner/state.json`，只存 `lastCleanupAt` / `appliedAt` 两个时间戳，不含密钥。

## 验证

- 安装结果应为 `application: applied`，Host 日志出现 `cookie-cleaner: loaded; interval=7 ...`。
- 已登录的页面内 `GET /api/cookie-cleaner.status` 返回 `pendingApply`、`lastCleanupAt`、`nextCleanupAt`。
- 到期后 Host 日志出现 `rotated the browser-session secret`，页面侧出现 `browser login cookie renewed`，`appliedAt` 更新。
- 其他浏览器（不同 cookie jar）在轮换激活后访问会得到 401，需要用启动 URL 重新登录。

## 已知限制与风险

- **依赖内部字段**：Host 半侧读取 `ctx.connection.browserAuth.secret` / `maxAgeMilliseconds`，并按 `dsh-client-connection` 的 v1 cookie 格式（HMAC-SHA256 + authority 绑定名）续签。这两个字段不是公开 API；DSH 升级若改名或改格式，轮换仍会落盘，但“当前窗口自动续签”会退化为“下次启动生效”。升级后请先看 Host 日志。
- **多标签页无影响**：cookie 由同一浏览器的 cookie jar 共享，一个标签页续签后其他标签页自动使用新 cookie。
- **其他设备需要重新登录**：这正是清理目的；它们必须重新打开 `dsh web` 打印的启动 URL。
- **瞬时并发**：激活密钥的瞬间，同一页面并行发出的请求可能收到一次 401；概率很低（每周一次、单次同步切换）。
- **不会删除磁盘上的 cookie 行**：Electron 的 `Cookies` SQLite 里仍留有失效记录；本插件吊销的是会话有效性，不是浏览器存储文件。DSH 会在后续访问时替换同名 cookie。
- **卸载/停用**：停用后不再轮换；已经写入的新密钥在下次启动时生效，不会自动回滚。

## 文件

| 文件 | 作用 |
|---|---|
| `index.js` | Host：定时轮换、状态/续签路由 |
| `client.js` | Client：轮询并触发续签 |
| `cordis.patch.yml` | 插入 Host 行 |
| `locale/{en,zh}.json` | Plugin Manager / Settings 显示名与说明 |
| `icon.svg` | 插件图标 |
