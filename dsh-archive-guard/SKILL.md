---
name: unified-archive
description: Keep every plugin and skill source in one archive directory outside the system disk. Ask before the first install whether to keep the default root, and state what changing it breaks.
whenToUse: Use whenever you install, update, move, or author a DSH plugin bundle or skill, and whenever the user asks where plugin or skill files live.
---

# Unified archive, off the system disk

One root holds every plugin and skill **source**. Install from there, not from
`~/Desktop`, `/tmp`, a `git clone` scratch directory, or inside the DSH profile.

```
<root>/
├── plugins/<package-name>/    ← one bundle directory per plugin
└── skills/<skill-name>/SKILL.md
```

## Where the root is

The `archive-guard` plugin owns the pointer at `$DSH_HOME/archive-guard.json`:

```json
{ "root": "/home/<you>/dsh-archive", "confirmed": false }
```

`confirmed: false` means **the first install has not happened yet** — see below.

## First install: ask, and explain the cost

Before the very first plugin or skill install, ask the user with
`ask_user_question`, naming the default root and offering to change it:

> 统一归档目录默认是 `<root>`（不在系统盘）。要改吗？改了之后有以下后果：
> 1. 已装 bundle 的软链仍指向旧路径，需要逐个移除后从新目录重装，否则 DSH 启动时找不到包；
> 2. 新目录若在需要手动挂载的分区（外置盘、NTFS 分区），开机未挂载时插件加载失败；
> 3. 跨文件系统（NTFS/exFAT）可能不支持符号链接，`install_bundle` 会失败或退化成拷贝；
> 4. 外置盘常以单一属主挂载，pnpm 写入可能被拒；
> 5. 放在云同步目录里，同步进程可能改写或破坏软链；
> 6. 路径含空格、中文或符号链接会让 pnpm link 与 patch 解析失败。

Then write the answer back to `$DSH_HOME/archive-guard.json`: the chosen `root`
(absolute path) and `"confirmed": true`. The prompt section picks it up on the
next turn, so no restart is needed.

Never ask again once `confirmed` is `true`; only re-ask if the user asks to move
the archive.

## Installing from the archive

1. Place the source under `<root>/plugins/<name>/` (bundle) or
   `<root>/skills/<name>/SKILL.md` (file skill).
2. Install the bundle with its absolute path:
   `plugin_manager action=install_bundle target=<root>/plugins/<name>`.
3. File skills need no install: the filesystem provider scans
   `$DSH_HOME/skills` and the configured roots. To use the archive root for
   skills, point `skill-filesystem`'s `customSkillDirs` at `<root>/skills`.
4. After installing, confirm the profile links to the archive path:
   `<profile>/node_modules/@scope/name → <root>/plugins/<name>`.

## Moving the archive

Moving is a migration, not a copy:

1. Move the directories.
2. Reinstall every bundle from the new path (removal first; a bundle cannot be
   re-pointed while the old path is installed).
3. Re-check that `$DSH_HOME/archive-guard.json` records the new root.
4. Restart DSH if a bundle's JavaScript changed, and refresh the page for client
   halves.

## Never

- Never copy a plugin into the DSH profile by hand (`profile/node_modules`,
  `profiles/<name>/`) — it is overwritten by the next profile install.
- Never leave a second copy in `~/Desktop` or `/tmp` and edit that one; the
  archive copy is the only source of truth.
- Never put a private key, token, or credential in the archive.
