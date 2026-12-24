# Origin

A pane beside your terminals with the pull requests of the repository you're working in. Each one shows its checks and the worktree it's checked out in, and can be read, opened in a worktree, or merged without leaving the window. Worktrees that have no pull request are listed too, so the pane is useful in a repository that has none. Its issues, your other projects and what waits for you on GitHub are in the same pane.

![Origin](preview.png)

## What you see

The pane is about 552px wide, on the theme's `background`, in the UI font at 13px. Secondary text is 11.5 to 12px in `muted`. Branch and check names use the terminal font at 12px.

1. **Header, 42px.** The owner in `muted` and the repository in semibold, 14px. The owner is a button: it shows all the projects. While a pull request or an issue is read, its number follows and the repository is a button too, back to its list: `owner / repository / #12`. At the right, 26px icon buttons: back to the space's repository (only while another one is shown), open on GitHub, back, forward, refresh (it turns while loading). Those that come and go stand before back and forward, so these two never move.
2. **Tabs, 38px.** Pull requests, Branches, Issues, About and For you, 26px high, the shown one on `selected`. Each count sits in a 16px pill of `foreground` at 12%. Each has a 14px icon before its name. Under 540px there's no room for the names, so all of them are an icon and a count, the shown one too, with the name as a tooltip. A repository that isn't cloned here has no Worktrees. Over the projects there are two: Projects and For you.
3. **The list.**
   - **This worktree**: its pull request, expanded the first time.
   - **Open**, with a count, and how many are failing and running at the right. A row has a 16px status icon (red cross, turning ring, green tick, or the pull request glyph without checks), the title on as many lines as it needs, then number, author, age, lines added and removed, and two of its labels, `+1` for the rest. A label is a 17px pill in its own color, worked out as GitHub does it: solid in light mode, a tint with a lighter text and border in dark mode.
   - Expanded, a row becomes a card: all its labels, the failing and running checks with their times, one line for the rest ("12 passed, 3 skipped", with a down arrow) that opens them and then says "Show fewer" with an up arrow and no status, and a row of buttons.
   - **Worktrees without a PR**: rows like those in **Branches**, under the names of the columns. The spaces open in a worktree are 18px avatars with a status mark.
   - **Closed and merged**, folded.
4. **Branches.** At the top **New branch**, and at the right **Update all**, **Prune** and **Sync**, 26px buttons. Under them a line with the names of three columns: **Files**, **GitHub** and the default branch. Then three groups, so a worktree and a branch are never mixed up: **Worktrees** (a tree icon; the terminal's own first, then the default branch, then those with a space), **Branches**, the ones here without a worktree (a branch icon) and, folded, **Only on GitHub** (a cloud).
   - A row is two lines, 52px. First the icon, the branch in the terminal font, and at the right **Create PR** when it's pushed and has none, its spaces or **Open**, and a 26px remove button, faint with uncommitted files. A branch without a worktree has **Open in a worktree** there.
   - The second line is where it stands, in the columns, with the signs of `daft list` in the terminal font: files `!2` and `-3` in red, `+1` in green, `?4` in `muted`; GitHub `⇡2` in green and `⇣3` in red, or **Never pushed**, **Deleted**, **Differs**; `+15` in green and `-18` in red against the default branch. So green is what the branch has and red what it lacks, as in `daft list`. A faint check says there's nothing. What there is to pull is a button that pulls it, when daft can. After the columns: a rebase that's under way in orange, the pull request with the icon of its state, **Default** or **Sandbox**, and the age.
   - Pointing at a column says it in words. A number that doesn't fit is said shorter, never cut.
5. **One pull request.** Its number ends the path in the header, with copy link. The title at 17px, its state, author, files and lines, then a card with a line each for: the branch and its base, whether it can be merged and why not, the worktree, who it's assigned to, the reviewers with an icon for what each one said last, and the checks. Below it the description as Markdown, then **Conversation** with the comments and reviews, oldest first. Comments on the code are in a box under their review, with the file and line, and folded when resolved. A bar at the bottom says whether it can be merged and has the button. An issue's bar has **Start a branch**, or the branch and its spaces once there is one.
6. **About.** The repository's description at 14px, then in `muted` with 13px icons: private or public, what it was forked from, archived, stars, and its language. Under a line, the README as Markdown, or "No README". Its relative links need the repository's address put before them. Herdr draws no web pictures in Markdown and leaves a gap, so here and in a conversation each one becomes a link with its description.
7. **A confirmation** takes the bar's place, on `surface`: the question, two checkboxes, and two buttons. daft's questions look the same, at the bottom of any tab: one field for a branch's name or a clone's folder, or the branches that are gone from GitHub with their uncommitted files, merged pull request and open spaces.
8. **How it went.** While daft works, a line at the bottom with a turning ring. Then its sum, with a button to close it, and a 12px line with an icon for each branch it changed or left alone.
9. **A space that isn't in a repository** gets "Which project is this space for?" with a filter and the projects. The same list is behind the owner's name. It has two parts: **On this computer**, then **Only on GitHub** with the names in `muted` and the archived ones last.
   - The icon says where a project is: a book when it's cloned here, a laptop when it has no remote, a cloud when it's only on GitHub, a box when it's archived there. After the name, 11px and dimmer: a lock or a globe for private or public, and a fork.
   - A row is one 36px line. At its right, up to three numbers with a 12px icon each and no words: open pull requests, branches on origin, local worktrees. Pointing at one says what it is. Each has a column as wide as its longest number. They are in `muted`, pull requests there are in `foreground`, and a zero is at half strength. A dash stands where GitHub has no answer.
   - A 26px button beside the filter opens a menu that switches each number and each kind of project on or off. It stays open, and names the icons.
10. **Loading.** Bars of `foreground` at 15% stand where the text will be, and pulse: rows for a list, pills for the counts, a card and lines for a pull request, one bar for the facts daft still owes a worktree. "None" shows only once a list has arrived.

## How it behaves

- It follows the terminal that has the focus, or had it last. Clicking in the pane changes nothing.
- Agents' statuses come from the spaces in a worktree: working is a turning ring, blocked and done a filled dot in that color, idle a hollow one. A space without agents has only its avatar.
- Back and forward work as in a browser, over projects, tabs, pull requests and issues. The mouse's side buttons do the same. Moving to a terminal in another repository starts afresh.
- A project picked in a space that isn't in a repository is remembered for it. Picked elsewhere, it shows until you go back or the terminal changes repository.
- A click on a row opens its checks. A click on a check opens its log. Right-click a row to open it on GitHub or copy its link.
- **Clone** stands first among the header's buttons while a repository that's only on GitHub is shown.
- Cloning, starting a branch, removing a worktree, updating all, pruning and syncing ask first. Updating one doesn't: it only moves a branch forward. One of these runs at a time in a repository, in all the panes that show it, and nothing else that writes can start meanwhile.
- Merging, marking as ready and changing the base all ask first. From a row, the button opens the pull request with the question already asked.
- The button names what stands in the way: "4 checks failing", "Conflicts", "Needs review", "Behind its base", "Draft".
- `ctrl-shift-g` opens the pane at the right of the shown tab and closes it.
- Only the icons of running work turn, with `.spin(1300)`. It's drawn about 30 times a second, so the ring has a tail that fades over most of a turn and the steps don't show. These are the only things that turn, and only loading bars pulse, with `.loop()`.
- A card slides open and shut in 200 ms, and when its checks unfold. `.transition("height")` needs numbers on both ends: measure the content with `on_size_change`, and give the box around it that height, or 0.

## Built from

- `mods/origin` is the pane. `lib.js` holds the decisions and imports nothing, so Node can test it. Role `menu` (`props { role: "menu", url }`) is the right-click menu, role `counts` the one for the numbers. `shared("origin.hidden")` lists what is switched off: `prs`, `branches`, `worktrees`, `cloned`, `local`, `github`, `archived`.
- `mods/origin-toggle` draws nothing. It opens or closes the pane, then closes itself. `mod.open` runs it, so a key, a button and the palette share one action.
- From `herdr`: `spaces`, `panes`, `focused`, `exec`, `run`, `theme`, `settings`, `props`, `shared`, `setShared`, `home`, `openOverlay`, `closeOverlay`. Commands: `pane.split`, `pane.close`, `pane.resize`, `space.new`, `space.select`, `mod.open`.
- Programs: `git`, `gh`, and `daft` if it's there, on the space's machine. "For you" always asks this computer's `gh`.
- `shared("space.colors")` gives the avatars the sidebar's colors.

## Watch out

- Keep what was loaded in the module, not in the copy. Herdr makes a copy for each tab, and the module is shared by all of them and outlives them, so a pane opened again shows the last data at once and refreshes it. A closed copy's tasks are dropped: free its loading marks in `close()`, or nothing loads that repository again.
- Ask GitHub about all the projects in one GraphQL query, with an alias for each. It costs one point. `gh` exits with 1 when one of them is gone, but still prints the rest.
- `daft repo list` has no remote for some projects. `git remote get-url origin` knows them all, and expands `insteadOf` shorthands. daft also misses plain clones it was never used in, so look in the folders beside the ones it knows before calling a repository "not cloned".
- A remote can have a repository's old name. Compare with the name GitHub answers with.
- The repository is git's common directory (`git rev-parse --git-common-dir`). `--show-toplevel` fails in a bare root.
- Give `gh` the repository with `-R` for everything after the first call. Without it, `gh pr merge --delete-branch` tries to switch the local branch, which can't work in a worktree.
- With a merge queue, `gh pr merge` succeeds before anything is merged. Ask for the state before removing a worktree.
- A fork's branch can have the name of one of yours. Match worktrees only to pull requests from the repository itself.
- `daft list` takes seconds in a large repository. Show git's list at once and add the facts when they come. Write `--columns=-pr` with the equals sign.
- `daft sync` and `daft prune` have no dry run. `git remote prune origin --dry-run`, and the branches whose upstream git calls `[gone]`, say beforehand which branches they will look at. Set `LC_ALL=C`: git translates both.
- Herdr forgets a program when the pane that ran it closes, and the program goes on. Have daft leave what it said in a folder, and let the pane that is open when it's done read it. Otherwise a sync ends unseen, or a second one starts on top of it.
- In the middle of a rebase `git worktree list` calls a worktree detached. `daft list` still knows its branch, so match the two by folder.
- `daft list -a` took 7 seconds with 118 branches on GitHub, `-b` half a second. The ones only on GitHub come from GitHub itself, which also tells what was pushed since the last fetch.
- `daft sync` exits with 1 when one worktree couldn't be updated. Read its lines, not its code.
- `daft update` (1.28) says `[updated]` for a branch that has diverged too, and leaves it alone. Only when a branch moved do git's own indented lines follow.
- `daft start` takes a branch and a base. Give both: in a bare root there's no current branch to start from.
- Text from GitHub is anyone's. Cut it before a pattern searches it, bound the patterns, and open only web and mail links.
- A hidden pane's timers keep running, and a pane isn't told its own id (`props()` is null). Herdr draws only what's on screen, so start every call from `render` and let the timer only ask for a redraw.
- A click in the pane moves the focus to it, and it has no folder. Keep the last terminal's, or the list jumps to another repository.
- `herdr-app check` draws only the first frame, so `scripts/check.js` draws each state with made-up data, four at a time: a frame has a time limit.
- Limits: the 50 newest of each list, 20,000 characters of a description or comment.

## Done when

- `mise run test` and `mise run check` pass.
- In a repository's bare root and in two of its worktrees, the list is the same, and the worktree's own pull request is on top.
- In a repository without pull requests, its worktrees show.
- **Open in a worktree** makes the worktree, runs its hooks and shows a space in it.
- On a repository with a branch that was merged and deleted on GitHub, one that was only deleted, one with an uncommitted file and one that is behind: **Sync** removes the first, updates the last, keeps the others and says why.
- Merging with both boxes ticked leaves no worktree, no local branch and no branch on GitHub. With an uncommitted file, the worktree stays and the question says why.
