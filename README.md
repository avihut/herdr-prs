# Origin for Herdr

![The pane on a repository with an open pull request](preview.png)

A [Herdr](https://herdr.dev) pane for what's on GitHub beside what's in your terminals: the pull requests of the repository you're working in with their checks and worktrees, its issues, and what waits for you. It's built for [daft](https://github.com/avihut/daft), where a repository is a folder of worktrees: every worktree shows the same list, and so does the repository's root folder, which isn't a checkout itself.

- **Pull requests.** The one for the worktree you're in comes first. Each has its labels. Click one to see its checks, failures on top, each with its time and a link to its log.
- **Worktrees without a PR** are listed below them, with where each one stands and the spaces open in it. Click a space's avatar to go there.
- **Branches** keeps the ones with a worktree here, the others here, and the ones only on GitHub apart. Each shows where it stands in three columns, with the signs of `daft list`:
  - **Files** in its worktree: `+` staged, `-` changed, `?` new, `!` in conflict.
  - **GitHub**: `⇡` commits to push, `⇣` commits to pull, never pushed, or deleted there. It asks GitHub what's there now, so it's right even if you haven't fetched. Click the `⇣` to pull.
  - **The default branch**: how many commits it's ahead and behind.
- **[daft](https://github.com/avihut/daft)'s commands** are there too: start a branch, open one in a worktree, update a worktree or all of them, remove one, **Prune** the branches that were merged and deleted on GitHub, and **Sync**, which prunes and then updates the rest. Prune and Sync show which branches are gone from GitHub, and the spaces open in them, before they do anything. Afterwards the pane says what daft did, and what it left alone and why.
- **Start a branch** on an issue makes a worktree for it, on a branch named after it like `12-the-list-is-empty`, and opens a space there.
- **Clone**, on a repository that's only on GitHub, puts it beside your others with `daft clone`. You can change the folder first.
- **View details** shows a pull request without leaving the pane: whether it can be merged and why not, who it's assigned to, its reviewers and their verdicts, the description, and the whole conversation with the comments on the code.
- **Open in a worktree** checks a pull request out with `daft go pr:<number>`, which runs the repository's setup hooks if you've trusted them, then opens a space there. It works for pull requests from forks.
- **Merge, change the base, mark as ready.** Each one asks first. After a merge it can also remove the worktree and delete the branch.
- **About** is the repository's front page: its description, whether it's private or public, what it was forked from, and its README.
- **Issues** of the repository, and **For you**: what waits for you across GitHub.
- **All your projects** are one click on the owner's name away, each with its open pull requests, its branches on origin and its local worktrees. An icon says where each one is: cloned here, here without a remote, only on GitHub, or archived there. Smaller ones after its name say whether it's private or public, and a fork. The button beside the filter picks which of these projects and numbers show. The clones here are the ones daft knows and those in the same folders. Back and forward retrace where you've been in the pane, with the arrows or the mouse's side buttons.
- **No waiting on a switch.** Panes in other tabs and spaces share what's loaded: you see the last data at once while the new data loads.
- A space that isn't in a repository asks which project it's for, and remembers.

## Install

You need the [GitHub CLI](https://cli.github.com), signed in with `gh auth login`. [daft](https://github.com/avihut/daft) is optional: without it a branch only shows how it stands with GitHub, and the buttons that need daft aren't shown.

```sh
git clone https://github.com/avihut/herdr-prs && cd herdr-prs
for m in origin origin-toggle; do
  mkdir -p ~/.config/herdr-app/mods/$m
  cp mods/$m/mod.json ~/.config/herdr-app/mods/$m/
  cp -R mods/$m/. ~/.config/herdr-app/mods/$m/
done
```

`mod.json` goes first on purpose: without it Herdr would dock the mod into your layout.

Then add the key to `~/.config/herdr-app/keys.json`, or run **Show or hide Origin** from the command palette:

```json
{ "global": { "ctrl-shift-g": "mod.open:origin-toggle" } }
```

To remove it, delete the two folders and the key.

## What it runs

It has no server and keeps no token. It runs these programs on the machine the space is on:

| | When | Commands |
| --- | --- | --- |
| Reads | while the pane is on screen | `gh repo view`, `gh pr list`, `gh issue list`, `gh pr view`, `gh issue view`, `gh api graphql`, `gh api notifications`, `git rev-parse`, `gh config get`, `git remote get-url`, `git remote prune --dry-run`, `git for-each-ref`, `git worktree list`, `daft list`, `daft repo list`, `daft --version` |
| Works on one worktree | when you click **Open in a worktree** or a `⇣` | `daft go pr:<number>`, `daft go <branch>`, `git fetch origin <branch>`, `daft update <branch>` |
| Writes | only after you confirm | `gh pr merge`, `gh pr edit --base`, `gh pr ready`, `daft clone`, `daft start`, `daft remove --local`, `daft update --all`, `daft prune`, `daft sync` |

- A merge is pinned to the commit you were shown. If someone pushed since, GitHub refuses it.
- daft never gets `--force`, so it refuses to remove a worktree with uncommitted files or with work that's nowhere else. After a merge, a worktree is removed only once GitHub reports the pull request as merged.
- Branches on GitHub are deleted only by a merge you asked to do that. daft's own settings still count: with `daft.checkout.push` on, a new branch is pushed.
- A new clone's setup hooks don't run until you trust the repository with `daft hooks trust`.
- Links in descriptions, comments and READMEs open only if they're web or mail addresses.
- **Create PR** opens GitHub's own form in the browser.

Pull requests reload every minute, or every 15 seconds while checks run.

## Work on it

```sh
daft clone https://github.com/avihut/herdr-prs && cd herdr-prs/master
mise run test      # what it decides: merging, removing, matching worktrees
mise run check     # loads it in Herdr and draws each of its states
mise run install   # copies it into ~/.config/herdr-app/mods
```

[RECIPE.md](RECIPE.md) describes it well enough to build again from scratch.

## Credits

It combines two MIT-licensed mods: the reading view, issues and **For you** come from [GitHub](https://github.com/cris-achiardi/herdr-mods) by cris-achiardi, and the checks and merging from [Checks](https://github.com/ZachMoreno/herdr-checks) by Zachariah Moreno. Icons are from [Lucide](https://lucide.dev) (ISC, see `mods/origin/LICENSE-lucide.txt`).
