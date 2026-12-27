# Working on Contact Front

Use a separate Git worktree and branch for every coding task. Keep the main checkout available for integration. Announce your branch and the files you own on the local studio board when it is available.

1. Start from the agreed base with `git worktree add -b team/task ../iron-crossing-trees/task main`. Choose a unique branch and directory for your task.
2. Work and test in that directory. Keep generated review materials outside the repository. Commit only your own files and send the commit ID and test results to the integration lead.
3. After the lead verifies integration, check `git status --short` in your worktree. From another checkout, remove your clean worktree with `git worktree remove ../iron-crossing-trees/task` and remove the merged branch with `git branch -d team/task`.

Preserve uncommitted work. Do not force cleanup or remove another contributor’s worktree.
