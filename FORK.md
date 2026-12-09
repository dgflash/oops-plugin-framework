# 本仓库维护的 oops-plugin-framework 分支

本目录用 `git subtree` 从上游导入，由本项目自己维护。

- 上游：`git@gitee.com:dgflash/oops-plugin-framework.git`，在本仓库的远程名为 `framework-upstream`
- 导入基线：上游 `develop` 分支的 `6e0cfca`（修复：开窗异常、遮罩、全局事件、音频与 MVVM）

## 规则

- 本目录的每一处改动都记进 `CHANGELOG.fork.md`：写清改了什么、为什么改、对旧写法是否兼容。
- 合并上游：

  ```bash
  git fetch framework-upstream develop
  git subtree pull --prefix=extensions/oops-plugin-framework framework-upstream develop --squash
  ```

  有冲突时，逐条对照 `CHANGELOG.fork.md` 保留本地改动。
- 改了公开 API 以后，要重新生成 `AI_API.md`（`npm run gen:api`）。
- **框架仓库分支规则**：框架改动只推到框架仓库的 `develop`（发版时从 `develop` 切或快进版本分支，如 `3.2.0.20261209`）。**没有用户同意，不合并、不推送到框架仓库的 `master`。**
- 推回框架仓库（改动先在本项目提交，再拆出框架目录的历史快进推送，推之前确认能快进、不含本机路径和密钥）：

  ```bash
  git subtree split --prefix=extensions/oops-plugin-framework -b fw-split
  git fetch framework-upstream develop
  git merge-base --is-ancestor FETCH_HEAD fw-split   # 必须能快进，否则停手问用户
  git push framework-upstream fw-split:refs/heads/develop
  git branch -D fw-split
  ```
