// Made-up data for scripts/check.js: each state of the pane, by name.
import { checks, worktrees } from "./lib.js";

const pane = (id, cwd) => ({ pane: `p${id}`, terminal: `t${id}`, tab: `tab${id}`, cwd });
const space = (id, name, status, active = false) => ({ id: `s${id}`, name, machine: null, folder: "/code", status, active, tabs: [{ id: `tab${id}` }] });
export const data = {
  spaces: [space(1, "app", "idle", true), space(2, "login: builder", "working"), space(3, "login: reviewer", "done"), space(4, "search", null)],
  panes: [pane(1, "/code/app/feat/login"), pane(2, "/code/app/feat/login"), pane(3, "/code/app/feat/login"), pane(4, "/code/app/feat/search")],
  focused: { space: "s1", tab: "tab1", pane: "p1", terminal: "t1", cwd: null },
};

const run = (name, conclusion, status = "COMPLETED") => ({ __typename: "CheckRun", name, conclusion, status, detailsUrl: "https://github.com/me/app/runs/1", startedAt: "2026-01-01T00:00:00Z", completedAt: "2026-01-01T00:02:38Z" });
const pr = (number, title, headRefName, more = {}, rollup = [run("build", "SUCCESS"), run("docs", "SKIPPED")]) => ({
  number, title, headRefName, headRefOid: "abc", baseRefName: "main", author: { login: "app/robot" }, state: "OPEN", isDraft: false, isCrossRepository: false, url: `https://github.com/me/app/pull/${number}`,
  updatedAt: "2026-01-01T00:00:00Z", additions: 10, deletions: 2, mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", reviewDecision: "", checks: checks(rollup), ...more,
});
const issue = { number: 3, title: "The list is empty", author: null, state: "OPEN", labels: [{ name: "bug", color: "d73a4a" }, { name: "one" }, { name: "two" }], updatedAt: "2026-01-01T00:00:00Z", url: "https://github.com/me/app/issues/3" };
const login = pr(7, "Say why a sign-in failed, with a title long enough to need a second line in the pane", "feat/login", { labels: issue.labels });
const failing = pr(8, "Update the parser", "deps/parser", { mergeStateStatus: "BLOCKED" }, [run("lint", "FAILURE"), run("build", "", "IN_PROGRESS"), run("test", "SUCCESS")]);
const draft = pr(9, "Try another layout", "feat/layout", { isDraft: true, baseRefName: "feat/login", reviewDecision: "CHANGES_REQUESTED", isCrossRepository: true, labels: issue.labels }, []);
const fact = (name, more) => ({ kind: "worktree", name, is_default_branch: name === "main", ahead: 2, behind: 1, staged: 0, unstaged: 0, untracked: 0, conflicted: 0, remote_ahead: 0, last_commit_age: "2w", ...more });
const tree = (branch) => `worktree /code/app/${branch}\nHEAD 1\nbranch refs/heads/${branch}`;
const porcelain = ["worktree /code/app\nbare", tree("main"), tree("feat/login"), tree("feat/search"), tree("old/idea"), "worktree /code/app/sandbox\nHEAD 1\ndetached"].join("\n\n");
const facts = [fact("main"), fact("feat/login"), fact("feat/search", { unstaged: 13, remote_ahead: null, ahead: 0 }), fact("old/idea")];
const repo = { nameWithOwner: "me/app", url: "https://github.com/me/app", defaultBranchRef: { name: "main" }, viewerPermission: "ADMIN", deleteBranchOnMerge: false, squashMergeAllowed: true, mergeCommitAllowed: true, rebaseMergeAllowed: true, issues: { totalCount: 101 } };
const stand = (push, pull, more = false) => ({ push, pull, more }), local = (name, stands) => ({ name, stands, remote: name, date: "2026-01-01T00:00:00Z" });
const known = { here: [local("main", stand(0, 2)), local("feat/login", stand(0, 0)), local("feat/search", { none: true }), local("old/idea", { gone: true }), local("no/worktree", stand(1, 3))], there: [{ name: "deps/parser", date: "2026-01-01T00:00:00Z" }, { name: "someone/else", date: "2026-01-01T00:00:00Z" }], more: false };
const make = (more) => ({ folder: "/code/app", on: null, repo, prs: [login, failing, draft], closed: [], issues: [issue], trees: worktrees(porcelain, facts), facts, branches: known, daft: true, expanded: new Set([8, 9]), all: new Set([8]), next: Infinity, slowAt: 0, treesNext: Infinity, listed: true, issuesListed: true, closedListed: true, ...more });
const read = (v, item, more) => { v.open = { kind: "prs", number: item.number, item }; v.detail = { ...item, body: "## Why\n\nBecause.", createdAt: item.updatedAt, changedFiles: 3, labels: issue.labels, comments: [{ author: null, createdAt: item.updatedAt, body: "Nice" }], reviews: [{ author: { login: "ana" }, state: "APPROVED", submittedAt: item.updatedAt, body: "Good" }], ...more }; };

export const states = {
  loading: (v) => { v.r = undefined; },
  first: (v) => { v.r = make({ repo: null, prs: [], issues: [], trees: [], facts: [], listed: false }); },
  listing: (v) => { v.r = make({ prs: [], listed: false }); },
  due: (v) => { v.r = make({ next: 0, treesNext: 0 }); v.inboxAt = 0; },
  knownFolder: (v) => { v.r = undefined; v.where = null; v.found.set(JSON.stringify(["/code/app/feat/login", null, null]), { folder: "/code/app" }); },
  list: (v) => { v.r = make({ closed: [{ ...login, number: 2, state: "MERGED", mergedAt: login.updatedAt, headRefName: "old/idea" }], showClosed: true }); v.notes = { 8: "daft isn't installed here." }; },
  elsewhere: (v) => { v.r = make(); v.natural = make({ repo: null, folder: "/code/site" }); if (!v.elsewhere()) throw new Error("no way back to the space's repository"); v.home({ notify() {} }); if (v.r !== v.natural || v.elsewhere()) throw new Error("not back"); v.r = make(); },
  noPrs: (v) => { v.r = make({ prs: [] }); },
  noDaft: (v) => { v.r = make({ prs: [], trees: worktrees(porcelain), facts: [], daft: false }); },
  worktrees: (v) => { v.tab = "worktrees"; v.r = make({ showThere: true, facts: [...facts, { ...fact("no/worktree", { ahead: 10, behind: 408 }), kind: "branch" }], closed: [{ ...login, number: 2, state: "MERGED", mergedAt: login.updatedAt, headRefName: "old/idea" }, { ...login, number: 1, state: "CLOSED", closedAt: login.updatedAt, headRefName: "feat/search" }], trees: worktrees(porcelain, [...facts, { ...fact("sandbox", { ahead: null, behind: null, remote_ahead: null }), is_sandbox: true }]) }); },
  branchStates: (v) => {
    const is = { same: stand(0, 0), push: stand(72, 0), pull: stand(0, 12), more: stand(0, 0, true), pullMore: stand(0, 12, true), both: stand(1, 4), none: { none: true }, gone: { gone: true }, differs: { differs: true }, unknown: null };
    const files = { push: { staged: 13, unstaged: 10, untracked: 144, conflicted: 2 }, both: { operation: "rebase", conflicted: 1 }, same: { ahead: 0, behind: 0 }, none: { ahead: 215, behind: 1332, operation: "other" } };
    v.tab = "worktrees"; v.r = make({ prs: [], trees: worktrees(Object.keys(is).map(tree).join("\n\n"), Object.keys(is).map((n) => fact(n, files[n]))), branches: { here: Object.entries(is).map(([n, s]) => local(n, s)), there: [], more: true } });
  },
  worktreesNarrow: (v) => { v.tab = "worktrees"; v.unnamed = v.narrow = true; v.r = make({ showThere: true }); },
  branchesNoDaft: (v) => { v.tab = "worktrees"; v.r = make({ trees: worktrees(porcelain), facts: [], daft: false, treesRead: true }); },
  branchesReading: (v) => { v.tab = "worktrees"; v.r = make({ trees: worktrees(porcelain), facts: [], branches: undefined, daft: undefined }); },
  loadingWorktrees: (v) => { v.tab = "worktrees"; v.r = make({ trees: [], facts: [], daft: undefined }); },
  newBranch: (v) => { v.tab = "worktrees"; v.r = make(); v.ask = { r: v.r, kind: "start" }; },
  clone: (v) => { v.r = make({ folder: null, name: "me/app", trees: [], facts: [] }); v.ask = { r: v.r, kind: "clone", home: "/me", url: "git@github.com:me/app.git" }; },
  cloneLooking: (v) => { v.r = make({ folder: null, name: "me/app", trees: [], facts: [] }); v.ask = { r: v.r, kind: "clone" }; },
  remove: (v) => { v.tab = "worktrees"; v.r = make(); v.ask = { r: v.r, kind: "remove", tree: v.r.trees[1] }; },
  updateAll: (v) => { v.tab = "worktrees"; v.r = make(); v.ask = { r: v.r, kind: "update" }; },
  prune: (v) => { v.tab = "worktrees"; v.r = make({ closed: [{ ...login, number: 2, state: "MERGED", mergedAt: login.updatedAt, headRefName: "old/idea" }] }); v.ask = { r: v.r, kind: "prune", gone: ["old/idea", "feat/search", "feat/login", "no/worktree"] }; },
  pruneNothing: (v) => { v.r = make(); v.ask = { r: v.r, kind: "prune", gone: [] }; },
  sync: (v) => { v.r = make(); v.ask = { r: v.r, kind: "sync" }; },
  syncFailed: (v) => { v.r = make(); v.ask = { r: v.r, kind: "sync", error: "No such remote" }; },
  daftWorks: (v) => { v.tab = "worktrees"; v.r = make({ work: { on: true, by: v, text: "Syncing with GitHub" } }); },
  daftSaid: (v) => { v.tab = "worktrees"; v.r = make({ work: { text: "1 worktree updated, 1 worktree failed", state: "fail", lines: [{ state: "pass", text: "main: updated" }, { state: "skip", text: "feat/search: has uncommitted changes" }, { state: "fail", text: "cannot delete 'feat/x'" }] } }); },
  issueStarted: (v) => { v.r = make({ trees: worktrees(tree("3-the-list-is-empty")) }); v.open = { kind: "issues", number: 3, item: issue }; v.detail = { ...issue, body: "", checks: [], comments: [] }; },
  notOnGitHub: (v) => { v.r = make({ repo: null, prs: [], issues: [], error: { title: "Not on GitHub", body: "No remote." } }); },
  issues: (v) => { v.r = make(); v.tab = "issues"; },
  forYou: (v) => { v.r = null; v.tab = "foryou"; v.inbox = { review: [{ ...login, kind: "prs", repo: "me/app", rollup: "fail" }], mentions: [{ ...issue, kind: "issues", repo: "me/other" }], mine: [], assigned: [] }; },
  loadingIssues: (v) => { v.r = make({ issues: [], issuesListed: false }); v.tab = "issues"; },
  loadingForYou: (v) => { v.r = make(); v.tab = "foryou"; v.inboxAt = Infinity; },
  loadingFacts: (v) => { v.r = make({ prs: [], trees: worktrees(porcelain), facts: [], daft: undefined, closedListed: false, showClosed: true }); },
  loadingProjects: (v) => { v.r = v.natural = null; },
  allProjects: (v) => { v.r = v.natural = make(); v.all = true; v.trail = { past: [v.here()], future: [v.here()] }; v.projects = [{ name: "app", path: "/code/app", worktrees: 4, remote: "git@github.com:me/app.git", origin: { name: "me/app", visibility: "PRIVATE", fork: false, prs: 3, branches: 101 } }, { name: "gone", path: "/code/gone", worktrees: 1, remote: "git@github.com:me/gone.git", origin: { name: "me/gone" } }, { name: "local", path: "/code/local", worktrees: 12, remote: "", origin: null }];
    v.away = ["github", "archived"].map((kind) => ({ name: kind, path: `me/${kind}`, kind, worktrees: 0, origin: { name: `me/${kind}`, visibility: "PUBLIC", fork: "you/app", prs: 0, branches: 1 } })); },
  githubFailed: (v) => { v.r = v.natural = null; v.projects = [{ name: "app", path: "/code/app", worktrees: 4 }]; v.away = []; v.awayError = { title: "Not signed in to GitHub", body: "Run gh auth login." }; },
  onlyOnGitHub: (v) => { v.tab = "worktrees"; v.r = make({ folder: null, name: "me/app", trees: [], facts: [] }); },
  onlyOnGitHubLoading: (v) => { v.r = make({ folder: null, name: "me/app", repo: null, prs: [], issues: [], trees: [], facts: [], daft: false, listed: false }); },
  about: (v) => { v.tab = "about"; v.r = make({ repo: { ...repo, description: "An app", visibility: "PUBLIC", isFork: true, parent: { name: "app", owner: { login: "you" } }, stargazerCount: 1, primaryLanguage: { name: "Rust" } }, readme: "# App\n\nIt works." }); },
  noReadme: (v) => { v.tab = "about"; v.r = make({ repo: { ...repo, visibility: "PRIVATE", isArchived: true }, readme: "" }); },
  loadingAbout: (v) => { v.tab = "about"; v.r = make({ repo: null }); },
  picker: (v) => { v.r = v.natural = null; v.projects = [{ name: "app", path: "/code/app", worktrees: 4 }, { name: "site", path: "/code/site", worktrees: 1 }]; },
  noProjects: (v) => { v.r = null; v.projects = v.away = []; },
  reading: (v) => { v.r = make(); v.trail.past = [v.here()]; v.open = { kind: "prs", number: 7, item: login }; },
  detail: (v) => { v.r = make(); v.more = true; read(v, login); },
  working: (v) => { v.r = make(); v.busy = { number: 7, text: "Merging" }; read(v, login); },
  merged: (v) => { v.r = make(); v.notes = { 7: "Merged, but its worktree stayed." }; read(v, login, { state: "MERGED" }); },
  merge: (v) => { v.r = make(); read(v, login); v.confirm = v.askMerge(v.r, login, { id: "squash", label: "Squash and merge" }); },
  mergeBlocked: (v) => { v.r = make({ repo: { ...repo, deleteBranchOnMerge: true } }); read(v, { ...failing, headRefName: "feat/search" }); v.confirm = v.askMerge(v.r, v.detail, { id: "squash", label: "Squash and merge" }); },
  talk: (v) => {
    v.r = make(); read(v, login, { mergeStateStatus: "BLOCKED", reviewDecision: "REVIEW_REQUIRED", assignees: [{ login: "me" }, { login: "ana" }], reviewRequests: [{ __typename: "Team", name: "Core", slug: "me/core" }] });
    v.detail.reviews = [{ id: "a", author: { login: "ana" }, state: "CHANGES_REQUESTED", body: "", submittedAt: "2026-01-02T00:00:00Z" }, { id: "b", author: { login: "bo" }, state: "COMMENTED", body: "", submittedAt: "2026-01-03T00:00:00Z" }];
    v.detail.threads = [false, true].map((resolved, i) => ({ id: `th${i}`, resolved, outdated: !resolved, path: "src/parser/index.js", line: resolved ? null : 12, comments: [{ author: null, body: "Why `null`?", createdAt: "2026-01-02T00:00:00Z", review: "b" }] }));
  },
  clash: (v) => { v.r = make(); read(v, login, { mergeable: "CONFLICTING", comments: [], reviews: [] }); v.open.repo = "me/other"; },
  ready: (v) => { v.r = make(); read(v, draft); v.confirm = { kind: "ready" }; },
  base: (v) => { v.r = make(); read(v, draft); v.confirm = { kind: "base", base: "main" }; },
  readOnly: (v) => { v.r = make({ repo: { ...repo, viewerPermission: "READ" } }); read(v, login); },
  elsewhere: (v) => { v.r = make(); read(v, login); v.open.repo = "me/other"; },
  issue: (v) => { v.r = make(); v.open = { kind: "issues", number: 3, item: issue }; v.detail = { ...issue, body: "", checks: [], comments: [] }; },
  countsMenu: (v) => { v.menu = true; data.props = { role: "counts" }; },
  menu: (v) => { v.menu = true; data.props = { role: "menu", url: login.url }; },
};
