# dsh-plugin · 分支目录

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件与技能的归档仓库。

**`main` 分支只放这份目录与许可证，不放任何代码。** 每件交付物各占一个分支，代码与安装说明都在该分支里。

## 目录

| 分支 | 类型 | 交付物 | 一句话效果 |
| --- | --- | --- | --- |
| [`plugin/session-board`](https://github.com/gracilaria-none/dsh-plugin/tree/plugin/session-board) | 插件 | 会话态势 | 常驻工作协议 + 右侧栏按分支列出全部对话、运行态与任务进度 |
| [`skill/confirm-and-track`](https://github.com/gracilaria-none/dsh-plugin/tree/skill/confirm-and-track) | 技能 | 确认并跟踪 | 上面那套工作流的独立技能版，不含界面 |
| [`plugin/archive-guard`](https://github.com/gracilaria-none/dsh-plugin/tree/plugin/archive-guard) | 插件 | 统一归档守卫 | 把插件与技能源码收拢到一个统一目录，首次安装时问要不要改、改了有什么后果 |
| [`skill/unified-archive`](https://github.com/gracilaria-none/dsh-plugin/tree/skill/unified-archive) | 技能 | 统一归档 | 归档流程与改目录风险的独立技能版 |
| [`plugin/cookie-cleaner`](https://github.com/gracilaria-none/dsh-plugin/tree/plugin/cookie-cleaner) | 插件 | Cookie 清理 | 定期轮换 Web 登录签名密钥，旧设备的登录 cookie 失效而当前窗口不掉线 |
| [`skill/github-ssh-upload`](https://github.com/gracilaria-none/dsh-plugin/tree/skill/github-ssh-upload) | 技能 | GitHub SSH 上传 | 上传 GitHub 时优先用 SSH 密钥，token 是最后手段 |

## 各交付物的具体效果

### `plugin/session-board` · 会话态势

安装后你会观察到四件事：

1. **每轮系统提示多一段工作协议**：收到需求先复述目标、范围、验收标准再请你确认；确认后列有序清单并逐项打勾；动手前先检索现成方案；收尾时不允许留未完成项。**免审批/全权限模式下同样生效**——那项策略只管工具授权，不等于你同意了方案。
2. **注册 `todoBoard` 会话投影**：把 `todo/write` 折成「总数 / 已完成 / 进行中」，随会话列表摘要下发，所以**没打开过的会话也能显示进度**，不需要逐个加载。
3. **注册 `brief` 投影**：取每个会话的首条真实用户消息作为概括，自动跳过后台注入的上下文与侧线程边界提示。
4. **右侧栏多一个「会话态势」标签页**，左下角设置旁多一个常驻按钮：
   - 按父子关系缩进成树，子对话以灰色小字 + `↳` 挂在父对话下面；父对话被过滤时子项回到一级，不出现悬空缩进；
   - 运行中的对话带脉冲圆点，每行右侧显示 `已完成/总数`；
   - **单击**展开该对话的三分状态任务（进行中 / 未完成 / 已完成），**双击**跳转到该对话；
   - 侧线程的 `Side: New thread` 占位标题会替换成该会话首条用户消息。

### `skill/confirm-and-track` · 确认并跟踪

同一套工作流的技能版，不含界面、不注册投影、不写系统提示。加载后约束：先复述并确认 → 用 `todo_write` 列 3–8 条可验证条目、恰好一项进行中、完成即打勾 → 动手前检索现成方案并汇报结论 → 收尾时逐项说明完成情况或未完成原因。

### `plugin/archive-guard` · 统一归档守卫

1. 启动时确保 `<root>/plugins` 与 `<root>/skills` 存在（默认 `~/dsh-archive`）；
2. 每轮系统提示注入「Archive」段，写明当前根目录与是否已确认；
3. `$DSH_HOME/archive-guard.json` 里 `confirmed: false` 时，要求任何安装动作之前先问用户是否更换根目录，并附上五条后果（旧链接失效需逐个重装、未挂载分区导致插件静默消失、跨文件系统可能不支持软链、路径含空格/中文导致解析失败、云同步目录可能改写软链）；
4. 注册 `unified-archive` 技能。

注意：它是 **Host 半插件**，安装后需要重启 DSH 才生效；策略靠系统提示约束，没有硬拦截。

### `skill/unified-archive` · 统一归档

归档流程的独立技能版：目录约定、首次询问的话术、改目录的五条后果、迁移是"移动 + 逐个重装 + 重新记录 root"而不是拷贝。

### `plugin/cookie-cleaner` · Cookie 清理

DSH 的 Web 界面没有 logout，每个浏览器持有一枚 `dsh-auth-*` 签名 cookie（默认 30 天）。该插件每 7 天（`intervalDays` 1–365 可配）轮换一次签名密钥：

- 先把新密钥落盘，进程内仍用旧密钥，已有页面不被打断；
- 当前浏览器每 15 分钟查一次 `/api/cookie-cleaner.status`，发现 `pendingApply` 就调 `/api/cookie-cleaner.apply` 换到新 cookie，自己不掉线；
- 其他设备/浏览器的旧 cookie 在轮换生效后失效；
- 状态只记时间戳，存在 `$DSH_HOME/cookie-cleaner/state.json`，不含密钥。

**风险提示**：它改写 `client-connection/browser-session` 这把签名密钥，启用前请确认没有别的设备需要保持登录。

### `skill/github-ssh-upload` · GitHub SSH 上传

上传/推送 GitHub 时按优先级降级，命中即停：已加载的 ssh-agent 身份 → `~/.ssh/config` 与标准密钥 → 仓库/用户指定密钥 → GitHub 已登记的密钥 → 登记现有公钥 → 新建密钥 → 最后才用 HTTPS token。每一步都实测身份；硬性禁止打印私钥、把 token 拼进 URL、关闭主机/证书校验。

## 取用与安装

`main` 上没有代码。按需要的交付物 checkout 对应分支：

```bash
git clone -b plugin/session-board git@github.com:gracilaria-none/dsh-plugin.git
```

插件：把分支里对应目录的**绝对路径**交给 DSH 安装（`pnpm` 需在 `PATH` 上，规格必须是绝对路径）。客户端插件装完刷新页面；Host 半插件装完重启 DSH。技能：把 `SKILL.md` 复制到 `~/.dsh/skills/<名字>/SKILL.md` 即可被发现，或装对应的 bundle。

各分支 README 有该交付物的完整安装步骤与验证方法。

## 维护约定

- 本机按「归档目录做源、仓库做发布镜像」运作：源码在 `~/dsh-archive/plugins|skills`，发布时同步到对应分支。
- 分支之间**不再保证文件树相同**：`plugin/cookie-cleaner` 与 `skill/github-ssh-upload` 由另一次会话创建，只带自己的目录。取用请以分支 README 为准。
