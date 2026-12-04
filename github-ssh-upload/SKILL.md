---
name: github-ssh-upload
description: >-
  上传/推送到 GitHub 时优先查找并使用 SSH 密钥：按 ssh-agent、标准密钥与 ssh config、项目或用户指定密钥、已登记密钥、登记现有密钥、新建密钥、HTTPS token 的顺序降级，并在每一步实测身份。Use when uploading or pushing code to GitHub, creating a branch/PR, or debugging git push authentication/permission failures.
whenToUse: >-
  用户要求把代码、插件或仓库内容上传到 GitHub、创建分支/PR，或 git push 报 Permission denied、Could not read Username、认证失败时。
---

# GitHub 上传：SSH 优先

## 目标与边界

用户说“上传到 GitHub”时，默认指 **git push / git fetch / git clone** 这类 Git 传输；SSH 只适用于 Git 传输，GitHub API、Release 资产上传、网页上传不能走 SSH，那些场景用最小权限 token，但仍应先检查 Git remote 是否可走 SSH。

核心要求：**先找现成的 SSH 密钥，再考虑任何 token。** 不要一上来就 `gh auth login`，也不要把 HTTPS 当成默认路径。

## 硬性规则

- **绝不**打印、复制或提交私钥；只读 `.pub` 公钥和指纹。
- **绝不**把私钥复制进仓库或工作区来绕过沙箱；私钥留在 `~/.ssh`，优先用 ssh-agent。
- **绝不**把 token 拼进 remote URL、命令行参数或日志；用 credential helper / `GIT_ASKPASS`。
- **绝不**使用 `StrictHostKeyChecking=no`、`GIT_SSL_NO_VERIFY` 或关闭证书校验。
- 生成密钥、添加/删除账号 SSH key、改写 remote、force push 之前，先取得用户明确同意。
- 一次性任务只改仓库级配置（`git remote set-url`、`core.sshCommand`），不要改全局 git 配置。
- 完成后清理临时凭据、临时 `GH_CONFIG_DIR` 和测试文件；不要留下 token。

## 优先级（命中即停止下降）

| 级别 | 优先查找 | 采用条件 | 代价 / 风险 |
|---|---|---|---|
| **P0** | `ssh-add -l` 已加载的身份 | 任一 key 通过 `ssh -T`，且账号对目标仓库有写权限（owner 或组织成员） | 最低；不需要读取私钥文件 |
| **P1** | `~/.ssh/config` 中 `github.com` 的 `IdentityFile`；标准文件 `id_ed25519`、`id_ecdsa`、`id_rsa` | `ssh -G github.com` 指向的 key 或标准 key 能通过 `ssh -T` | 低；可能需要 agent 解锁或 passphrase |
| **P2** | 仓库/用户指定的 key：`core.sshCommand`、`GIT_SSH_COMMAND`、deploy key、用户给出的路径 | 明确指定，且验证能认证、能写目标仓库 | 低；不要覆盖用户已有配置 |
| **P3** | GitHub 已登记的 key（`gh ssh-key list` 或网页 SSH keys 的指纹） | 本地 key 已登记但不在 agent；加载进 agent 后回到 P0 | 低；`gh` 不可用时跳过，不要卡住 |
| **P4** | 把**已有本地公钥**登记到账号 | P0–P3 都无可用 key，且用户同意改账号 | 中；账号变更，需确认 |
| **P5** | 新建 ed25519 key 并登记 | 用户同意新建；优先带 passphrase 并交给 agent | 中高；生成密钥并改账号 |
| **P6** | HTTPS + token / `gh` 凭据 | SSH 明确不可用、仓库只支持 HTTPS，或用户明确选择 HTTPS | 高；token 泄露面，必须最小权限 |
| **P7** | 停下问用户 | 以上都不满足 | 不猜、不绕安全控制 |

为什么这样排：**先无秘密读取（P0），再不改账号（P1–P3），再经同意改账号（P4–P5），最后才用 token（P6）。** P1 的算法顺序只是尝试顺序，不是硬规则：已有的 RSA key 能认证就继续用，不要为了“更现代”而重建密钥。

## 工作流

### 1. 先盘点 SSH，不先碰 token

POSIX：

```bash
ssh-add -l
ls -la ~/.ssh
ssh -G github.com | grep -Ei '^(identityfile|hostname|user) '
grep -R "github.com" ~/.ssh/config 2>/dev/null
```

Windows PowerShell：

```powershell
Get-Service ssh-agent
ssh-add -l
Get-ChildItem "$HOME\.ssh"
ssh -G github.com | Select-String -Pattern '^(identityfile|hostname|user) '
```

只读公钥/指纹：

```bash
ssh-keygen -lf ~/.ssh/id_ed25519.pub
```

```powershell
ssh-keygen -lf "$HOME\.ssh\id_ed25519.pub"
```

先看 `ssh-add -l`：有已加载 key 就直接进入验证；不要因为 `~/.ssh` 里还有别的文件就跳过 agent。

### 2. 验证候选 key

```bash
ssh -T -o BatchMode=yes -o IdentitiesOnly=yes -i "$HOME/.ssh/id_ed25519" git@github.com
```

```powershell
ssh -T -o BatchMode=yes -o IdentitiesOnly=yes -i "$HOME/.ssh/id_ed25519" git@github.com
```

成功输出形如：

```text
Hi <account>! You've successfully authenticated, but GitHub does not provide shell access.
```

注意：**GitHub 不提供 shell，`ssh -T` 成功时退出码仍为 1，这是正常的**，不要把它误判为失败。

如果 key 已经在 agent 里，先试不带 `-i` 的 `ssh -T git@github.com`；不要无谓地把私钥路径传给每个命令。

首次连接未知主机时可以用一次 `-o StrictHostKeyChecking=accept-new`；之后不要关闭 host key 校验。若出现 host key 变更告警，先核对指纹，不要强行连接。

### 3. 确认目标与推送方式

```bash
git remote -v
git status --short --branch
git log -1 --oneline
```

如果 remote 是 HTTPS，但 SSH 验证成功，改成仓库级 SSH URL：

```bash
git remote set-url origin git@github.com:OWNER/REPO.git
git push -u origin HEAD
```

也可以一次性推送到显式 SSH URL，不动 remote：

```bash
git push git@github.com:OWNER/REPO.git HEAD:BRANCH
```

这条不会设置 upstream；需要 upstream 时用上一节的 `git remote set-url` + `git push -u`。`OWNER/REPO` 和 `BRANCH` 必须从仓库实际情况读取，不要猜。不要 force push；被拒绝时先 fetch / 比较，再决定。

### 4. 验证远端真的收到了

```bash
git rev-parse HEAD
git ls-remote git@github.com:OWNER/REPO.git refs/heads/BRANCH
```

两个 hash 必须一致；同时报告分支名和提交号。只看到 `git push` 没报错还不够。

### 5. 输出报告

完成上传后，用简短结果说明：

- 认证路径：P0 / P1 / P2 / P3 / P4 / P5 / P6
- GitHub 账号
- 使用的 key 指纹（`SHA256:...`）或“未使用 SSH”
- 分支、提交号、远端校验 hash

## 各优先级的执行细节

### P0：ssh-agent

```bash
ssh-add -l
ssh -T git@github.com
```

Windows 上如果 Git 自带的 ssh 看不到 Windows OpenSSH agent，可把 Git 指向系统 OpenSSH：

```powershell
$env:GIT_SSH = "C:\WINDOWS\System32\OpenSSH\ssh.exe"
git push -u origin HEAD
```

这是仓库/进程级设置，不要写进全局配置。agent 里已有 key 时，优先用 agent，不要让 git 去读私钥文件。

### P1：ssh config 与标准 key 文件

按 `ssh -G github.com` 的 `identityfile` 先试；没有配置时再按 `id_ed25519` → `id_ecdsa` → `id_rsa` 尝试。验证命令必须带 `IdentitiesOnly=yes`，避免 ssh 乱试其它 key 导致 `Too many authentication failures`。

如果 key 有 passphrase 且不在 agent 中，先让用户解锁/加入 agent；不要在命令行里传 passphrase，也不要把 passphrase 写进文件。

### P2：项目 / 用户指定的 key

先检查：

```bash
git config --get core.sshCommand
echo "$GIT_SSH_COMMAND"
git config --get remote.origin.url
```

用户给出 key 路径时，用 `-i` 验证；deploy key 可能是**只读**的，认证成功不代表能 push，必须实际推送或检查仓库权限。不要为了“统一”而覆盖用户已经设置的 `core.sshCommand`。

### P3：已登记 key 的发现

```bash
gh ssh-key list
```

把输出里的指纹与本地 `ssh-keygen -lf` 对比。若 `gh` 未登录或 token 无效，不要在这里反复登录；直接看 GitHub 网页 `Settings → SSH and GPG keys`，按指纹匹配。

如果本地 key 已登记但不在 agent 中，把它加入 agent 后回到 P0：

```bash
ssh-add ~/.ssh/id_ed25519
```

`Key is already in use` 表示该公钥已属于某个 GitHub 账号，不要重复添加；用 `ssh -T` 确认实际认证成哪个账号，再决定。

### P4：登记已有公钥

仅在 P0–P3 都没有可用 key 时，且用户同意后：

```bash
gh ssh-key add "$HOME/.ssh/id_ed25519.pub" --title "dsh-$(hostname)"
```

或让用户在 GitHub 网页添加。添加后立即用 `ssh -T` 验证，再推送。不要删除或替换用户已有的 key。

### P5：新建 key

仅在用户明确同意时：

```bash
ssh-keygen -t ed25519 -a 100 -C "dsh-github" -f "$HOME/.ssh/id_ed25519_github"
```

不要覆盖已有文件；优先设置 passphrase 并加入 ssh-agent。然后按 P4 登记、按 P0/P1 验证。新建 key 是账号变更，不是“无感修复”。

### P6：HTTPS / token 回退

只有 SSH 明确不可用、仓库只允许 HTTPS，或用户明确选择时才用。优先 `gh` 的 credential helper：

```bash
gh auth status
gh api user --jq .login
git -c credential.helper='!gh auth git-credential' push -u origin HEAD
```

注意：**device flow 显示 `Authentication complete` 不等于 token 可用**；必须用 `gh api user` 或实际 push 验证。若 token 无效，不要重复登录循环，回到 SSH 路径或请用户提供可用凭据。

使用 PAT 时：

- 最小 scope：公开仓库 `public_repo`，私有仓库 `repo`；不要 `admin:org`、`delete_repo`。
- 不要 `git remote set-url https://TOKEN@github.com/...`。
- 用 `GIT_ASKPASS`、credential helper 或交互式输入，避免进入 shell history。
- 完成后撤销临时 token / 删除临时配置。

## 故障排查

| 现象 | 先检查 | 处理 |
|---|---|---|
| `Permission denied (publickey)` | `ssh-add -l`、`-i` 路径、`IdentitiesOnly`、key 是否登记 | 先试 agent；再试显式 `-i`；用 `ssh -v` 看实际提供的 key；不要把私钥复制进仓库 |
| `Could not read Username for 'https://github.com'` | HTTPS 没有 credential | 不要在这里硬编码 token；按优先级改用 SSH |
| `Key is already in use` | 公钥已属于某账号 | `ssh -T` 确认账号；不要重复添加 |
| `Host key verification failed` | 主机指纹是否变化 | 核对已知指纹；不要 `StrictHostKeyChecking=no` |
| `ssh -T` 退出码 1，但输出 `Hi ...` | GitHub 不提供 shell | 这是成功，继续 push |
| `Repository not found` | owner/repo 拼写、账号权限 | 认证成功也可能无权访问；不要误判为 key 问题 |
| Windows `GIT_SSH_COMMAND` 路径变成 `C:Users...` | 反斜杠被 shell 吃掉 | 用正斜杠并加引号，或设置 `GIT_SSH` 指向系统 OpenSSH |
| Git 的 ssh 不认 Windows ssh-agent | Git 自带 ssh 与系统 OpenSSH 不同 | `GIT_SSH=C:\WINDOWS\System32\OpenSSH\ssh.exe`，或把 key 加入 Git 使用的 agent |
| 沙箱拒绝读取 `~/.ssh/id_rsa` | 私钥在工作区之外 | 优先用已加载的 agent；必要时申请读取权限；不要把私钥复制到工作区 |

## 完成标准

- 远端分支存在，且 `git ls-remote` 的 hash 等于本地 `git rev-parse HEAD`。
- 报告了实际使用的认证路径和账号；没有把“登录成功”当成“推送成功”。
- 没有留下私钥副本、token、临时 `GH_CONFIG_DIR` 或凭据文件。
- 没有未经同意新增/删除账号 SSH key、改写全局 git 配置或 force push。
