# Developing this plugin

`README.md` says what the plugin does and how its files fit together. This file says how a change gets in.

Every change, documentation included, goes through these steps in order. The main agent runs them and writes no code
itself: one subagent develops, another reviews.

## 1. Feature

Write down what the person asked for and how to tell it works. Ask only what the code can't answer.

## 2. Development: a subagent

Start a development subagent with the feature, how to tell it works, and this file. It:

- works on a branch of its own from an up-to-date `main`, named after the feature (`compact-sidebar`). Use a git
  worktree with its own `npm install --ignore-scripts` where a Pi loads the plugin from this folder: that Pi takes
  whatever is checked out here the next time it applies plugins;
- adds a test for logic, and a line under `## [Unreleased]` in `CHANGELOG.md` for what people will notice;
- leaves the version alone: step 6 sets it;
- runs `npm run format`, `npm run check` and `npm test`. `check` needs the Node version in `package.json`'s `engines`;
- tries a visual change in Chrome and in WebKit, which the Mac app uses, dark and light. It uses a separate Pi
  (`npx pi-roam --dir <temporary folder> --port 0`), with the plugin copied into that folder's `plugins/` without
  `node_modules`, and never the person's own Pi. That Pi keeps running in the background: end with
  `npx pi-roam stop --dir <temporary folder>` and delete the folder.

## 3. Output

The subagent commits and reports what changed and in which files, what it ran with the results, and what it could not
try. The main agent reads the diff against the request, and sends it back if something is missing.

## 4. Pull request

Push the branch and open a pull request to `main`, in English: what changes for people, how it works, what was tested
and what wasn't.

## 5. Review: another subagent

Start a reviewer with a fresh context, never the one that developed the change. Give it the pull request's number, the
request and this file. It reads the whole diff, runs `npm run check` and `npm test` on the branch, and looks for bugs,
missing cases, and claims in the description that don't hold. It changes no code.

It posts its verdict with `gh pr review <number> --comment`, starting with **Approved** or **Changes requested**. GitHub
doesn't let an account approve its own pull request, so this comment is the approval.

- **Changes requested**: the findings go back to the development subagent, then the reviewer looks at the new commits.
- **Approved**, for the latest commit and with CI green: `gh pr merge <number> --merge --delete-branch`.

## 6. Release: after every merge

Each merge gets a release of its own, with the last number of the version one higher (0.1.0, then 0.1.1). A bigger step
only when the person asks. On an up-to-date `main`:

1. `npm version patch --no-git-tag-version` sets `package.json` and `package-lock.json`. Set the same version in
   `plugin.json` and in the `@v…` example of `README.md`.
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>]`. If the merge left nothing there, add the heading with
   one line on what changed.
3. Run `npm run check` and `npm test`.
4. Commit as `Tern look <version>`, push `main`, and wait for its CI to pass. This commit is the only one that goes to
   `main` without a pull request, and gets no release of its own.
5. `git tag -a v<version> -m "Tern look <version>"`, and push the tag.
6. `gh release create v<version> --verify-tag --title <version>`, with that version's part of `CHANGELOG.md` as notes.

## 7. Clean up

After the release, the main agent removes what this change made, in this order. Everything else stays: other branches,
files and processes, and the person's own Pi.

1. Its subagents: stop and archive them.
2. The separate Pis it started: `npx pi-roam stop --dir <temporary folder>`, then delete the folder.
3. Its other temporary files, scripts and screenshots, and the browsers it opened with their profiles.
4. Its worktree: `git worktree remove <folder>`. Git refuses while something in there isn't committed: look at it with
   `git status`, and add `--force` only if none of it is needed.
5. In this folder, on `main`: `git fetch --prune`, then `git pull --ff-only`.
6. Its branch, which `--delete-branch` leaves behind while a worktree uses it. Delete it only if
   `git merge-base --is-ancestor <branch> origin/main` succeeds, as `git branch -d` alone also deletes a branch that is
   pushed but not merged: `git branch -d <branch>`. If `origin/<branch>` is still there, check it the same way, then
   `git push origin --delete <branch>`.

This folder ends on an up-to-date `main`, with nothing of this change in `git status`; the person's own uncommitted work
stays.

Work that stops midway is cleaned up too, except for what is needed to resume: a branch that isn't merged, and its
worktree while something in there isn't committed.

Then tell the person the version, the links to the pull request and the release, and what could not be removed, if
anything.
