# 本仓库维护的 oops-plugin-framework 分支

本目录用 `git subtree` 从上游导入，由本项目自己维护。

- 上游：`git@gitee.com:dgflash/oops-plugin-framework.git`，在本仓库的远程名为 `framework-upstream`
- 导入基线：上游 `develop` 分支的 `6e0cfca`（修复：开窗异常、遮罩、全局事件、音频与 MVVM）
- 导入前的独立仓库备份在 `/Users/lajoy/Documents/oops-framework-upstream-backup`（只在本机）

## 规则

- 本目录的每一处改动都记进 `CHANGELOG.fork.md`：写清改了什么、为什么改、对旧写法是否兼容。
- 合并上游：

  ```bash
  git fetch framework-upstream develop
  git subtree pull --prefix=extensions/oops-plugin-framework framework-upstream develop --squash
  ```

  有冲突时，逐条对照 `CHANGELOG.fork.md` 保留本地改动。
- 改了公开 API 以后，要重新生成 `AI_API.md`（`npm run gen:api`）。
