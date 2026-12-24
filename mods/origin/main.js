// What is at the origin of the repository the focused terminal is in: its pull requests with their
// checks and worktrees, its issues, your other projects, and what waits for you on GitHub.
// Every worktree of a repository shows the same list, and so does its bare root.
// Reads with `gh`, `git` and `daft`. It writes when you open or update a worktree, and what `confirmView` and `askView` ask about.
// Role "menu" (props { role: "menu", url }) is a row's right-click menu, role "counts" the one that picks
// which projects show, and which numbers beside them.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Button, Checkbox, Input, InputState, TextView } from "gpui-base";
import { spaces, panes, focused, exec, run, theme, settings, props, shared, setShared, home, openOverlay, closeOverlay } from "herdr";
import { checks, count, overall, plural, span, ago, blocker, methods, canWrite, repoFolder, worktrees, treeOf, treeFor, uncommitted, keeps, compareUrl, carryOut, visit, step, githubRepo, countsQuery, countsFrom, toggled, labelColors, isDark, isName, notHere, withClones, login, reviewers, conversation, ABOUT, aboutOf, absolute, unpictured, cut, isWeb, usualFolder, branchFor, daftSays, branches, REFS, headsQuery, headsFrom } from "./lib.js";

const MOD = "origin", WIDTH = 552;
const LIMIT = 50; // rows asked of each list
const BODY = 20000; // characters of a description or comment drawn
const TIMEOUT = 30000, HOOKS = 600000; // daft runs a repository's setup hooks, which install things
const RUNNING = 15000, IDLE = 60000, SLOW = 120000; // reload after: checks running, nothing running, the rest
const TURN = 1300; // ms for a spinner's turn. Herdr draws 30 steps a second, so a quicker one is seen to jump
const SLIDE = 200; // ms for a pull request's card to open or close
const REPO = "nameWithOwner,url,defaultBranchRef,viewerPermission,deleteBranchOnMerge,squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed,issues,description,visibility,isFork,parent,isArchived,stargazerCount,primaryLanguage";
const OPEN = "number,title,author,state,isDraft,headRefName,headRefOid,baseRefName,isCrossRepository,url,updatedAt,additions,deletions,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,labels";
const READ = { prs: `${OPEN},body,createdAt,changedFiles,comments,reviews,reviewRequests,assignees`, issues: "number,title,body,author,state,createdAt,updatedAt,labels,comments,url" };
// Comments on the code, which gh pr view doesn't have. shortcut: the first 100 threads and 50 comments in each, page when that's too few
const THREADS = "query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100){nodes{id isResolved isOutdated path line originalLine comments(first:50){nodes{author{login} body createdAt pullRequestReview{id}}}}}}}}";
const THREAD = "[.data.repository.pullRequest.reviewThreads.nodes[]|{id,resolved:.isResolved,outdated:.isOutdated,path,line:(.line//.originalLine),comments:[.comments.nodes[]|{author,body,createdAt,review:.pullRequestReview.id}]}]";
const NAMES = { prs: "Pull requests", worktrees: "Branches", issues: "Issues", about: "About", foryou: "For you" };
const GLYPHS = { prs: "pr", worktrees: "branch", issues: "issue", about: "repo", foryou: "user" };
const NAMED = 540, NARROW = 450; // under these widths the tabs have no room for their names, and the buttons over the worktrees little for a margin
const REVIEW = { APPROVED: ["Approved", "ansi2"], CHANGES_REQUESTED: ["Changes requested", "ansi1"], REVIEW_REQUIRED: ["Review required", "muted"] };
// A reviewer's verdict: icon, color, words.
const VERDICT = {
  APPROVED: ["circle-check", (t) => t.ansi2, "approved"], CHANGES_REQUESTED: ["circle-x", (t) => red(t), "asked for changes"], COMMENTED: ["comment", (t) => t.muted, "commented"],
  DISMISSED: ["circle-minus", (t) => t.muted, "reviewed, since dismissed"], REQUESTED: ["clock", (t) => t.muted, "hasn't reviewed yet"],
};

// "For you": open issues and pull requests in any repository that wait on the signed-in person.
const GROUPS = [["review", "Review requested", "is:pr review-requested:@me"], ["mentions", "Mentioned", "mentions:@me"], ["assigned", "Assigned to you", "assignee:@me"], ["mine", "Your pull requests", "is:pr author:@me"]];
const CLAIM = ["review", "mentions", "mine", "assigned"]; // an item in several searches shows in the first of these
const QUERY = `query(${GROUPS.map(([id]) => `$${id}:String!`).join(",")}){${GROUPS.map(([id]) => `${id}:search(query:$${id},type:ISSUE,first:${LIMIT}){nodes{...I}}`).join(" ")}}
fragment I on Node{__typename ... on Issue{number title url state updatedAt author{login} repository{nameWithOwner} labels(first:5){nodes{name color}}}
... on PullRequest{number title url state updatedAt isDraft reviewDecision author{login} repository{nameWithOwner} labels(first:5){nodes{name color}} commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}`;

// Who can see a repository on GitHub, and whether it's a fork: icon and words.
const marks = ({ visibility, fork } = {}) => [
  ...(visibility ? [{ PUBLIC: ["globe", "Public"], INTERNAL: ["lock", "Internal"] }[visibility] ?? ["lock", "Private"]] : []),
  ...(fork ? [["fork", fork === true ? "A fork" : `Forked from ${fork}`]] : []),
];

// The numbers beside a project: id, icon, name in the menu, and what one says when pointed at.
const COUNTS = [
  ["prs", "pr", "Open pull requests", (n) => plural(n, "open pull request")],
  ["branches", "branch", "Branches on origin", (n) => `${n} ${n === 1 ? "branch" : "branches"} on origin`],
  ["worktrees", "worktree", "Local worktrees", (n) => plural(n, "local worktree")],
];
// Where a project is: id, icon, name in the menu, and what the icon says when pointed at.
const KINDS = [
  ["cloned", "repo", "Cloned here", "Cloned here"],
  ["local", "laptop", "No remote", "Only here, without a remote"],
  ["github", "cloud", "Only on GitHub", "Only on GitHub, not cloned here"],
  ["archived", "archive", "Archived", "Archived on GitHub, not cloned here"],
];
const kindOf = (p) => p.kind ?? (p.remote === "" ? "local" : "cloned");
const hidden = () => shared("origin.hidden") ?? []; // the ids switched off, of COUNTS and KINDS

// Each folder given, then each clone beside one, with its remote and number of worktrees. daft lists only the
// repositories it has been used in, and not the remote of every one. A link to a clone isn't another one. git gives a remote as it would use it.
const CLONES = `say() { printf '%s\\t%s\\t%s\\n' "$1" "$(git -C "$1" remote get-url origin 2>/dev/null)" "$(git -C "$1" worktree list 2>/dev/null | grep -vc '(bare)$')"; }
for p; do say "$p"; done
for p; do dirname "$p"; done | sort -u | while IFS= read -r up; do for d in "$up"/*/; do if [ -d "$d.git" ] && [ ! -L "\${d%/}" ]; then say "\${d%/}"; fi; done; done`;
// Branches here that were on GitHub and aren't any more. Asks GitHub, and changes nothing.
const GONE = `export LC_ALL=C; gone=$(git remote prune origin --dry-run) || exit 1
{ printf '%s\\n' "$gone" | sed -n 's/.*\\[would prune\\] origin\\///p'; git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads | sed -n 's/ \\[gone\\]$//p'; } | sort -u |
while IFS= read -r b; do if git show-ref -q --verify "refs/heads/$b"; then printf '%s\\n' "$b"; fi; done`;
const MINE = `query($endCursor:String){viewer{repositories(first:100,after:$endCursor,ownerAffiliations:OWNER,orderBy:{field:NAME,direction:ASC}){pageInfo{hasNextPage endCursor}
nodes{name isArchived ${ABOUT}}}}}`;

// A space's avatar color by its stored name, as the sidebars that draw avatars have it.
const AVATAR = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

const icon = (name, size, color) => svg(`mods/${MOD}/${name}.svg`).size(size).flex_none().text_color(color);
const mono = () => settings().font_family ?? "JetBrains Mono";
// By the background: settings().dark is the computer's appearance, and a light theme can be on in a dark one.
// Herdr forgets a program when the pane that ran it closes, though the program goes on. So daft leaves what it
// said in a folder of its own, by number, and the pane that is there when it's done reads it.
const RUN = `d="\${TMPDIR:-/tmp}/origin-daft-$1"; shift; mkdir -m 700 "$d" || exit 1
daft "$@" </dev/null >"$d/out" 2>"$d/err"; echo $? >"$d/now" && mv "$d/now" "$d/code"`;
const SAID = `d="\${TMPDIR:-/tmp}/origin-daft-$1"
while :; do # in a shared /tmp, a folder of someone else's isn't daft's
  [ -O "$d" ] && [ ! -L "$d" ] || { echo "error: What daft said was lost when the pane closed." >&2; exit 1; }
  [ -f "$d/code" ] && break; sleep 0.2
done
cat "$d/out"; cat "$d/err" >&2; code=$(cat "$d/code"); rm "$d/out" "$d/err" "$d/code"; rmdir "$d"; exit "$code"`;
const mainOf = (r) => r.repo?.defaultBranchRef?.name || r.facts.find((f) => f.is_default_branch)?.name || null;
const ranked = (trees, rank) => trees.map((w) => [rank(w), w]).sort((a, b) => a[0] - b[0]).map(([, w]) => w);
const red = (t) => (isDark(t.background) ? t.ansi9 : t.ansi1); // plain red is hard to read on black

// What went wrong, for a person.
function explain(e) {
  const text = String(e?.message ?? e).trim(), line = text.split("\n").find((l) => l.trim())?.trim() ?? "";
  if (/timed? ?out/i.test(text)) return { title: "GitHub didn't answer", body: "The request timed out. Refresh to try again." };
  if (e?.missing) return { title: "GitHub CLI not found", body: "Install gh from cli.github.com, then run gh auth login." };
  if (/gh auth login|not logged in|authentication/i.test(text)) return { title: "Not signed in to GitHub", body: "Run gh auth login in a terminal, then refresh." };
  if (/no git remotes|none of the git remotes|not a github|could not resolve to a repository/i.test(text)) return { title: "Not on GitHub", body: "This repository has no GitHub remote, so only its worktrees show." };
  return { title: "Couldn't load from GitHub", body: line.slice(0, 300) };
}

// What was loaded. Module code is shared by every copy of the pane and outlives them, so one in another tab or
// space, or opened again, shows what the last one had at once and refreshes it. Each key is `this.<key>` in a copy.
const KEPT = {
  repos: new Map(), found: new Map(), details: new Map(), // by place, by terminal folder, by "owner/name#number"
  projects: null, away: null, awayError: null, projectsOn: null, projectsAt: 0, machines: new Map(), // those here and only on GitHub, for one machine, and the other machines' put aside
  inbox: null, inboxError: null, inboxAt: 0, inboxLoading: null, unread: new Set(),
};

export default class Origin extends View {
  init(_props, cx) {
    const start = props() ?? {};
    this.menu = Boolean(start.role);
    if (this.menu) { this.at = 0; this.handle = cx.focus_handle(); this.handle.focus(); return; }
    this.tab = NAMES[localStorage.getItem("tab")] ? localStorage.getItem("tab") : "prs";
    this.pins = JSON.parse(localStorage.getItem("pins") ?? "{}"); // space -> the repository picked for it
    this.natural = this.r = undefined; // the terminal's repository and the one shown. undefined: looking, null: not in one
    this.all = false; // the projects are shown, to pick one
    this.trail = { past: [], future: [] };
    this.open = this.detail = this.detailError = this.confirm = this.ask = this.busy = null;
    this.notes = {}; this.at = 0;
    this.turned = new Set(); // threads opened or closed by hand
    this.tall = new Map(); this.folding = new Map(); // by a pull request's url: its card's height, and "open" or "shut" while that starts or runs
    this.query = InputState.new({ placeholder: "Find a project" });
    this.query.on("change", (_e, cx) => { this.at = 0; cx.notify(); });
    this.query.on("submit", (_e, cx) => this.choose(this.matching()[this.at], cx));
    this.field = InputState.new(); // what a question of askView needs typed
    this.field.on("change", (_e, cx) => cx.notify());
    this.field.on("submit", (_e, cx) => this.answer(cx));
    cx.timer.every(3000, (cx) => cx.notify()); // render starts what is due
  }

  // Herdr drops what a closed copy had running, so another copy must be free to start it again.
  async close() {
    for (const r of this.repos.values()) { if (r.loading === this) r.loading = null; if (r.reading === this) { r.reading = null; r.treesNext = 0; } if (r.work?.by === this) r.work.by = null; }
    if (this.inboxLoading === this) { this.inboxLoading = null; this.inboxAt = 0; }
    if (this.listing) this.projectsAt = 0;
  }

  // Where the terminal looked at last is. This pane has no folder, so a click in it changes nothing.
  place() {
    const f = focused(), space = spaces().find((s) => s.active), all = panes(), pane = all.find((p) => p.pane === f?.pane);
    if (pane && !pane.terminal && this.last?.tab === pane.tab) return this.last;
    const term = pane?.terminal ? pane : all.find((p) => p.tab === f?.tab && p.terminal);
    const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
    return (this.last = { tab: f?.tab, space: space?.id, cwd: term?.cwd || f?.cwd || space?.folder || null, on });
  }

  // Called by render alone: Herdr draws only what is on screen, so a pane in another tab or
  // a hidden window asks GitHub for nothing, though its timer runs on. What it starts can't call
  // cx.notify() before its first await: Herdr refuses that while drawing.
  tick(cx) {
    this.locate(cx);
    const r = this.r, now = Date.now(), { on } = this.last;
    if ((this.all || r === null) && (this.projectsOn !== on || now - this.projectsAt > SLOW)) this.loadProjects(on, cx);
    if (r && !r.loading && now >= r.next) this.load(r, cx);
    if (r && !r.reading && now >= r.treesNext) this.readTrees(r, cx);
    if (r?.work?.on && !r.work.by) { r.work.by = this; cx.spawn(async (cx) => { await this.finish(r); cx.notify(); }); } // the pane that started it closed
    if (!this.inboxLoading && now - this.inboxAt > (this.tab === "foryou" ? SLOW : HOOKS)) this.loadInbox(cx);
  }

  repo(on, place) {
    const key = JSON.stringify([on, place]), away = isName(place);
    if (!this.repos.has(key)) this.repos.set(key, { folder: away ? null : place, name: away ? place : null, daft: undefined, on, repo: null, prs: [], closed: [], issues: [], trees: [], facts: [], expanded: new Set(), all: new Set(), next: 0, slowAt: 0, treesNext: 0 });
    return this.repos.get(key);
  }

  // Finds the repository of the terminal looked at. Another worktree of the same one changes nothing,
  // and neither does a project picked by hand until the terminal is in another repository.
  locate(cx) {
    const { cwd, on, space } = this.place(), where = JSON.stringify([cwd, on, this.pins[space] ?? null]);
    if (where === this.where) return;
    this.where = where; this.cwd = cwd;
    const known = this.found.get(where);
    if (known !== undefined) this.settle(on, known);
    if (known) return; // a folder that isn't in a repository can become one, so ask again
    cx.spawn(async (cx) => {
      await null;
      const git = cwd ? await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }).catch(() => null) : null;
      const at = git?.code === 0 ? { folder: repoFolder(git.stdout.trim()) } : this.pins[space] ? { folder: this.pins[space], pinned: true } : null;
      this.found.set(where, at);
      if (this.where === where) { this.settle(on, at); cx.notify(); }
    });
  }
  settle(on, at) {
    const natural = at ? this.repo(on, at.folder) : null;
    this.pinned = Boolean(at?.pinned);
    if (natural !== this.natural && natural !== this.r) {
      this.trail = { past: [], future: [] };
      this.show({ tab: this.tab, all: false, r: natural, ...(this.open?.repo ? { open: this.open, detail: this.detail } : { open: null, detail: null }) });
    }
    this.natural = natural;
  }

  // ---- where you are in the pane, and back and forward through it

  here() { return { tab: this.tab, all: this.all || this.r === null, r: this.r, open: this.open, detail: this.detail }; }
  show(view) { Object.assign(this, view); this.detailError = this.confirm = this.ask = null; this.more = false; }
  go(view, cx) { visit(this.trail, this.here()); this.show({ ...this.here(), ...view }); cx.notify(); }
  // Whether what's shown is another repository's than the one the space's terminal is in.
  elsewhere() { const own = this.natural; return Boolean(own) && (this.open?.repo ? this.open.repo !== own.repo?.nameWithOwner : this.r !== own); }
  home(cx) { this.go({ all: false, open: null, detail: null, r: this.natural, tab: this.tab === "foryou" ? "prs" : this.tab }, cx); }
  travel(to, cx) {
    const view = step(this.trail, this.here(), to);
    if (!view) return;
    this.show(view);
    if (view.open) this.reread(cx);
    cx.notify();
  }
  reread(cx) { const { r, open } = this; cx.spawn(async (cx) => { await this.read(r, open); cx.notify(); }); }

  // Runs a program on the repository's machine and gives what it printed, or rejects with why it failed.
  async call(on, program, args, options) {
    let result;
    try { result = await exec(program, args, { on, timeout: TIMEOUT, ...options }); }
    catch (e) { throw Object.assign(new Error(String(e?.message ?? e)), { missing: true }); }
    if (result.code !== 0) throw new Error((result.stderr || result.stdout).replace(/\x1b\[[\d;]*m/g, "").trim() || `${program} failed`);
    return result.stdout;
  }
  async gh(r, args) { return JSON.parse(await this.call(r.on, "gh", args, { cwd: r.folder ?? undefined })); }

  load(r, cx, force) {
    if (r.loading) return;
    r.loading = this;
    const slow = force || !r.repo || Date.now() - r.slowAt > SLOW;
    cx.spawn(async (cx) => {
      try {
        if (slow) { r.repo = await this.gh(r, ["repo", "view", ...(r.name ? [r.name] : []), "--json", REPO]); r.slowAt = Date.now(); }
        const list = (kind, state, fields) => this.gh(r, [kind, "list", "-R", r.repo.nameWithOwner, "--state", state, "--limit", String(LIMIT), "--json", fields]);
        await Promise.all([
          list("pr", "open", OPEN).then((prs) => { r.prs = prs.map((pr) => ({ ...pr, checks: checks(pr.statusCheckRollup) })); r.listed = true; cx.notify(); }),
          slow && list("pr", "closed", "number,title,state,author,headRefName,isCrossRepository,url,mergedAt,closedAt,labels").then((closed) => { r.closedListed = true; r.closed = closed.map((pr) => ({ ...pr, updatedAt: pr.mergedAt || pr.closedAt })); }),
          slow && list("issue", "open", "number,title,author,labels,updatedAt,url,state").then((issues) => { r.issues = issues; r.issuesListed = true; r.issuesError = null; }, (e) => { r.issuesError = explain(e).body; }),
          slow && this.readme(r),
        ]);
        r.error = null;
        if (this.r === r && this.open && !this.open.repo) await this.read(r, this.open);
      } catch (e) { r.error = explain(e); }
      finally {
        r.loading = null;
        r.next = Date.now() + (r.prs.some((pr) => count(pr.checks, "pending") || pr.mergeable === "UNKNOWN") ? RUNNING : IDLE);
        cx.notify();
      }
    });
  }

  async readme(r) {
    try {
      const { path, text } = await this.gh(r, ["api", `repos/${r.repo.nameWithOwner}/readme`, "-q", '{path,text:(.content|gsub("\\n";"")|@base64d)}']);
      r.readme = unpictured(absolute(cut(text, BODY), r.repo.url, path)); r.readmeError = null;
    } catch (e) {
      if (/HTTP 404/.test(e.message)) { r.readme = ""; r.readmeError = null; } else r.readmeError = explain(e).body;
    }
  }

  // The clone here of a repository on GitHub, or the one there.
  named(name) {
    const here = this.projects?.find((p) => p.origin?.name === name);
    return here ? this.repo(this.projectsOn, here.path) : this.repo(null, name);
  }

  // git names the worktrees at once; daft's facts about them take seconds in a large repository.
  readTrees(r, cx) {
    r.reading = this; r.treesNext = Infinity; // a change to them meanwhile makes it 0
    cx.spawn(async (cx) => {
      const from = Date.now();
      try {
        r.daft ||= await this.call(r.on, "daft", ["--version"]).then(() => true, (e) => !e.missing);
        if (!r.folder) return;
        await this.relist(r); cx.notify();
        const facts = async () => { r.facts = JSON.parse(await this.call(r.on, "daft", ["list", "-b", "--columns=-pr", "--format", "json"], { cwd: r.folder, timeout: 60000 })); await this.relist(r); };
        await Promise.all([r.daft && facts(), this.readHeads(r).then((heads) => { r.heads = heads; return this.readBranches(r); })]);
      } catch {} // it's asked again
      finally { r.reading = null; r.treesRead = true; if (r.treesNext === Infinity) r.treesNext = Date.now() + Math.max(30000, 10 * (Date.now() - from)); cx.notify(); }
    });
  }
  async relist(r) {
    const [list] = await Promise.all([this.call(r.on, "git", ["worktree", "list", "--porcelain"], { cwd: r.folder }), this.readBranches(r)]);
    r.trees = worktrees(list, r.facts, r.folder);
  }
  async readBranches(r) { const refs = await this.call(r.on, "git", REFS, { cwd: r.folder }); r.branches = branches(refs, r.heads ?? null); }
  // What GitHub has right now, so a branch's state isn't as old as the last fetch. Asks about origin: `gh repo view` can mean a fork's parent.
  async readHeads(r) {
    try {
      const repo = githubRepo((await this.call(r.on, "git", ["remote", "get-url", "origin"], { cwd: r.folder })).trim());
      return repo && headsFrom((await this.gh(r, ["api", "graphql", "-f", `query=${headsQuery(repo, r.branches.here.map((b) => b.remote).filter(Boolean))}`])).data.repository);
    } catch { return null; }
  }

  loadProjects(on, cx) {
    if (this.projectsOn !== on) {
      const { projects, away, awayError } = this;
      this.machines.set(this.projectsOn, { projects, away, awayError });
      Object.assign(this, { projects: null, away: null, awayError: null, ...this.machines.get(on) });
    }
    this.projectsOn = on; this.projectsAt = Date.now(); this.listing = true;
    cx.spawn(async (cx) => {
      const asked = this.mine(on).then((list) => ({ list }), (e) => ({ error: explain(e) }));
      const known = await this.call(on, "daft", ["repo", "list", "--format", "json"]).then((out) => JSON.parse(out).filter((p) => !p.removed_at && p.worktrees), () => []); // no worktrees: it's gone from the disk
      if (this.projectsOn !== on) return;
      const before = new Map(this.projects?.map((p) => [p.path, p.origin]));
      if (!this.projects && known.length) { this.projects = known; cx.notify(); }
      const projects = (await this.clones(on, known).catch(() => known)).map((p) => ({ ...p, origin: before.get(p.path) })); // undefined: on its way
      if (this.projectsOn !== on) return;
      this.projects = projects;
      cx.notify();
      const repos = projects.map((p) => githubRepo(p.remote ?? "")), counts = await this.counted(on, repos).catch(() => countsFrom(repos)), { list, error } = await asked;
      if (this.projectsOn !== on) return;
      projects.forEach((p, i) => { p.origin = counts[i] && counts[i].prs === undefined ? p.origin ?? counts[i] : counts[i]; });
      if (list) this.away = notHere(list, projects.map((p) => p.origin?.name));
      else this.away ??= [];
      this.awayError = error ?? null; this.listing = false;
      cx.notify();
    });
  }

  async clones(on, known) {
    const seen = [...this.repos.values()].filter((r) => r.on === on && r.folder).map((r) => r.folder); // without daft, they say where to look
    return withClones(known, await this.call(on, "sh", ["-c", CLONES, "sh", ...new Set([...known.map((p) => p.path), ...seen])]));
  }
  async counted(on, repos) {
    if (!repos.some(Boolean)) return countsFrom(repos);
    // Not call(): gh fails when one repository is gone, and still prints the others.
    const { stdout } = await exec("gh", ["api", "graphql", "-f", `query=${countsQuery(repos)}`], { on, timeout: TIMEOUT });
    return countsFrom(repos, JSON.parse(stdout).data);
  }
  // Every repository that is yours on GitHub.
  async mine(on) {
    const out = await this.call(on, "gh", ["api", "graphql", "--paginate", "-f", `query=${MINE}`, "-q", ".data.viewer.repositories.nodes[]"]);
    return out.split("\n").filter(Boolean).map((line) => JSON.parse(line)).map((r) => ({
      name: r.name, nameWithOwner: r.nameWithOwner, path: r.nameWithOwner, kind: r.isArchived ? "archived" : "github", worktrees: 0,
      origin: aboutOf(r),
    })).sort((a, b) => (a.kind === "archived") - (b.kind === "archived")); // the archived last
  }

  loadInbox(cx) {
    this.inboxLoading = this; this.inboxAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const { data } = JSON.parse(await this.call(null, "gh", ["api", "graphql", "-f", `query=${QUERY}`, ...GROUPS.flatMap(([id, , q]) => ["-f", `${id}=is:open archived:false ${q} sort:updated-desc`])]));
        const seen = new Set(), inbox = {};
        for (const id of CLAIM) inbox[id] = (data[id]?.nodes ?? []).filter((n) => n?.url && !seen.has(n.url) && seen.add(n.url)).map((n) => ({
          ...n, kind: n.__typename === "PullRequest" ? "prs" : "issues", repo: n.repository.nameWithOwner, labels: n.labels?.nodes ?? [],
          rollup: { SUCCESS: "pass", FAILURE: "fail", ERROR: "fail", PENDING: "pending", EXPECTED: "pending" }[n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state] ?? "none",
        }));
        this.inbox = inbox; this.inboxError = null;
        // Failing here only loses the unread marks.
        const unread = await this.call(null, "gh", ["api", "notifications", "--paginate", "-q", '.[] | select(.subject.url != null) | .subject.url | capture("repos/(?<r>[^/]+/[^/]+)/(issues|pulls)/(?<n>[0-9]+)$") | "\\(.r)#\\(.n)"']).catch(() => "");
        this.unread = new Set(unread.split("\n"));
      } catch (e) { this.inboxError = explain(e); }
      finally { this.inboxLoading = null; cx.notify(); }
    });
  }

  async read(r, open) {
    const repo = open.repo ?? r.repo.nameWithOwner, on = open.repo ? null : r.on, pr = open.kind === "prs", [owner, name] = repo.split("/"), args = [open.kind === "prs" ? "pr" : "issue", "view", String(open.number), "-R", repo, "--json", READ[open.kind]];
    try {
      const [raw, threads] = (await Promise.all([this.call(on, "gh", args), pr ? this.call(on, "gh", ["api", "graphql", "-f", `owner=${owner}`, "-f", `name=${name}`, "-F", `number=${open.number}`, "-f", `query=${THREADS}`, "-q", THREAD]) : "[]"])).map((out) => JSON.parse(out));
      const said = (c) => ({ ...c, body: unpictured(cut(c.body ?? "", BODY)) });
      const detail = { ...said(raw), comments: raw.comments.map(said), reviews: raw.reviews?.map(said), threads: threads.map((th) => ({ ...th, comments: th.comments.map(said) })), checks: checks(raw.statusCheckRollup) }, key = `${repo}#${open.number}`;
      this.details.delete(key); this.details.set(key, detail);
      if (this.details.size > LIMIT) this.details.delete(this.details.keys().next().value);
      if (this.open === open) { this.detail = detail; this.detailError = null; }
    } catch (e) { if (this.open === open && !this.detail) this.detailError = explain(e).body; }
  }

  pick(kind, item, cx, confirm = null) {
    // An item from "For you" keeps its own repository, unless that is the one shown.
    const open = { kind, number: item.number, item, repo: item.repo === this.r?.repo?.nameWithOwner ? undefined : item.repo };
    const before = this.details.get(`${open.repo ?? this.r.repo.nameWithOwner}#${open.number}`);
    this.go({ open, detail: before ? { ...before, ...item } : null }, cx); // the list's own facts are newer
    this.confirm = confirm;
    this.reread(cx);
  }

  listed() { const off = hidden(); return [...(this.projects ?? []), ...(this.away ?? [])].filter((p) => !off.includes(kindOf(p))); }
  matching() {
    const text = this.query.value().trim().toLowerCase();
    return this.listed().filter((p) => p.name.toLowerCase().includes(text));
  }

  // A space whose terminals aren't in a repository remembers the project. Elsewhere it's a look at another one.
  choose(project, cx) {
    if (!project) return;
    if (this.natural === null || this.pinned) {
      this.pins[this.place().space] = project.path;
      localStorage.setItem("pins", JSON.stringify(this.pins));
    }
    this.query.set_value(""); this.query.blur(); this.at = 0;
    this.go({ all: false, open: null, detail: null, r: this.repo(this.projectsOn, project.path) }, cx);
  }

  // ---- actions

  // The spaces with a terminal in each worktree, worked out once per frame: every
  // read of spaces() and panes() copies the whole list.
  spacesByTree() {
    const found = new Map(), { on, trees } = this.r, folders = new Map();
    for (const p of panes()) if (p.cwd) folders.set(p.tab, [...(folders.get(p.tab) ?? []), p.cwd]);
    for (const s of spaces()) {
      if ((s.machine ?? null) !== on) continue;
      const live = s.tabs.flatMap((tab) => folders.get(tab.id) ?? []);
      for (const tree of new Set((live.length ? live : [s.folder]).map((folder) => treeOf(folder, trees)))) if (tree) found.set(tree, [...(found.get(tree) ?? []), s]);
    }
    return found;
  }
  spacesOn(tree) { return this.byTree.get(tree) ?? []; }

  openSpace(tree) { run("space.new", { name: tree.branch ?? tree.path.split("/").pop(), folder: tree.path, machine: this.r.on ?? "" }); }

  // daft makes the worktree, on a fork's branch too, and runs the repository's setup hooks.
  openTree(r, pr, cx) {
    if (!this.idle(r)) return;
    this.busy = { number: pr.number, text: "Making its worktree" }; delete this.notes[pr.number];
    cx.spawn(async (cx) => {
      try {
        const before = new Set(r.trees.map((w) => w.path));
        await this.call(r.on, "daft", ["go", `pr:${pr.number}`], { cwd: r.folder, timeout: HOOKS });
        await this.relist(r); r.treesNext = 0;
        const tree = r.trees.find((w) => !before.has(w.path)) ?? r.trees.find((w) => w.branch === pr.headRefName);
        if (!tree) throw new Error("daft finished, but there's no worktree on this branch.");
        if (this.r === r) this.openSpace(tree);
      } catch (e) { this.notes[pr.number] = e.missing ? "daft isn't installed here." : e.message; }
      finally { this.busy = null; cx.notify(); }
    });
    cx.notify();
  }

  act(r, pr, act, cx) {
    if (!this.idle(r)) return;
    this.busy = { number: pr.number, text: { merge: "Merging", ready: "Marking as ready", base: "Changing the base" }[act.kind] };
    this.confirm = null; delete this.notes[pr.number];
    cx.spawn(async (cx) => {
      try { this.notes[pr.number] = await carryOut((program, args, options) => this.call(r.on, program, args, { timeout: 120000, ...options }), { repo: r.repo.nameWithOwner, folder: r.folder }, pr, act); }
      catch (e) { this.notes[pr.number] = e.message; }
      finally { this.busy = null; r.treesNext = 0; this.load(r, cx, true); cx.notify(); }
    });
    cx.notify();
  }

  // What the confirmation starts with. Anything that could lose work starts unticked or isn't offered.
  askMerge(r, pr, method) {
    const tree = treeFor(pr, r.trees), others = r.prs.filter((p) => p.baseRefName === pr.headRefName);
    const keep = tree && r.daft ? keeps(tree) : null;
    return {
      kind: "merge", method, keep, others, tree: tree && r.daft && !keep ? tree : null,
      removeTree: Boolean(tree && r.daft && !keep && !this.spacesOn(tree).length),
      canDelete: !pr.isCrossRepository && !r.repo.deleteBranchOnMerge, deleteBranch: !pr.isCrossRepository && !r.repo.deleteBranchOnMerge && !others.length,
    };
  }

  // ---- daft's own commands, one at a time in a repository for all the panes that show it

  idle(r) { return !this.busy && !r.work?.on; }

  // `says`: what it's doing, what it did, and that it couldn't. `quiet`: when all went well there's nothing to tell.
  // When it went well, `made` runs in any case, `after` only if this pane is still open. `first` has to work before daft starts.
  daft(r, args, says, cx, { cwd = r.folder, quiet, first, made, after } = {}) {
    if (!this.idle(r)) return;
    const id = String(Date.now());
    this.ask = null; r.work = { on: true, by: this, id, text: says[0], says, quiet, made };
    cx.spawn(async (cx) => {
      const failed = await Promise.resolve(first?.()).then(() => exec("sh", ["-c", RUN, "sh", id, ...args], { cwd, on: r.on, timeout: HOOKS })).then((out) => (out.code ? out.stderr.trim() || "Couldn't keep what daft said" : null), (e) => (/No such file/.test(e?.message) ? `There's no folder ${cwd}` : e)); // sh is always there
      if (await this.finish(r, failed)) after?.(cx);
      cx.notify();
    });
    cx.notify();
  }
  async finish(r, failed) {
    const { id, says, quiet, made } = r.work;
    let work, well = false;
    try {
      if (failed) throw failed;
      const out = await exec("sh", ["-c", SAID, "sh", id], { on: r.on, timeout: HOOKS }), { sum, lines } = daftSays(out);
      well = out.code === 0;
      work = { lines, state: lines.some((l) => l.state === "fail") ? "fail" : well ? "pass" : "skip", text: sum ?? says[well ? 1 : 2] };
    } catch (e) { work = { lines: [{ state: "fail", text: String(e?.message ?? e) }], state: "fail", text: says[2] }; }
    if (well) made?.();
    if (r.folder) await this.relist(r).catch(() => {});
    r.work = quiet && !work.lines.length ? null : work;
    r.treesNext = this.projectsAt = 0;
    return well;
  }
  update(r, tree, cx) { this.daft(r, ["update", tree.branch], [`Updating ${tree.branch}`, `Updated ${tree.branch}`, `Couldn't update ${tree.branch}`], cx); }

  // Makes the worktree of a branch that has none and opens a space in it. daft doesn't find a branch that wasn't fetched.
  checkOut(r, branch, there, cx) {
    this.daft(r, ["go", "--", branch], [`Making a worktree for ${branch}`, "Made its worktree", `Couldn't make a worktree for ${branch}`], cx, { quiet: true,
      first: there ? () => this.call(r.on, "git", ["fetch", "origin", `+refs/heads/${branch}:refs/remotes/origin/${branch}`], { cwd: r.folder, timeout: 120000 }) : undefined,
      after: () => { const tree = r.trees.find((w) => w.branch === branch); if (tree && this.r === r) this.openSpace(tree); } });
  }

  // Fills the question's field and moves the keyboard there: now, and once it has been drawn.
  type(text, cx) { this.field.set_value(text); this.field.focus(); cx.timer.after(150, () => { if (this.ask) this.field.focus(); }); }

  // Opens a question about a repository at the bottom of the pane, and finds out what it has to say.
  question(r, kind, cx, more = {}) {
    const ask = this.ask = { r, kind, ...more };
    this.confirm = null;
    if (kind === "start") this.type(more.name ?? "", cx);
    if (kind === "clone") cx.spawn(async (cx) => {
      const [paths, home, ssh] = await Promise.all([
        this.call(r.on, "daft", ["repo", "list", "--format", "json"]).then((out) => JSON.parse(out).filter((p) => !p.removed_at && p.worktrees).map((p) => p.path), () => []),
        this.call(r.on, "sh", ["-c", 'printf %s "$HOME"']).catch(() => ""),
        this.call(r.on, "gh", ["config", "get", "git_protocol", "-h", "github.com"]).then((out) => out.trim() === "ssh", () => false),
      ]);
      const name = r.repo?.nameWithOwner ?? r.name, folder = usualFolder(paths) ?? home;
      Object.assign(ask, { home, url: ssh ? `git@github.com:${name}.git` : `https://github.com/${name}.git` });
      if (this.ask === ask) this.type(home && folder.startsWith(`${home}/`) ? `~${folder.slice(home.length)}` : folder, cx);
      cx.notify();
    });
    if (kind === "prune" || kind === "sync") cx.spawn(async (cx) => {
      try { ask.gone = (await this.call(r.on, "sh", ["-c", GONE], { cwd: r.folder })).split("\n").filter(Boolean); } catch (e) { ask.error = explain(e).body; }
      cx.notify();
    });
    cx.notify();
  }

  // The folder typed for a clone, in full.
  into() { return this.field.value().trim().replace(/^~(?=\/|$)/, this.ask.home).replace(/(.)\/+$/, "$1"); }
  ready() {
    const { kind, r, gone, url } = this.ask;
    return this.idle(r) && ({ start: () => Boolean(this.field.value().trim()), clone: () => Boolean(url) && this.into().startsWith("/"), prune: () => Boolean(gone), sync: () => Boolean(gone) }[kind]?.() ?? true);
  }
  answer(cx) {
    if (!this.ask || !this.ready()) return;
    const { kind, r, tree, url } = this.ask, typed = this.field.value().trim(), base = mainOf(r), short = tree?.branch ?? tree?.path.split("/").pop();
    this.field.blur();
    if (kind === "start") this.daft(r, ["start", "--", typed, ...(base ? [base] : [])], [`Making ${typed}`, `Made ${typed}`, `Couldn't make ${typed}`], cx, { quiet: true, after: () => {
      const tree = r.trees.find((w) => w.branch === typed);
      if (tree && this.r === r) this.openSpace(tree);
    } });
    if (kind === "clone") {
      const into = this.into(), name = url.slice(url.lastIndexOf("/") + 1, -4), place = `${into === "/" ? "" : into}/${name}`;
      // The same record goes on as the clone's, so nothing it has loaded is asked again.
      this.daft(r, ["clone", "--", url], [`Cloning ${name}`, `Cloned ${name}`, `Couldn't clone ${name}`], cx, { cwd: into, quiet: true, made: () => { r.folder = place; this.repos.set(JSON.stringify([r.on, place]), r); }, after: (cx) => {
        for (const space of Object.keys(this.pins)) if (this.pins[space] === r.name) this.pins[space] = place;
        localStorage.setItem("pins", JSON.stringify(this.pins));
        if (this.r === r && !this.open) this.go({ tab: "worktrees" }, cx);
      } });
    }
    // Never with --force, so daft refuses what isn't safely on GitHub. --local: the branch there stays.
    if (kind === "remove") this.daft(r, ["remove", "--local", tree.path], [`Removing ${short}`, `Removed ${short}`, `Couldn't remove ${short}`], cx);
    if (kind === "update") this.daft(r, ["update", "--all"], ["Updating the worktrees", "Updated", "Couldn't update"], cx);
    if (kind === "prune") this.daft(r, ["prune"], ["Pruning", "Nothing to prune", "Couldn't prune"], cx);
    if (kind === "sync") this.daft(r, ["sync"], ["Syncing with GitHub", "In sync", "Couldn't sync"], cx);
  }

  openIn(tree) { const on = tree ? this.spacesOn(tree) : []; return on.length ? `${on.map((s) => s.name).join(", ")} ${on.length === 1 ? "is" : "are"} open in it.` : ""; }

  // ---- pieces

  button(id, label, t, { primary, disabled, onClick }) {
    return Button.new(id).h(26).px(10).flex().flex_none().items_center().justify_center().rounded(7).border_1().text_size(12).font_medium().disabled(Boolean(disabled))
      .bg(primary ? t.solid : t.background).text_color(primary ? t.solid_foreground : disabled ? t.muted : t.foreground).border_color(primary ? t.solid : t.border)
      .when(!disabled, (e) => e.cursor_pointer().hover((s) => (primary ? s.opacity(0.85) : s.bg(t.hover))).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
      .child(label);
  }

  iconButton(id, name, label, t, onClick, { spin, off } = {}) {
    const glyph = svg(`mods/${MOD}/${name}.svg`).size(14);
    return Button.new(id).size(26).flex().flex_none().items_center().justify_center().rounded(6).text_color(off ? t.border : t.muted).accessibility_label(label).tooltip(label).disabled(Boolean(off))
      .when(!off, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })).child(spin ? glyph.spin(TURN) : glyph);
  }

  // Stands in for text that is on its way, in the place and size the text will have.
  bar(width, t, height = 9) { return div().w(width).max_w("100%").h(height).rounded(4).bg(`${t.foreground}26`).loop("opacity", { from: 0.35, to: 1, period: 1600 }); }
  lines(says, t) { return v_flex().id("waiting-text").accessibility_label(says).gap(11).children(["96%", "88%", "92%", "54%"].map((width) => this.bar(width, t))); }
  waiting(what, t, rows = 4) {
    return v_flex().id("waiting").accessibility_label(`Loading ${what}`).children([230, 290, 190, 260, 210, 270].slice(0, rows).map((width, i) => h_flex().px(8).py(9).gap(10).items_start()
      .child(this.bar(15, t, 15).flex_none().rounded(8)).child(v_flex().flex_1().min_w(0).gap(9).pt(3).child(this.bar(width, t, 10)).child(this.bar(90 + (i % 3) * 30, t, 8)))));
  }
  // A count on its own surface. null: it's on its way.
  pill(n, t) {
    if (n === null) return this.bar(22, t, 16).flex_none().rounded(8);
    return div().flex_none().h(16).min_w(16).px(5).flex().items_center().justify_center().rounded(8).bg(`${t.foreground}1f`).text_size(10.5).text_color(t.foreground).child(String(n));
  }

  stateIcon(state, t, size) {
    if (state === "pending") return icon("spinner", size, t.working).spin(TURN);
    const [name, color] = { pass: ["circle-check", t.ansi2], fail: ["circle-x", red(t)], skip: ["circle-minus", t.muted], none: ["pr", t.muted] }[state];
    return icon(name, size, color);
  }

  // A space on a worktree: its avatar and its agents' status. Click to go there.
  chip(s, key, t) {
    const color = (shared("space.colors") ?? {})[s.id] ?? "ansi6";
    return Button.new(`${key}-${s.id}`).h(26).pl(4).pr(s.status ? 7 : 4).gap(6).flex().flex_none().items_center().rounded(7).border_1().border_color(t.border).cursor_pointer()
      .accessibility_label(`Go to ${s.name}`).tooltip(s.status ? `${s.name}: ${s.status}` : s.name).hover((e) => e.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); run("space.select", { id: s.id }); })
      .child(div().size(18).flex().items_center().justify_center().rounded(5).bg(color.startsWith("#") ? color : AVATAR[color] ?? t[color]).text_color("#ffffff").text_size(10.5).font_semibold().child([...s.name][0]?.toUpperCase() ?? "?"))
      .when(s.status === "working", (e) => e.child(icon("spinner", 11, t.working).spin(TURN)))
      .when(Boolean(s.status) && s.status !== "working", (e) => e.child(div().size(7).rounded(4).border_1().border_color(s.status === "idle" ? t.muted : t[s.status]).when(s.status !== "idle", (d) => d.bg(t[s.status]))));
  }
  chips(tree, key, t) {
    const on = this.spacesOn(tree);
    return on.length ? on.slice(0, 3).map((s) => this.chip(s, key, t)) : [this.button(`${key}-open`, "Open", t, { onClick: () => this.openSpace(tree) })];
  }

  heading(text, n, t, right = []) {
    return h_flex().h(32).px(8).gap(6).flex_none().items_center().text_size(12).text_color(t.muted)
      .child(div().font_medium().child(text)).child(div().text_size(11).child(String(n ?? ""))).child(div().flex_1()).children(right);
  }

  changes(pr, t) { return pr.additions === undefined ? [] : [div().text_color(t.ansi2).child(`+${pr.additions}`), div().text_color(red(t)).child(`−${pr.deletions}`)]; }

  checkRows(pr, t) {
    const all = this.r.all.has(pr.number), urgent = pr.checks.filter((c) => c.state === "fail" || c.state === "pending"), rest = pr.checks.length - urgent.length;
    const said = [["pass", "passed"], ["skip", "skipped"]].filter(([s]) => count(pr.checks, s)).map(([s, word]) => `${count(pr.checks, s)} ${word}`).join(", ");
    const row = (c) => {
      const took = c.completedAt && c.startedAt ? Date.parse(c.completedAt) - Date.parse(c.startedAt) : c.state === "pending" && c.startedAt ? Date.now() - Date.parse(c.startedAt) : 0;
      return h_flex().id(`check-${pr.number}-${c.name}`).h(25).px(4).gap(9).flex_none().items_center().rounded(5)
        .when(Boolean(c.url), (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); cx.open_url(c.url); }))
        .child(this.stateIcon(c.state, t, 13)).child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(12).child(c.name))
        .when(took >= 1000 && c.state !== "skip", (e) => e.child(div().flex_none().text_size(11.5).text_color(t.muted).child(span(took))));
    };
    return v_flex()
      .children((all ? pr.checks : urgent).map(row))
      .when(rest > 0, (e) => e.child(h_flex().id(`checks-${pr.number}`).h(25).px(4).gap(9).flex_none().items_center().rounded(5).cursor_pointer().hover((s) => s.bg(t.hover)).text_size(12).text_color(t.muted)
        .on_click((_e, cx) => { cx.stop_propagation(); if (!this.r.all.delete(pr.number)) this.r.all.add(pr.number); cx.notify(); })
        .child(all ? div().size(13).flex_none() : this.stateIcon(count(pr.checks, "pass") ? "pass" : "skip", t, 13)).child(div().flex_1().child(all ? "Show fewer" : said)).child(icon(all ? "chevron-up" : "chevron-down", 12, t.muted))))
      .when(!pr.checks.length, (e) => e.child(div().h(25).px(4).text_size(12).text_color(t.muted).child("No checks")));
  }

  // What can be done with a pull request next: merge it, mark it ready, or why neither.
  next(r, pr, t, ask) {
    const why = blocker(pr), ways = methods(r.repo), id = `next-${pr.number}`;
    if (!canWrite(r.repo)) return [];
    if (pr.isDraft) return [this.button(id, "Ready for review", t, { disabled: !this.idle(r), onClick: (cx) => ask(cx, { kind: "ready" }) })];
    if (why || !ways.length) return [this.button(id, why ?? "Merging is off", t, { disabled: true })];
    return [this.button(id, ways[0].label, t, { primary: this.idle(r), disabled: !this.idle(r), onClick: (cx) => ask(cx, this.askMerge(r, pr, ways[0])) })];
  }

  worktreeButtons(r, pr, t) {
    const tree = treeFor(pr, r.trees);
    if (tree) return this.chips(tree, `tree-${pr.number}`, t);
    return r.folder && r.daft ? [this.button(`tree-${pr.number}`, "Open in a worktree", t, { disabled: !this.idle(r), onClick: (cx) => this.openTree(r, pr, cx) })] : [];
  }

  note(pr, t) {
    const busy = this.busy?.number === pr.number ? this.busy.text : null, note = this.notes[pr.number];
    if (!busy && !note) return [];
    return [h_flex().gap(8).items_start().text_size(12).text_color(busy ? t.muted : red(t)).children(busy ? [icon("spinner", 13, t.working).spin(TURN)] : []).child(div().flex_1().min_w(0).child(busy ?? note))];
  }

  // Opens or closes a pull request's card. A closing one stays drawn until it has slid shut.
  fold(r, pr, cx) {
    const was = this.folding.get(pr.url);
    if (r.expanded.delete(pr.number)) {
      this.folding.set(pr.url, "shut");
      cx.timer.after(SLIDE + 50, (cx) => { if (this.folding.get(pr.url) === "shut" && !r.expanded.has(pr.number)) { this.folding.delete(pr.url); cx.notify(); } });
    } else {
      r.expanded.add(pr.number);
      if (was === "shut") this.folding.delete(pr.url); else this.folding.set(pr.url, "open"); // at 0 until it's measured
    }
    cx.notify();
  }

  // Herdr slides between two heights given as numbers, so the card's content is measured and the box around it given that.
  slide(pr, body) {
    const height = this.folding.has(pr.url) ? 0 : this.tall.get(pr.url);
    return v_flex().id(`pr-card-${pr.number}`).flex_none().overflow_hidden().when(height !== undefined, (e) => e.h(height)).transition("height", { duration: SLIDE, easing: "ease-out" })
      .child(body.id(`pr-body-${pr.number}`).flex_none().on_size_change((size, cx) => {
        this.tall.set(pr.url, Math.ceil(size.height / settings().zoom));
        if (this.folding.get(pr.url) === "open") this.folding.delete(pr.url);
        cx.notify();
      }));
  }

  prRow(r, pr, t) {
    const open = r.expanded.has(pr.number), card = open || this.folding.has(pr.url), review = REVIEW[pr.reviewDecision];
    return v_flex().id(`pr-${pr.number}`).flex_none().rounded(9).border_1().border_color(card ? t.border : t.background).when(card, (e) => e.bg(t.surface))
      .child(h_flex().id(`pr-head-${pr.number}`).px(8).py(8).gap(10).items_start().rounded(8).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => this.fold(r, pr, cx)).on_mouse_down("right", (_e, cx) => this.menuFor(pr, cx))
        .child(div().pt(1).flex_none().child(this.stateIcon(overall(pr.checks), t, 16)))
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(div().font_medium().child(pr.title))
          .child(h_flex().flex_wrap().gap(8).items_center().text_size(11.5).text_color(t.muted).child(`#${pr.number}`).child(login(pr.author)).child(ago(pr.updatedAt)).children(this.changes(pr, t))
            .when(pr.isDraft, (e) => e.child("Draft")).when(Boolean(review) && pr.reviewDecision !== "REVIEW_REQUIRED", (e) => e.child(div().text_color(t[review[1]]).child(review[0])))
            .when(pr.baseRefName !== r.repo.defaultBranchRef.name, (e) => e.child(`into ${pr.baseRefName}`)).children(this.labels(pr.labels, open ? Infinity : 2))))
        .child(div().pt(2).flex_none().child(icon(open ? "chevron-down" : "chevron-right", 13, t.muted))))
      .when(card, (e) => e.child(this.slide(pr, v_flex()
        .child(v_flex().pl(32).pr(8).pb(7).child(this.checkRows(pr, t)))
        .children(this.note(pr, t).map((n) => div().pl(36).pr(10).pb(8).child(n)))
        .child(h_flex().px(8).py(8).gap(6).items_center().flex_wrap().border_t(1).border_color(t.border)
          .child(this.button(`read-${pr.number}`, "View details", t, { onClick: (cx) => this.pick("prs", pr, cx) })).children(this.worktreeButtons(r, pr, t)).child(div().flex_1())
          .children(this.next(r, pr, t, (cx, confirm) => this.pick("prs", pr, cx, confirm)))))));
  }

  // ---- branches: the ones with a worktree here, the others here, and the ones only on GitHub

  // Where a branch stands, in three columns with daft's own signs. Each is null when it can't be told, a check when there's nothing.
  standing(r, { branch, tree }, t) {
    const f = tree ? tree.facts : r.facts.find((f) => f.kind === "branch" && f.name === branch), gh = branch ? r.branches?.here.find((b) => b.name === branch)?.stands : null, main = mainOf(r), waiting = (known) => (known || r.treesRead ? null : this.bar(34, t, 8));
    const sign = (said, color) => div().flex_none().font_family(mono()).text_color(color).child(said), even = () => icon("check", 12, t.muted);
    const cell = (id, width, says, parts) => div().id(`${id}-${tree?.path ?? branch}`).w(width).flex_none().h(18).flex().items_center().gap(this.narrow ? 4 : 6).overflow_hidden().when(Boolean(says), (e) => e.tooltip(says).accessibility_label(says)).children(parts);
    const kinds = f && tree ? [[f.conflicted, "!", red(t), "in conflict"], [f.staged, "+", t.ansi2, "staged"], [f.unstaged, "-", red(t), "changed"], [f.untracked, "?", t.muted, "new"]].filter(([n]) => n) : [];
    // A number that doesn't fit is said shorter: a cut one is another number.
    const few = (n) => (n > (this.narrow ? 999 : 9999) ? `${Math.floor(n / 1000)}k` : n), full = kinds.map(([n, mark]) => mark + n).join(" ").length > (this.narrow ? 7 : 15);
    const pull = gh?.pull || gh?.more, news = gh?.more ? (gh.pull ? `more than ${plural(gh.pull, "commit")}` : "new commits") : plural(gh?.pull, "commit"), [files, github, base] = this.widths();
    const stand = !gh ? [null, [waiting(r.branches)].filter(Boolean)] : gh.none ? ["It was never pushed to GitHub", ["Never pushed"]] : gh.gone ? ["GitHub doesn't have it any more", ["Deleted"]] : gh.differs ? ["GitHub has a branch of this name with other commits, and neither follows the other", [sign("Differs", t.ansi3)]]
      : !gh.push && !pull ? ["The same as on GitHub", [even()]]
        : [[gh.push && `${plural(gh.push, "commit")} to push`, pull && `${news} on GitHub to pull`].filter(Boolean).join(", "), [...(gh.push ? [sign(`⇡${few(gh.push)}`, pull ? t.ansi3 : t.ansi2)] : []), ...(pull ? [this.pullSign(r, tree, gh.pull ? `⇣${few(gh.pull)}${gh.more ? "+" : ""}` : "⇣new", gh, news, t)] : [])]];
    return h_flex().flex_none().gap(8).items_center().text_size(11.5).text_color(t.muted)
      .when(r.daft !== false, (e) => e.child(cell("files", files, kinds.length ? kinds.map(([n, , , word]) => `${n} ${word}`).join(", ") : f && tree ? "No uncommitted files" : null, !tree ? [] : !f ? [waiting()].filter(Boolean) : full ? [div().text_color(red(t)).child(plural(few(uncommitted(tree)), "file"))] : kinds.length ? kinds.map(([n, mark, color]) => sign(`${mark}${n}`, color)) : [even()])))
      .child(cell("github", github, ...stand))
      .when(r.daft !== false, (e) => e.child(!f ? cell("base", base, null, [waiting(!tree && r.facts.length)].filter(Boolean)) : branch === main || f.ahead === null ? cell("base", base, null, [])
        : cell("base", base, f.ahead || f.behind ? [f.ahead && `${plural(f.ahead, "commit")} that ${main} doesn't have`, f.behind && `${f.behind} behind it`].filter(Boolean).join(", ") : `The same as ${main}`, f.ahead || f.behind ? [f.ahead && `+${few(f.ahead)}`, f.behind && `-${few(f.behind)}`].filter(Boolean).map((said) => sign(said, t.muted)) : [even()])));
  }
  // What there is to pull is the button that pulls it, where daft can: it leaves a branch alone that has commits of its own.
  pullSign(r, tree, said, gh, news, t) {
    const can = Boolean(tree?.branch && r.daft && !gh.push && !uncommitted(tree) && this.idle(r));
    return !can ? div().flex_none().font_family(mono()).text_color(gh.push ? t.ansi3 : t.foreground).child(said)
      : Button.new(`pull-${tree.path}`).h(18).px(6).flex().flex_none().items_center().rounded(5).border_1().border_color(t.border).font_family(mono()).text_color(t.foreground).cursor_pointer().hover((s) => s.bg(t.hover)).tooltip(`Pull ${news}`).accessibility_label(`Pull ${news} into ${tree.branch}`)
        .on_click((_e, cx) => { cx.stop_propagation(); this.update(r, tree, cx); }).child(said);
  }
  widths() { return this.narrow ? [54, 74, 62] : [108, 88, 80]; }
  columnNames(r, t) {
    const [files, github, base] = this.widths(), name = (width, said) => div().w(width).flex_none().truncate().child(said);
    return h_flex().flex_none().h(22).pl(33).gap(8).items_center().text_size(11).text_color(t.muted).when(r.daft !== false, (e) => e.child(name(files, "Files"))).child(name(github, "GitHub")).when(r.daft !== false, (e) => e.child(name(base, mainOf(r) ?? "Base")));
  }
  prLink(pr, id, t, how = pr.state) { return h_flex().id(id).flex_none().gap(4).items_center().cursor_pointer().text_color(t.muted).hover((s) => s.text_color(t.foreground)).tooltip(`${how}: ${pr.title}`).accessibility_label(`Read pull request ${pr.number}, ${how.toLowerCase()}`).on_click((_e, cx) => { cx.stop_propagation(); this.pick("prs", pr, cx); }).child(icon(pr.mergedAt ? "merged" : pr.closedAt ? "circle-x" : "pr", 12, pr.mergedAt ? t.ansi5 : pr.closedAt ? red(t) : t.ansi2)).child(`#${pr.number}`); }

  // A branch here: `tree` is its worktree, if it has one. `own`: in the list of branches, where a worktree can be removed too.
  treeRow(r, { branch, tree }, t, own) {
    const f = tree?.facts, key = tree?.path ?? branch, name = branch ?? tree.path.split("/").pop(), files = uncommitted(tree), main = Boolean(branch) && branch === mainOf(r), idle = this.idle(r);
    const mine = [{ branch }], open = branch && r.prs.find((pr) => treeFor(pr, mine)), past = main || !branch ? null : r.closed.find((pr) => treeFor(pr, mine));
    const age = f?.last_commit_age ?? r.facts.find((f) => f.kind === "branch" && f.name === branch)?.last_commit_age, stands = r.branches?.here.find((b) => b.name === branch)?.stands;
    const create = tree && r.repo && !main && stands && !stands.none && !stands.gone && !stands.differs && !stands.push && f?.ahead > 0 && !open && !past?.mergedAt;
    const tail = [f?.operation ? div().flex_none().text_color(t.ansi3).child({ rebase: "Rebasing", merge: "Merging", "cherry-pick": "Picking", revert: "Reverting", bisect: "Bisecting" }[f.operation] ?? f.operation) : null,
      open ? this.prLink(open, `pr-${key}`, t, "Open") : past ? this.prLink(past, `pr-${key}`, t, past.mergedAt ? "Merged" : "Closed") : null, main ? "Default" : f?.is_sandbox ? "Sandbox" : null, this.narrow ? null : age].filter(Boolean);
    return v_flex().id(`wt-${key}`).flex_none().px(8).py(4)
      .child(h_flex().h(26).gap(10).items_center().child(icon(tree ? "worktree" : "branch", 15, t.muted)).child(div().id(`name-${key}`).flex_1().min_w(0).truncate().font_family(mono()).text_size(12).tooltip(tree?.path ?? name).child(name))
        .child(h_flex().flex_none().gap(6).when(Boolean(create), (e) => e.child(this.button(`create-${key}`, "Create PR", t, { onClick: (cx) => cx.open_url(compareUrl(r.repo, branch)) })))
          .children(tree ? this.chips(tree, `wt-${key}`, t) : r.daft ? [this.button(`out-${key}`, "Open in a worktree", t, { disabled: !idle, onClick: (cx) => this.checkOut(r, branch, false, cx) })] : [])
          .when(Boolean(own && tree && r.daft), (e) => e.child(main ? div().size(26) : this.iconButton(`remove-${key}`, "trash", files ? `${plural(files, "file")} uncommitted, so it can't be removed` : "Remove this worktree", t, (cx) => this.question(r, "remove", cx, { tree }), { off: !idle || files })))))
      .child(h_flex().pl(25).gap(8).items_center().overflow_hidden().child(this.standing(r, { branch, tree }, t)).child(h_flex().flex_1().min_w(0).gap(8).overflow_hidden().text_size(11.5).text_color(t.muted).children(tail)));
  }
  thereRow(r, { name, date }, t) {
    const open = r.prs.find((pr) => treeFor(pr, [{ branch: name }]));
    return h_flex().id(`there-${name}`).flex_none().h(38).px(8).gap(10).items_center().child(icon("cloud", 15, t.muted)).child(div().id(`name-${name}`).flex_1().min_w(0).truncate().font_family(mono()).text_size(12).tooltip(name).child(name))
      .child(h_flex().flex_none().gap(8).text_size(11.5).text_color(t.muted).children([open ? this.prLink(open, `pr-there-${name}`, t, "Open") : null, date ? ago(date) : null].filter(Boolean)))
      .when(Boolean(r.daft), (e) => e.child(this.button(`out-${name}`, this.narrow ? "Open" : "Open in a worktree", t, { disabled: !this.idle(r), onClick: (cx) => this.checkOut(r, name, true, cx) })));
  }

  // Every branch of the repository, and what daft does with all of them.
  treeList(r, t) {
    const here = treeOf(this.cwd, r.trees), main = mainOf(r), idle = this.idle(r), row = (tree) => ({ tree, branch: tree.branch }), taken = new Set(r.trees.map((w) => w.branch));
    const others = ranked(r.trees.filter((w) => w !== here), (w) => (w.branch && w.branch === main ? 0 : this.spacesOn(w).length ? 1 : 2)), rest = r.branches?.here.filter((b) => !taken.has(b.name)) ?? [], there = r.branches?.there ?? [];
    const action = (kind, label) => this.button(`daft-${kind}`, label, t, { disabled: !idle, onClick: (cx) => this.question(r, kind, cx) }), gap = () => div().h(8).flex_none();
    return v_flex().flex_1().min_h(0)
      .when(Boolean(r.daft), (e) => e.child(h_flex().flex_none().flex_wrap().px(this.narrow ? 8 : 16).pt(12).pb(6).gap(6).items_center().child(action("start", "New branch")).child(div().flex_1()).child(action("update", "Update all")).child(action("prune", "Prune")).child(action("sync", "Sync"))))
      .when(r.trees.length > 0, (e) => e.child(div().flex_none().px(8).pt(2).border_b(1).border_color(t.border).child(this.columnNames(r, t))))
      .child(v_flex().id("origin-trees").flex_1().min_h(0).overflow_y_scrollbar().px(8).pb(6).gap(2)
        .when(Boolean(here), (e) => e.child(this.heading("This worktree", "", t)).child(this.treeRow(r, row(here), t, true)).child(gap()))
        .when(others.length > 0, (e) => e.child(this.heading(here ? "Other worktrees" : "Worktrees", others.length, t)).children(others.map((w) => this.treeRow(r, row(w), t, true))))
        .when(rest.length > 0, (e) => e.child(gap()).child(this.heading("Branches without a worktree", rest.length, t)).children(rest.map((b) => this.treeRow(r, { branch: b.name }, t, true))))
        .when(there.length > 0, (e) => e
          .child(h_flex().id("origin-there").mt(6).h(34).px(8).gap(6).flex_none().items_center().border_t(1).border_color(t.border).cursor_pointer().text_size(12).text_color(t.muted).hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => { r.showThere = !r.showThere; cx.notify(); })
            .child(icon(r.showThere ? "chevron-down" : "chevron-right", 12, t.muted)).child(div().font_medium().child("Only on GitHub")).child(div().text_size(11).child(`${there.length}${r.branches.more ? "+" : ""}`)))
          .children(r.showThere ? there.map((b) => this.thereRow(r, b, t)) : []))
        .when(!r.trees.length && !rest.length, (e) => e.child(r.treesRead ? div().p(8).text_color(t.muted).child("No branches") : this.waiting("branches", t))));
  }

  prList(r, t) {
    const here = treeOf(this.cwd, r.trees), mine = here && r.prs.find((pr) => treeFor(pr, [here])), others = r.prs.filter((pr) => pr !== mine);
    if (mine && r.seen !== mine.number) { r.seen = mine.number; r.expanded.add(mine.number); }
    const taken = new Set(r.prs.map((pr) => treeFor(pr, r.trees)).filter(Boolean));
    const rank = (w) => (w === here ? 0 : this.spacesOn(w).length ? 1 : 2);
    const known = r.repo || r.error || r.facts.length; // which branch is the default one
    const trees = !known ? [] : ranked(r.trees, rank).filter((w) => !taken.has(w) && !w.facts?.is_default_branch && (!r.repo || w.branch !== r.repo.defaultBranchRef.name));
    const running = others.filter((pr) => overall(pr.checks) === "pending").length, failing = others.filter((pr) => overall(pr.checks) === "fail").length;
    const loading = !r.listed && !r.error; // an empty list that never arrived isn't "none"
    return v_flex().id("origin-list").flex_1().min_h(0).overflow_y_scrollbar().px(8).py(6).gap(2)
      .when(Boolean(r.error), (e) => e.child(this.message(r.error, t)))
      .when(Boolean(mine), (e) => e.child(this.heading("This worktree", "", t)).child(this.prRow(r, mine, t)).child(div().h(8).flex_none()))
      .when(others.length > 0, (e) => e.child(this.heading("Open", others.length >= LIMIT ? `${LIMIT}+` : others.length, t, [
        ...(failing ? [div().text_color(red(t)).child(`${failing} failing`)] : []), ...(running ? [div().text_color(t.working).child(`${running} running`)] : [])])).children(others.map((pr) => this.prRow(r, pr, t))))
      .when(loading, (e) => e.child(this.waiting("pull requests", t)))
      .when(!loading && !r.error && !r.prs.length, (e) => e.child(h_flex().h(40).px(8).gap(10).flex_none().items_center().text_color(t.muted).child(icon("pr", 15, t.muted)).child("No open pull requests")))
      .when(trees.length > 0, (e) => e.child(div().h(6).flex_none()).child(this.heading("Worktrees without a PR", trees.length, t)).child(this.columnNames(r, t)).children(trees.map((w) => this.treeRow(r, { tree: w, branch: w.branch }, t))))
      .when(r.closed.length > 0 || (r.listed && !r.closedListed && !r.error), (e) => e
        .child(h_flex().id("origin-closed").mt(6).h(34).px(8).gap(6).flex_none().items_center().border_t(1).border_color(t.border).cursor_pointer().text_size(12).text_color(t.muted).hover((s) => s.text_color(t.foreground))
          .on_click((_e, cx) => { r.showClosed = !r.showClosed; cx.notify(); })
          .child(icon(r.showClosed ? "chevron-down" : "chevron-right", 12, t.muted)).child(div().font_medium().child("Closed and merged")).child(r.closedListed ? div().text_size(11).child(r.closed.length >= LIMIT ? `Last ${LIMIT}` : String(r.closed.length)) : this.bar(24, t, 8)))
        .children(!r.showClosed ? [] : r.closedListed ? r.closed.map((pr) => this.itemRow("prs", pr, t, "closed")) : [this.waiting("closed pull requests", t, 3)]));
  }

  // ---- issues and "For you"

  stateOf(kind, d, t) {
    if (kind === "issues") return d.state === "CLOSED" ? ["Closed", t.ansi5, "issue-closed"] : ["Open", t.ansi2, "issue"];
    return d.state === "MERGED" ? ["Merged", t.ansi5, "merged"] : d.state === "CLOSED" ? ["Closed", red(t), "pr"] : d.isDraft ? ["Draft", t.muted, "pr-draft"] : ["Open", t.ansi2, "pr"];
  }

  label(l) {
    const c = labelColors(l.color || "ededed", isDark(theme().background));
    return h_flex().flex_none().h(17).px(6).items_center().rounded(9).border_1().border_color(c.border).bg(c.bg).text_size(10.5).font_medium().text_color(c.text).child(div().max_w(120).truncate().child(l.name));
  }

  labels(list = [], most = 2) { return [...list.slice(0, most).map((l) => this.label(l)), ...(list.length > most ? [`+${list.length - most}`] : [])]; }

  itemRow(kind, it, t, group) {
    const [, color, name] = this.stateOf(kind, it, t), fresh = it.repo && this.unread.has(`${it.repo}#${it.number}`), review = REVIEW[it.reviewDecision];
    return h_flex().id(`${group}-${it.url}`).flex_none().px(8).py(7).gap(10).items_start().rounded(7).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.pick(kind, it, cx)).on_mouse_down("right", (_e, cx) => this.menuFor(it, cx))
      .child(div().pt(1).flex_none().child(it.rollup && it.rollup !== "none" ? this.stateIcon(it.rollup, t, 15) : icon(name, 15, color)))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().min_w(0).gap(7).items_center().child(div().min_w(0).truncate().child(it.title)).when(Boolean(fresh), (e) => e.child(div().id(`new-${it.url}`).size(7).flex_none().rounded(4).bg(t.accent).tooltip("Unread on GitHub"))))
        .child(h_flex().flex_wrap().gap(8).items_center().text_size(11.5).text_color(t.muted).child(`${it.repo ?? ""}#${it.number}`).child(login(it.author)).child(ago(it.updatedAt))
          .when(Boolean(review) && it.reviewDecision !== "REVIEW_REQUIRED", (e) => e.child(div().text_color(t[review[1]]).child(review[0])))
          .children(this.labels(it.labels))));
  }

  issueList(r, t) {
    return v_flex().id("origin-issues").flex_1().min_h(0).overflow_y_scrollbar().px(8).py(6)
      .when(Boolean(r.error), (e) => e.child(this.message(r.error, t)))
      .children(r.issues.map((it) => this.itemRow("issues", it, t, "issue")))
      .when(!r.error && !r.issues.length, (e) => e.child(r.issuesError || r.issuesListed ? div().p(8).text_color(t.muted).child(r.issuesError ?? "No open issues") : this.waiting("issues", t, 6)))
      .when(r.issues.length >= LIMIT, (e) => e.child(div().p(8).text_size(11.5).text_color(t.muted).child(`The ${LIMIT} newest`)));
  }

  // A repository's front page.
  aboutView(r, t) {
    const { repo, readme } = r, facts = repo && [...marks({ visibility: repo.visibility, fork: repo.isFork && (repo.parent ? `${repo.parent.owner.login}/${repo.parent.name}` : true) }), ...(repo.isArchived ? [["archive", "Archived"]] : []), ...(repo.stargazerCount ? [["star", plural(repo.stargazerCount, "star")]] : [])];
    if (!repo && r.error) return v_flex().px(8).py(6).child(this.message(r.error, t));
    return v_flex().id(`origin-about-${repo?.url}`).flex_1().min_h(0).overflow_y_scrollbar().p(16).gap(12)
      .when(Boolean(repo?.description), (e) => e.child(div().text_size(14).child(repo.description)))
      .when(Boolean(repo), (e) => e.child(h_flex().pb(14).border_b(1).border_color(t.border).flex_wrap().gap(14).text_size(12).text_color(t.muted)
        .children(facts.map(([glyph, says]) => h_flex().min_w(0).max_w("100%").gap(5).items_center().child(icon(glyph, 13, t.muted)).child(div().min_w(0).truncate().child(says)))).children(repo.primaryLanguage ? [repo.primaryLanguage.name] : [])))
      .child(readme ? this.text(`readme-${repo.url}`, readme) : r.readmeError ? div().text_color(red(t)).child(r.readmeError) : readme === "" ? div().text_color(t.muted).child("No README") : this.lines("Loading the README", t));
  }

  forYou(t) {
    const groups = GROUPS.map(([id, title]) => [id, title, this.inbox?.[id] ?? []]).filter(([, , items]) => items.length);
    return v_flex().id("origin-foryou").flex_1().min_h(0).overflow_y_scrollbar().px(8).py(6)
      .when(Boolean(this.inboxError), (e) => e.child(this.message(this.inboxError, t)))
      .when(!this.inboxError && !groups.length, (e) => e.child(this.inbox ? div().p(8).text_color(t.muted).child("Nothing is waiting for you") : this.waiting("what waits for you", t, 6)))
      .children(groups.flatMap(([id, title, items]) => [this.heading(title, items.length >= LIMIT ? `${LIMIT}+` : items.length, t), ...items.map((it) => this.itemRow(it.kind, it, t, id))]));
  }

  // ---- one pull request or issue

  detailView(t) {
    const { kind, number, item, repo } = this.open, d = { ...item, ...this.detail }, pr = kind === "prs", r = this.r, local = pr && !repo && Boolean(r?.repo) && Boolean(this.detail);
    const [word, color, name] = this.stateOf(kind, d, t), tree = local ? treeFor(d, r.trees) : null, files = uncommitted(tree), said = conversation(d);
    const line = (glyph, first) => h_flex().min_h(38).pl(11).pr(8).gap(9).items_center().when(!first, (e) => e.border_t(1).border_color(t.border)).child(glyph);
    const state = pr && d.checks ? overall(d.checks) : "none", why = blocker(d), clash = why === "Conflicts", asked = reviewers(d), assigned = (d.assignees ?? []).map(login);
    return v_flex().flex_1().min_h(0)
      .child(v_flex().id(`origin-detail-${d.url}`).flex_1().min_h(0).overflow_y_scrollbar().p(16).gap(12)
        .child(div().text_size(17).font_semibold().child(d.title))
        .child(h_flex().flex_wrap().gap(10).items_center().text_size(12).text_color(t.muted)
          .child(h_flex().flex_none().gap(5).items_center().font_medium().text_color(color).child(icon(name, 13, color)).child(word))
          .child(`${login(d.author)}, ${ago(d.createdAt ?? d.updatedAt)}`).when(d.changedFiles !== undefined, (e) => e.child(plural(d.changedFiles, "file"))).children(this.changes(d, t)).children((d.labels ?? []).map((l) => this.label(l))))
        .when(pr && Boolean(this.detail), (e) => e.child(v_flex().flex_none().rounded(9).border_1().border_color(t.border).text_size(12.5)
          .child(line(icon("branch", 14, t.muted), true).child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(12).child(d.headRefName)).child(div().flex_none().text_color(t.muted).child("into")).child(div().flex_none().max_w(160).truncate().font_family(mono()).text_size(12).child(d.baseRefName)))
          .when(d.state === "OPEN", (e) => e.child(line(this.stateIcon(why === "Checking" ? "pending" : clash ? "fail" : why ? "skip" : "pass", t, 14))
            .child(div().flex_1().min_w(0).child(why === "Checking" ? "Checking if it can be merged" : clash ? "Can't be merged" : why ? "Can't be merged yet" : "Can be merged"))
            .when(why !== "Checking", (e) => e.child(div().flex_none().max_w(220).truncate().text_color(t.muted).child(clash ? `Conflicts with ${d.baseRefName}` : why ?? `No conflicts with ${d.baseRefName}`)))))
          .when(local && d.state === "OPEN" && (Boolean(tree) || Boolean(r.folder && r.daft)), (e) => e.child(line(icon("worktree", 14, t.muted))
            .child(div().flex_1().min_w(0).child(!tree ? "Not in a worktree" : files === null ? "In a worktree" : files ? `In a worktree, ${plural(files, "file")} uncommitted` : "In a worktree, nothing uncommitted")).children(this.worktreeButtons(r, d, t))))
          .child(line(icon("user", 14, t.muted)).child(div().flex_1().min_w(0).when(!assigned.length, (e) => e.text_color(t.muted)).child(assigned.length ? `Assigned to ${assigned.join(", ")}` : "No one assigned")))
          .child(line(icon("eye", 14, t.muted)).child(asked.length ? h_flex().flex_1().min_w(0).flex_wrap().py(7).gap(12).children(asked.map(({ name, state }) => {
            const [glyph, color, words] = VERDICT[state];
            return h_flex().id(`reviewer-${name}`).flex_none().gap(5).items_center().tooltip(`${name} ${words}`).accessibility_label(`${name} ${words}`).child(icon(glyph, 13, color(t))).child(name);
          })) : div().flex_1().text_color(t.muted).child("No reviewers")))
          .when(local, (e) => e.child(v_flex().px(7).py(6).border_t(1).border_color(t.border).child(this.checkRows(d, t))))
          .when(!local && state !== "none", (e) => e.child(line(this.stateIcon(state, t, 14)).child({ pass: "Checks passed", fail: "Checks failing", pending: "Checks running", skip: "Checks skipped" }[state])))))
        .when(!this.detail, (e) => e.child(this.detailError ? div().text_color(red(t)).child(this.detailError) : v_flex().id("waiting").accessibility_label("Loading").gap(16)
          .when(pr, (e) => e.child(v_flex().rounded(9).border_1().border_color(t.border).children([210, 110, 150, 120, 180].map((width, i) => line(this.bar(14, t, 14).flex_none(), !i).child(this.bar(width, t))))))
          .child(this.lines("Loading the text", t))))
        .when(Boolean(this.detail), (e) => e.child(d.body?.trim() ? this.text(`body-${d.url}`, d.body) : div().text_color(t.muted).child("No description"))
          .child(h_flex().mt(6).pt(14).gap(6).border_t(1).border_color(t.border).text_size(12).text_color(t.muted).child(div().font_medium().child("Conversation")).child(div().text_size(11).child(said.length ? String(said.length) : "")))
          .when(!said.length, (e) => e.child(div().text_color(t.muted).child("No comments yet")))
          .children(said.map((c, i) => v_flex().gap(8).when(i > 0, (e) => e.pt(12).border_t(1).border_color(t.border)).child(this.byline(c, t))
            .when(Boolean(c.body?.trim()), (e) => e.child(this.text(`said-${d.url}-${i}`, c.body))).children((c.threads ?? []).map((th) => this.thread(th, t)))))))
      .when(local && (d.state === "OPEN" || Boolean(this.notes[number])), (e) => e.child(this.confirm ? this.confirmView(r, d, t) : this.footer(r, d, t)))
      .when(!pr && !repo && d.state === "OPEN" && Boolean(r?.folder && r.daft) && !this.ask, (e) => e.child(this.issueFooter(r, d, t)));
  }

  // An issue's branch: go to its worktree, or start it.
  issueFooter(r, issue, t) {
    const name = branchFor(issue), tree = r.trees.find((w) => w.branch === name);
    return h_flex().flex_none().px(16).py(11).gap(8).items_center().border_t(1).border_color(t.border).child(icon("branch", 14, t.muted))
      .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(12).text_color(tree ? t.foreground : t.muted).child(tree ? name : "No branch yet"))
      .children(tree ? this.chips(tree, `issue-${issue.number}`, t) : [this.button("issue-start", "Start a branch", t, { primary: this.idle(r), disabled: !this.idle(r), onClick: (cx) => this.question(r, "start", cx, { name }) })]);
  }

  text(id, body) { return TextView.markdown(id, body).selectable(true).on_link_click((url, cx) => { if (isWeb(url)) cx.open_url(url); }); }

  byline(c, t) {
    const [glyph, color, words] = VERDICT[c.state] ?? [];
    return h_flex().gap(8).items_center().text_size(12).text_color(t.muted).child(div().font_semibold().text_color(t.foreground).child(login(c.author)))
      .when(Boolean(words) && c.state !== "COMMENTED", (e) => e.child(h_flex().gap(5).items_center().text_color(color(t)).child(icon(glyph, 12, color(t))).child(words))).child(ago(c.createdAt));
  }

  // Comments on a line of the code. A resolved thread is folded until it's clicked.
  thread(th, t) {
    const open = th.resolved === this.turned.has(th.id), cut = th.path.lastIndexOf("/") + 1, place = `${th.path.slice(cut)}${th.line ? `:${th.line}` : ""}`;
    return v_flex().flex_none().rounded(7).border_1().border_color(t.border)
      .child(h_flex().id(`thread-${th.id}`).h(30).px(9).gap(7).items_center().rounded(6).cursor_pointer().text_size(12).text_color(t.muted).accessibility_label(`${open ? "Fold" : "Show"} the comments on ${place}`).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { if (!this.turned.delete(th.id)) this.turned.add(th.id); cx.notify(); })
        .child(div().flex_none().max_w("70%").truncate().font_family(mono()).text_size(11.5).text_color(t.foreground).child(place)).child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).child(th.path.slice(0, cut)))
        .children([th.resolved ? "Resolved" : th.outdated ? "Outdated" : ""].filter(Boolean).map((says) => div().flex_none().child(says))).child(icon(open ? "chevron-up" : "chevron-down", 12, t.muted)))
      .when(open, (e) => e.children(th.comments.map((c, i) => v_flex().px(9).py(9).gap(6).border_t(1).border_color(t.border).child(this.byline(c, t)).child(this.text(`thread-${th.id}-${i}`, c.body ?? "")))));
  }

  footer(r, pr, t) {
    const why = blocker(pr), failing = count(pr.checks, "fail"), ways = methods(r.repo), more = ways.slice(1), base = r.repo.defaultBranchRef.name;
    const ask = (cx, confirm) => { this.confirm = confirm; this.more = false; cx.notify(); };
    const extra = [...(why ? [] : more.map((m) => [m.label, () => this.askMerge(r, pr, m)])), ...(pr.baseRefName === base ? [] : [[`Change its base to ${base}`, () => ({ kind: "base", base })]])];
    const says = why ?? (failing ? `${plural(failing, "check")} failing` : "Ready to merge");
    const busy = this.busy?.number === pr.number;
    return v_flex().flex_none().px(16).py(11).gap(10).border_t(1).border_color(t.border)
      .children(this.note(pr, t))
      .when(pr.state === "OPEN" && !busy, (e) => e
        .when(Boolean(this.more) && extra.length > 0, (e) => e.child(v_flex().p(4).rounded(7).border_1().border_color(t.border).bg(t.popover)
          .children(extra.map(([label, confirm], i) => h_flex().id(`more-${i}`).h(28).px(8).rounded(5).items_center().cursor_pointer().text_size(12.5).hover((s) => s.bg(t.hover)).on_click((_e, cx) => ask(cx, confirm())).child(label)))))
        .child(h_flex().gap(8).items_center().child(why === "Checking" || why === "Checks running" ? this.stateIcon("pending", t, 15) : this.stateIcon(failing || why === "Conflicts" ? "fail" : why ? "skip" : "pass", t, 15))
          .child(div().flex_1().min_w(0).font_medium().child(says))
          .when(canWrite(r.repo), (e) => e
            .children(why && !pr.isDraft ? [] : this.next(r, pr, t, ask))
            .when(extra.length > 0, (e) => e.child(this.iconButton("more", "chevron-down", "More ways to merge", t, (cx) => { this.more = !this.more; cx.notify(); }))))));
  }

  // A question of one of daft's commands, below whatever is shown.
  askView(t) {
    const { kind, r, tree, gone, error, home, url } = this.ask, main = mainOf(r) ?? "the default branch", name = url?.slice(url.lastIndexOf("/") + 1, -4);
    const says = (text, color = t.muted) => div().text_size(12).text_color(color).child(text);
    const field = (label) => h_flex().id("origin-field").h(32).px(10).items_center().rounded(7).border_1().border_color(t.border).bg(t.background).cursor_text().accessibility_label(label).on_mouse_down("left", () => this.field.focus())
      .child(div().flex_1().min_w(0).font_family(mono()).text_size(12).child(Input.new(this.field).h_full().text_color(t.foreground)));
    const left = (branch) => {
      const w = r.trees.find((w) => w.branch === branch), files = uncommitted(w), merged = r.closed.find((pr) => pr.mergedAt && !pr.isCrossRepository && pr.headRefName === branch);
      return v_flex().flex_none().gap(1).child(h_flex().gap(8).items_center().child(icon("branch", 12, t.muted)).child(div().min_w(0).truncate().font_family(mono()).text_size(12).child(branch))
        .child(div().flex_none().text_size(11.5).text_color(files ? t.ansi3 : t.muted).child(files ? `${plural(files, "file")} uncommitted, so it stays` : merged ? `Merged #${merged.number}` : ""))).children([this.openIn(w)].filter(Boolean).map((text) => div().pl(20).child(says(text))));
    };
    const goners = () => [
      error ? says(error, red(t)) : !gone ? v_flex().id("waiting-gone").accessibility_label("Looking for branches deleted on GitHub").gap(9).child(this.bar(260, t)).child(this.bar(180, t))
        : says(gone.length ? "Deleted on GitHub. daft removes the ones that are merged, with their worktrees, and keeps the rest:" : "No branch here was deleted on GitHub, so nothing goes."),
      ...(gone?.length ? [v_flex().id("origin-gone").max_h(150).overflow_y_scrollbar().gap(6).children(gone.map(left))] : []),
    ];
    const [title, yes, body] = {
      start: () => ["New branch", "Create branch", () => [field("Name of the branch"), says(`From ${main}. daft makes its worktree, and a space opens in it.`)]],
      clone: () => [`Clone ${r.repo?.nameWithOwner ?? r.name}?`, "Clone", () => [url ? field("Folder to clone into") : this.bar(220, t).my(11), says(url ? `daft makes ${`${this.into()}/${name}`.replace(home, "~")}, with a worktree for ${main}.` : "Finding where your other repositories are")]],
      remove: () => [`Remove the worktree ${tree.branch ?? tree.path.split("/").pop()}?`, "Remove", () => [says(`daft runs its clean-up steps, then deletes the worktree${tree.branch ? " and the local branch. A branch on GitHub stays" : ""}. It refuses if work would be lost.`), ...[this.openIn(tree)].filter(Boolean).map((text) => says(text, t.foreground))]],
      update: () => ["Update all the worktrees?", "Update all", () => [says("daft pulls what's new on GitHub into each one. Those with uncommitted files, or with commits that GitHub doesn't have, stay as they are.")]],
      prune: () => ["Prune merged branches?", "Prune", goners],
      sync: () => ["Sync with GitHub?", "Sync", () => [...goners(), says("Then it pulls what's new on GitHub into the other worktrees. Those with uncommitted files stay as they are.")]],
    }[kind]();
    const ready = this.ready();
    return v_flex().id("origin-ask").flex_none().px(16).py(14).gap(11).border_t(1).border_color(t.border).bg(t.surface).on_key_down((e, cx) => { if (e.key === "escape") { this.ask = null; cx.stop_propagation(); cx.notify(); } })
      .child(div().text_size(14).font_semibold().child(title)).children(body())
      .child(h_flex().gap(8).child(this.button("ask-yes", yes, t, { primary: ready, disabled: !ready, onClick: (cx) => this.answer(cx) }))
        .child(this.button("ask-no", "Cancel", t, { onClick: (cx) => { this.ask = null; cx.notify(); } })));
  }

  // What daft is doing in the repository, then what it said.
  workView(r, t) {
    const { on, text, state, lines = [] } = r.work;
    return v_flex().id("origin-work").flex_none().px(16).py(9).gap(8).border_t(1).border_color(t.border)
      .child(h_flex().min_h(26).gap(9).items_center().child(this.stateIcon(on ? "pending" : state, t, 15)).child(div().flex_1().min_w(0).font_medium().child(text))
        .when(!on, (e) => e.child(this.iconButton("work-close", "x", "Close", t, (cx) => { r.work = null; cx.notify(); }))))
      .when(lines.length > 0, (e) => e.child(v_flex().id("origin-said").max_h(190).overflow_y_scrollbar().pb(4).gap(6).children(lines.map((l) => h_flex().flex_none().gap(9).items_start().text_size(12)
        .child(div().pt(1).pl(1).flex_none().child(this.stateIcon(l.state, t, 13))).child(div().flex_1().min_w(0).text_color(l.state === "fail" ? red(t) : t.muted).child(l.text))))));
  }

  confirmView(r, pr, t) {
    const c = this.confirm, failing = count(pr.checks, "fail"), blocked = c.kind === "merge" ? blocker(pr) : null;
    const title = { merge: () => `${c.method.label} #${pr.number} into ${pr.baseRefName}?`, ready: () => `Mark #${pr.number} as ready for review?`, base: () => `Change the base of #${pr.number} from ${pr.baseRefName} to ${c.base}?` }[c.kind]();
    const yes = { merge: c.method?.label, ready: "Ready for review", base: "Change base" }[c.kind];
    const says = (text, color = t.muted) => div().text_size(12).text_color(color).child(text);
    const box = (key, label, sub) => h_flex().gap(10).items_start()
      .child(Checkbox.new(`confirm-${key}`).checked(c[key]).accessibility_label(label).on_change((on, cx) => { c[key] = on; cx.notify(); }).mt(2).size(15).flex().flex_none().items_center().justify_center().rounded(4).border_1().cursor_pointer()
        .border_color(c[key] ? t.accent : t.muted).bg(c[key] ? t.accent : t.background).children(c[key] ? [icon("check", 11, t.accent_foreground)] : []))
      .child(v_flex().id(`confirm-${key}-text`).flex_1().min_w(0).gap(1).cursor_pointer().on_click((_e, cx) => { c[key] = !c[key]; cx.notify(); }).child(label).child(says(sub)));
    const merge = c.kind === "merge";
    return v_flex().flex_none().px(16).py(14).gap(11).border_t(1).border_color(t.border).bg(t.surface)
      .child(div().text_size(14).font_semibold().child(title))
      .when(merge && failing > 0, (e) => e.child(says(`${plural(failing, "check")} failing.`, red(t))))
      .when(merge && Boolean(c.tree), (e) => e.child(box("removeTree", "Remove its worktree", this.openIn(c.tree) || "daft runs its clean-up steps, then deletes the worktree and the local branch.")))
      .when(merge && Boolean(c.keep), (e) => e.child(says(`Its worktree stays: ${c.keep}.`)))
      .when(merge && c.canDelete, (e) => e.child(box("deleteBranch", "Delete the branch on GitHub", c.others.length ? `${c.others.map((p) => `#${p.number}`).join(", ")} ${c.others.length === 1 ? "is" : "are"} based on it.` : pr.headRefName)))
      .when(merge && r.repo.deleteBranchOnMerge && !pr.isCrossRepository, (e) => e.child(says("GitHub deletes its branch after the merge.")))
      .child(h_flex().gap(8)
        .child(this.button("confirm-yes", blocked ?? yes, t, { primary: !blocked, disabled: blocked, onClick: (cx) => this.act(r, pr, { ...c, method: c.method?.id }, cx) }))
        .child(this.button("confirm-no", "Cancel", t, { onClick: (cx) => { this.confirm = null; cx.notify(); } })));
  }

  // ---- around them

  message(m, t) { return v_flex().p(8).gap(4).child(div().font_semibold().child(m.title)).child(div().text_size(12).text_color(t.muted).child(m.body ?? "")); }

  // The numbers to show, each with room for its longest, so they can be read down the list.
  columns() {
    return COUNTS.filter(([id]) => !hidden().includes(id)).map(([id, glyph, , says]) => {
      const of = (p) => (id === "worktrees" ? p.worktrees : p.origin?.[id]);
      return { id, glyph, says, of, room: 7.5 * [...(this.projects ?? []), ...(this.away ?? [])].reduce((most, p) => Math.max(most, String(of(p) ?? (p.origin === undefined ? "00" : "")).length), 1) };
    });
  }
  counts(p, columns, t) {
    return columns.map(({ id, glyph, says, of, room }) => {
      const n = of(p), color = n ? t.muted : `${t.muted}80`;
      const words = n !== undefined ? says(n) : p.origin === undefined ? "Loading" : p.origin ? "GitHub has no answer" : "Not on GitHub";
      return h_flex().id(`${id}-${p.path}`).w(18 + room).flex_none().gap(5).items_center().tooltip(words).accessibility_label(words).child(icon(glyph, 12, color))
        .child(n === undefined && p.origin === undefined ? this.bar(room, t, 8) : div().text_size(12).text_color(id === "prs" && n ? t.foreground : color).child(String(n ?? "–")));
    });
  }

  projectRow(p, i, columns, t) {
    const [, glyph, , says] = KINDS.find(([id]) => id === kindOf(p));
    return h_flex().id(`project-${p.path}`).h(36).px(10).gap(10).flex_none().items_center().rounded(7).cursor_pointer().when(i === this.at, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.choose(p, cx))
      .child(div().id(`kind-${p.path}`).flex_none().tooltip(says).accessibility_label(says).child(icon(glyph, 14, t.muted)))
      .child(h_flex().flex_1().min_w(0).gap(7).items_center().child(div().min_w(0).truncate().font_medium().text_color(p.kind ? t.muted : t.foreground).child(p.name))
        .children(marks(p.origin ?? undefined).map(([glyph, says]) => div().id(`${glyph}-${p.path}`).flex_none().opacity(0.7).tooltip(says).accessibility_label(says).child(icon(glyph, 11, t.muted)))))
      .child(h_flex().flex_none().gap(14).children(this.counts(p, columns, t)));
  }
  ghostRow(width, columns, t) {
    return h_flex().h(36).px(10).gap(10).items_center().child(this.bar(14, t, 14).flex_none()).child(this.bar(width, t)).child(div().flex_1()).children(columns.map(() => this.bar(26, t, 8).flex_none()));
  }

  // A space whose terminals aren't in a repository: pick the one it is for.
  picker(t) {
    const all = this.matching(), columns = this.columns(), cwd = this.last?.cwd?.replace(home(), "~");
    const here = all.filter((p) => !p.kind), off = hidden(), away = ["github", "archived"].some((id) => !off.includes(id));
    if (this.away && !this.awayError && !this.away.length && !this.projects?.length) return this.message({ title: "Not in a repository", body: "Focus a terminal inside a repository to see its pull requests." }, t).p(16);
    return v_flex().id("origin-picker").flex_1().min_h(0).on_key_down((e, cx) => {
      if (!all.length || (e.key !== "down" && e.key !== "up")) return;
      this.at = (this.at + (e.key === "down" ? 1 : all.length - 1)) % all.length; cx.stop_propagation(); cx.notify();
    })
      .when(this.natural !== null, (e) => e.child(div().h(12).flex_none()))
      .when(this.natural === null, (e) => e.child(v_flex().px(16).pt(16).pb(12).gap(5).child(div().text_size(15).font_semibold().child("Which project is this space for?"))
        .child(div().text_color(t.muted).child(`${cwd ? `Its terminals are in ${cwd}, which isn't a repository. ` : ""}Pick one and this space will remember it.`))))
      .child(h_flex().flex_none().pl(14).pr(8).mb(8).gap(4).items_center().child(h_flex().id("origin-find").flex_1().min_w(0).h(34).px(11).gap(9).items_center().rounded(8).border_1().border_color(t.border).cursor_text().on_mouse_down("left", () => this.query.focus())
        .child(icon("search", 14, t.muted)).child(div().flex_1().min_w(0).child(Input.new(this.query).h_full().text_color(t.foreground))))
        .child(this.iconButton("counts", "sliders", "Choose what to show", t, () => openOverlay({ mod: MOD, kind: "popup", at: "pointer", width: 210, height: 19 + 31 * (COUNTS.length + KINDS.length), props: { role: "counts" } }))))
      .child(v_flex().id("origin-projects").flex_1().min_h(0).overflow_y_scrollbar().px(8).gap(1)
        .when(here.length > 0, (e) => e.child(this.heading(`On ${this.projectsOn ?? "this computer"}`, here.length, t)).children(here.map((p, i) => this.projectRow(p, i, columns, t))))
        .when(!this.projects, (e) => e.child(v_flex().id("waiting").accessibility_label("Loading projects").children([120, 90, 160, 70, 130, 100, 150, 80].map((width) => this.ghostRow(width, columns, t)))))
        .when(all.length > here.length, (e) => e.child(this.heading("Only on GitHub", all.length - here.length, t)).children(all.slice(here.length).map((p, i) => this.projectRow(p, here.length + i, columns, t))))
        .when(Boolean(this.projects) && !this.away && away, (e) => e.child(this.heading("Only on GitHub", "", t)).child(v_flex().id("waiting-github").accessibility_label("Loading from GitHub").children([110, 140, 90].map((width) => this.ghostRow(width, columns, t)))))
        .when(Boolean(this.awayError) && away, (e) => e.child(this.heading("Only on GitHub", "", t)).child(this.message(this.awayError, t)))
        .when(Boolean(this.away) && !all.length && !this.awayError, (e) => e.child(div().p(8).text_color(t.muted).child(this.query.value().trim() ? "No project by that name" : "Every kind of project is switched off"))));
  }

  menuFor(item, cx) {
    cx.stop_propagation();
    openOverlay({ mod: MOD, kind: "popup", at: "pointer", width: 200, height: 72, props: { role: "menu", url: item.url } });
  }

  // An item acts before the popup closes, since a popup's tasks end when it does.
  menuView() {
    const t = theme(), { role, url, overlay } = props(), off = hidden(), picking = role === "counts";
    const items = picking ? [...COUNTS, ...KINDS].map(([id, glyph, label]) => [label, glyph, () => setShared("origin.hidden", toggled(off, id)), !off.includes(id)]) : [["Open on GitHub", "external", (cx) => cx.open_url(url)], ["Copy link", "link", (cx) => cx.write_to_clipboard(url)]];
    const choose = (i, cx) => { if (url || picking) items[i][2](cx); if (!picking) closeOverlay(overlay); }; // several can be switched in one go
    return v_flex().id("origin-menu").track_focus(this.handle).w_full().p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down" || e.key === "up") this.at = (this.at + (e.key === "down" ? 1 : items.length - 1)) % items.length;
        else if (e.key === "enter" || (picking && e.key === "space")) choose(this.at, cx);
        else if (e.key === "escape") closeOverlay(overlay);
        else return;
        cx.stop_propagation(); cx.notify();
      })
      .children(items.flatMap(([label, name, , on], i) => [...(picking && i === COUNTS.length ? [div().mx(8).my(4).h(1).bg(t.border)] : []), h_flex().id(`menu-${i}`).h(31).px(8).gap(9).items_center().rounded(7).cursor_pointer().text_color(t.foreground)
        .when(i === this.at, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover)).on_click((_e, cx) => choose(i, cx)).accessibility_label(picking ? `${label}, ${on ? "shown" : "hidden"}` : label)
        .child(icon(name, 14, t.muted)).child(div().flex_1().child(label)).when(Boolean(on), (e) => e.child(icon("check", 14, t.foreground)))]));
  }

  header(t) {
    const r = this.r, open = this.open, list = !open && (this.all || r === null), [owner, name] = (open?.repo ?? r?.repo?.nameWithOwner ?? r?.name ?? `/${r?.folder.split("/").pop() ?? ""}`).split("/");
    const url = open ? (this.detail ?? open.item).url : !list && r?.repo ? `${r.repo.url}${{ issues: "/issues", about: "", worktrees: "/branches" }[this.shown()] ?? "/pulls"}` : null;
    const slash = () => div().flex_none().text_color(t.muted).child("/");
    const crumb = (id, said, says, to) => Button.new(id).h(24).px(4).flex().min_w(0).items_center().rounded(5).cursor_pointer().text_color(t.muted).accessibility_label(says).tooltip(says).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => { this.at = 0; this.go({ open: null, detail: null, ...to() }, cx); }).child(div().truncate().child(said));
    const title = list ? [div().flex_1().font_semibold().child(this.tab === "foryou" ? NAMES.foryou : "Projects")]
      : r === undefined && !open ? [this.bar(130, t, 11), div().flex_1()]
      : [owner || r.error ? crumb("all", owner || "Projects", "All projects", () => ({ all: true, tab: "prs" })) : this.bar(44, t, 11).flex_none().mx(4), slash(),
        ...(open ? [crumb("repo", name, `${NAMES[open.kind]} of ${name}`, () => ({ all: false, tab: open.kind, r: open.repo ? this.named(open.repo) : r })), slash(), div().flex_none().pl(4).font_semibold().child(`#${open.number}`), div().flex_1()]
          : [div().flex_1().min_w(0).pl(4).truncate().font_semibold().child(name)])];
    return h_flex().h(42).flex_none().px(8).gap(2).items_center().text_size(14).when(Boolean(open), (e) => e.border_b(1).border_color(t.border))
      .child(h_flex().flex_1().min_w(0).pl(list || (r === undefined && !open) ? 8 : 4).items_center().children(title)) // the owner's button has its own 4
      .when(!open && !list && Boolean(r && !r.folder && r.daft), (e) => e.child(div().flex_none().mr(4).child(this.button("clone", "Clone", t, { disabled: !this.idle(r), onClick: (cx) => this.question(r, "clone", cx) }))))
      .when(this.elsewhere(), (e) => e.child(this.iconButton("home", "locate", `Back to ${(this.natural.repo?.nameWithOwner ?? this.natural.folder).split("/").pop()}, this space's repository`, t, (cx) => this.home(cx))))
      .when(Boolean(open), (e) => e.child(this.iconButton("copy", this.copied ? "check" : "link", "Copy link", t, (cx) => {
        cx.write_to_clipboard(url); this.copied = true; cx.notify(); cx.timer.after(1500, (cx) => { this.copied = false; cx.notify(); });
      })))
      .when(Boolean(url), (e) => e.child(this.iconButton("web", "external", "Open on GitHub", t, (cx) => cx.open_url(url))))
      // After the buttons that come and go, so they hold still while you click through.
      .child(this.iconButton("back", "back", "Back", t, (cx) => this.travel("past", cx), { off: !this.trail.past.length }))
      .child(this.iconButton("forward", "forward", "Forward", t, (cx) => this.travel("future", cx), { off: !this.trail.future.length }))
      .child(this.iconButton("refresh", "refresh", "Refresh", t, (cx) => {
        if (r) { this.load(r, cx, true); if (!r.reading) this.readTrees(r, cx); } else this.where = null;
        if (list) this.projectsAt = 0;
        if (open?.repo) this.reread(cx); // load() reads one of this repository's own
        if (!this.inboxLoading) this.loadInbox(cx);
        cx.notify();
      }, { spin: Boolean(r?.loading || this.inboxLoading) }));
  }

  // A repository that isn't cloned here has no worktrees to show.
  shown() { return this.tab === "worktrees" && this.r && !this.r.folder ? "prs" : this.tab; }

  tabs(t) {
    const r = this.r, list = this.all || r === null, issues = r?.repo?.issues?.totalCount, sum = this.inbox && GROUPS.reduce((n, [id]) => n + this.inbox[id].length, 0);
    const names = list ? { prs: "Projects", foryou: NAMES.foryou } : r && !r.folder ? { ...NAMES, worktrees: undefined } : NAMES, broken = Boolean(r?.error); // no count is coming then
    const counts = { prs: list ? (this.projects && this.away ? this.listed().length : undefined) : r?.listed ? r.prs.length : broken ? undefined : null, worktrees: r?.branches ? r.trees.filter((w) => !w.branch).length + r.branches.here.length : r?.treesRead ? r.trees.length : null, issues: issues ?? (broken ? undefined : null), foryou: sum ?? (this.inboxError ? undefined : null) };
    if (list) counts.prs ??= null;
    return h_flex().h(38).flex_none().px(8).gap(2).items_center().border_b(1).border_color(t.border).children(Object.entries(names).filter(([, label]) => label).map(([id, label]) => {
      const on = id === "foryou" ? this.tab === id : list ? this.tab !== "foryou" : this.shown() === id, small = this.unnamed && !list, color = on ? t.foreground : t.muted;
      return Button.new(`tab-${id}`).h(26).pl(8).pr(counts[id] === undefined ? 8 : 5).gap(5).flex().min_w(0).when(id !== "prs", (e) => e.flex_none()).items_center().rounded(6).cursor_pointer().text_size(12).font_medium().bg(on ? t.selected : t.background).text_color(color).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { if (on) return; localStorage.setItem("tab", id); this.go({ tab: id }, cx); }).accessibility_label(label).when(Boolean(small), (e) => e.tooltip(label)).child(icon(GLYPHS[list && id === "prs" ? "about" : id], 14, color)).when(!small, (e) => e.child(div().min_w(0).truncate().child(label))).when(counts[id] !== undefined, (e) => e.child(this.pill(counts[id], t)));
    }));
  }

  // The toggle named the tab it opened this copy in, since a pane isn't told its own id. Name it,
  // and give back what it has past its width of the half a split takes.
  fit(size, cx) {
    const width = size.width / settings().zoom, unnamed = width < NAMED, narrow = width < NARROW;
    if (unnamed !== Boolean(this.unnamed) || narrow !== Boolean(this.narrow)) { Object.assign(this, { unnamed, narrow }); cx.notify(); }
    const tab = shared("origin.fit"), mine = tab && panes().find((p) => p.mod === MOD && p.tab === tab);
    if (!mine) return;
    setShared("origin.fit", null);
    run("pane.rename", { pane: mine.pane, name: "Origin" });
    const spare = Math.round(width - WIDTH);
    if (spare > 40) run("pane.resize", { direction: "right", pane: mine.pane, px: spare });
  }

  render(cx) {
    if (this.menu) return this.menuView();
    this.tick(cx);
    const t = theme(), r = this.r;
    this.byTree = r ? this.spacesByTree() : new Map();
    return v_flex().id("origin").size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground).text_size(13).on_size_change((size, cx) => this.fit(size, cx))
      .on_mouse_down("back", (_e, cx) => this.travel("past", cx)).on_mouse_down("forward", (_e, cx) => this.travel("future", cx))
      .child(this.header(t))
      .when(Boolean(this.open), (e) => e.child(this.detailView(t)))
      .when(!this.open, (e) => e.child(this.tabs(t)).child(this.tab === "foryou" ? this.forYou(t)
        : r === null || this.all ? this.picker(t) : r === undefined ? v_flex().px(8).py(6).child(this.waiting("pull requests", t)) : { worktrees: () => this.treeList(r, t), issues: () => this.issueList(r, t), about: () => this.aboutView(r, t) }[this.shown()]?.() ?? this.prList(r, t)))
      .children(this.ask ? [this.askView(t)] : r?.work && !this.all && !this.open?.repo ? [this.workView(r, t)] : []);
  }
}

for (const key of Object.keys(KEPT)) Object.defineProperty(Origin.prototype, key, { get: () => KEPT[key], set: (value) => { KEPT[key] = value; } });
