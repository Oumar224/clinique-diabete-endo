# Merge queue

Agents and people do not merge into `main` themselves. They label a ready PR `queue`, and one bot merges the labelled PRs one after another. Without it, several PRs merged, rebased or cancelled each other's runs at the same time.

## How a PR gets in

1. The checks are green and the review is done. Then: `gh pr edit <n> --add-label queue`. A fix that must go first, also while `main` is red: `queue:hotfix`.
2. Wait for it with `node scripts/merge-queue/merge-queue.mjs wait <n>`. Exit 0: merged. Exit 1: the queue took it out (`queue:blocked`) and printed the reason; fix the branch, push, add `queue` again. Exit 2: not labelled. Exit 3: GitHub did not answer for 5 minutes. It asks GraphQL every 30 s; never wait with `gh run watch` or `gh pr checks --watch` at their default intervals.
3. After the merge, the work is on `main`; releases/deploys follow the repo's usual process.

Never merge a same-repo PR into `main` by hand. Never cancel a workflow run unless it is an emergency: label the fix `queue:hotfix`, then cancel with `TASKDESK_EMERGENCY=1 gh run cancel <id>  # <reason>`.

## What the bot does (every 30 s)

- **Order**: `queue:hotfix` first, then by the time the label was added.
- **Checks that decide**: the two CI checks of `.github/workflows/ci.yml`: `Typecheck` and `Unit tests`. Both must be there and green on the PR's head commit.
- **Merge as is when it is safe**: checks green and GitHub sees no conflict. When the PR is behind `main`, it is merged without an update as long as `main` changed none of the files it changes (`CHANGELOG.md` excepted). It is a squash merge with `--match-head-commit`, so a push in between is never merged unseen. At most 5 such merges per pass.
- **Update first when files overlap**: the bot merges `main` into the branch in its own clone and pushes (a normal push, so CI runs again), and a later pass merges it. A conflict only in `CHANGELOG.md` is resolved by keeping both sides.
- **Refused by branch rules**: when GitHub refuses the merge by base branch policy, the queue merges `main` into the branch once per commit for fresh checks.
- **Take it out** (`queue` off, `queue:blocked` on, one comment with the reason): any other conflict or red checks.
- **Trunk health**: the newest push run of `ci.yml` on `main` judged by `Typecheck` and `Unit tests`. Red, being re-run or none found: normal merges wait, only `queue:hotfix` goes in, until `main` is green again. A red run is re-run once when it has finished.
- **PRs from forks**: the newest commit needs an approving review; the queue pushes an update to the fork only when the author allows maintainer edits. GitHub holds a fork's CI runs until a maintainer approves them; the queue approves them for reviewed code.
- **Not handled**: PRs whose head is this repository's `main`.
- **Status**: one GitHub issue labelled `merge-queue-status` ("Merge queue") shows what the bot holds and why, and each queued PR's step. `node scripts/merge-queue/merge-queue.mjs status` (read-only) and `inspect <n>` show the same from any checkout with a `gh` login.

## Control

The repository variable `MERGE_QUEUE` steers it from anywhere (`gh` or GitHub's settings page; the bot reads it once its login may):

| Value | Effect |
| --- | --- |
| (unset) | normal |
| `pause <reason>` | merges nothing, no hotfix either |
| `force` | merges while `main` is red |

A `gh` login that may not read repository variables steers it with labels on the status issue instead: `merge-queue:pause` and `merge-queue:force` (a pause, from either, wins). `node scripts/merge-queue/merge-queue.mjs pause <reason>` / `resume` / `force` set both, as far as the login may.

## Where it runs

On an always-on Linux server, as a systemd user service (`cde-merge-queue`) with that user's `gh` login (merges, labels and comments show as that account; a squash commit keeps the PR's author). It runs from the copy `setup.sh` installed, not from a checkout:

```sh
scripts/merge-queue/setup.sh          # from a clean checkout of main: install or update, restart
scripts/merge-queue/setup.sh --off    # stop
journalctl --user -u cde-merge-queue -f
```

The user needs lingering (`loginctl enable-linger <user>`) so the service runs without a login. Repository and trunk: `MERGE_QUEUE_REPO` (default `Oumar224/clinique-diabete-endo`) and `MERGE_QUEUE_TRUNK` (default `main`), in the environment of `setup.sh`; it writes them into the service. The status issue and the queue's PR comments are on GitHub.

State (its clone, runs already re-run, blocked PRs, the status issue) is in `~/.local/state/cde-merge-queue/state.json`. Deleting it is safe. Only one merging process runs at a time (a lock file there).

Limits: a PR behind but sharing no files with `main` is merged without CI on the merged result; a clash turns `main` red, which holds the queue until a `queue:hotfix` fixes it. An error on one PR is shown in its row and, after 3 passes on the same commit, takes it out with the error; a push that carries workflow changes from `main` needs a `gh` login that may write workflows. The queue is a rule, not a lock: an admin who merges by hand goes around it.
