import test from "node:test";
import assert from "node:assert/strict";
import { checks, overall, blocker, methods, repoFolder, worktrees, treeOf, treeFor, keeps, compareUrl, carryOut, span, ago, visit, step, githubRepo, countsQuery, countsFrom, toggled, labelColors, isDark, isName, notHere, withClones, reviewers, conversation, absolute, unpictured, cut, isWeb, usualFolder, branchFor, daftSays, branches, headsQuery, headsFrom } from "../mods/origin/lib.js";

const run = (name, conclusion, startedAt = "2026-01-01T00:00:00Z", status = "COMPLETED") => ({ __typename: "CheckRun", name, conclusion, startedAt, status });

test("a re-run replaces the earlier run, and failures come first", () => {
  const list = checks([run("lint", "FAILURE", "2026-01-01T00:00:00Z"), run("lint", "SUCCESS", "2026-01-02T00:00:00Z"), run("docs", "SKIPPED"), run("build", "FAILURE")]);
  assert.deepEqual(list.map((c) => [c.name, c.state]), [["build", "fail"], ["lint", "pass"], ["docs", "skip"]]);
  assert.equal(overall(list), "fail");
  assert.equal(overall(checks([run("a", "SUCCESS"), run("b", "", undefined, "IN_PROGRESS")])), "pending");
  assert.equal(overall(checks([{ __typename: "StatusContext", context: "deploy", state: "EXPECTED" }])), "pending");
  assert.equal(overall(checks([])), "none");
});

test("merging is offered only when GitHub says it will", () => {
  const pr = { mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", checks: [] };
  assert.equal(blocker(pr), null);
  assert.equal(blocker({ ...pr, mergeStateStatus: "UNSTABLE" }), null);
  assert.equal(blocker({ ...pr, isDraft: true }), "Draft");
  assert.equal(blocker({ ...pr, mergeable: "CONFLICTING" }), "Conflicts");
  assert.equal(blocker({ ...pr, mergeable: "UNKNOWN" }), "Checking");
  assert.equal(blocker({}), "Checking");
  assert.equal(blocker({ ...pr, mergeStateStatus: "BLOCKED", checks: [{ state: "fail" }] }), "1 check failing");
  assert.equal(blocker({ ...pr, mergeStateStatus: "BLOCKED", reviewDecision: "REVIEW_REQUIRED" }), "Needs review");
  assert.deepEqual(methods({ squashMergeAllowed: false, rebaseMergeAllowed: true }).map((m) => m.id), ["rebase"]);
});

const PORCELAIN = `worktree /code/app
bare

worktree /code/app/main
HEAD 1111111111111111111111111111111111111111
branch refs/heads/main

worktree /code/app/feat/login
HEAD 2222222222222222222222222222222222222222
branch refs/heads/feat/login

worktree /code/app/main/.worktrees/v1
HEAD 3333333333333333333333333333333333333333
detached
`;
const facts = (name, more) => ({ kind: "worktree", name, staged: 0, unstaged: 0, untracked: 0, conflicted: 0, remote_ahead: 0, ...more });

test("the bare root and every worktree are one repository", () => {
  assert.equal(repoFolder("/code/app/.git"), "/code/app");
  assert.equal(repoFolder("/code/app/.bare"), "/code/app/.bare");
  const trees = worktrees(PORCELAIN, [{ kind: "pr", name: "feat/login" }, facts("feat/login", { unstaged: 2 })]);
  assert.deepEqual(trees.map((w) => w.branch), ["main", "feat/login", null]);
  assert.equal(trees[1].facts.unstaged, 2);
  assert.equal(treeOf("/code/app", trees), null);
  assert.equal(treeOf("/code/app/feat/login/src", trees).branch, "feat/login");
  assert.equal(treeOf("/code/app/main/.worktrees/v1", trees).path, "/code/app/main/.worktrees/v1");
  assert.equal(treeOf("/code/app/mainly", trees), null);
  assert.equal(treeFor({ headRefName: "main", isCrossRepository: true }, trees), null);
  assert.equal(treeFor({ headRefName: "feat/login" }, trees).path, "/code/app/feat/login");
});

test("a worktree keeps its branch in the middle of a rebase", () => {
  const list = "worktree /code/app/feat/login\nHEAD 1\ndetached\n\nworktree /code/app/v1\nHEAD 2\ndetached";
  const known = [facts("feat/login", { path: "../feat/login", operation: "rebase" }), facts("v1", { path: "../v1", is_sandbox: true })];
  assert.deepEqual(worktrees(list, known, "/code/app/main").map((w) => [w.branch, w.facts?.name]), [["feat/login", "feat/login"], [null, "v1"]]);
  assert.deepEqual(worktrees(list, [facts("feat/login", { path: "feat/login" })], "/code/app").map((w) => w.branch), ["feat/login", null]);
  assert.equal(worktrees(list, known).length, 2);
});

test("how each branch stands with GitHub", () => {
  const row = (...cells) => cells.join("\t"), day = "2026-12-01T00:00:00Z", follows = (name, track = "", oid = "1") => row(`refs/heads/${name}`, oid, "origin", `refs/heads/${name}`, track, day);
  const refs = [follows("same"), follows("mine", "ahead 2"), follows("behind", "behind 3"), follows("both", "ahead 1, behind 4"), follows("moved"), follows("cut"), follows("pruned", "gone"),
    row("refs/heads/new", "1", "", "", "", day), row("refs/heads/pushed", "1", "", "", "", day), row("refs/heads/other", "2", "", "", "", day), row("refs/heads/pr", "1", "origin", "refs/pull/4/head", "", day), row("refs/heads/fork", "1", "ana", "refs/heads/fork", "ahead 1", day),
    ...["HEAD", "same", "mine", "behind", "both", "moved", "cut", "pushed", "other", "old"].map((name) => row(`refs/remotes/origin/${name}`, "1", "", "", "", day)), ""].join("\n");
  const on = (...names) => names.map((name) => ({ name, target: { oid: "1", committedDate: day } }));
  const heads = headsFrom({ refs: { totalCount: 9, nodes: [...on("same", "mine", "behind", "both", "pushed", "other"), { name: "fresh", target: { oid: "8", committedDate: "2026-12-02T00:00:00Z" } }, ...on("late")] }, b0: { name: "moved", target: { oid: "9", committedDate: day } }, b1: null });
  const at = (push, pull, more = false) => ({ push, pull, more }), found = branches(refs, heads);
  assert.deepEqual(Object.fromEntries(found.here.map((b) => [b.name, b.stands])), { same: at(0, 0), mine: at(2, 0), behind: at(0, 3), both: at(1, 4), moved: at(0, 0, true), cut: { gone: true }, pruned: { gone: true }, new: { none: true }, pushed: at(0, 0), other: { differs: true }, pr: null, fork: at(1, 0) });
  assert.deepEqual(found.there.map((b) => b.name), ["fresh", "late"]); // the newest first
  assert.equal(found.more, false);
  const last = branches(refs, null); // GitHub can't say: as of the last fetch
  assert.deepEqual([last.here.find((b) => b.name === "cut").stands, last.here.find((b) => b.name === "moved").stands, last.there.map((b) => b.name)], [at(0, 0), at(0, 0), ["old"]]);
  assert.match(headsQuery({ owner: "me", name: "app" }, ['a"b']), /b0:ref\(qualifiedName:"refs\/heads\/a\\"b"\)/);
  assert.deepEqual(branches("", null), { here: [], there: [], more: false });
});

test("a worktree with work in it is kept", () => {
  assert.equal(keeps({ facts: facts("a") }), null);
  assert.match(keeps({ facts: facts("a", { untracked: 1 }) }), /1 file in its worktree isn't committed/);
  assert.match(keeps({ facts: facts("a", { remote_ahead: 2 }) }), /aren't pushed/);
  assert.match(keeps({ facts: facts("a", { remote_ahead: null }) }), /aren't pushed/);
  assert.ok(keeps({ facts: null }));
});

const PR = { number: 7, headRefName: "feat/login", headRefOid: "abc" }, WHERE = { repo: "me/app", folder: "/code/app" };
async function carried(act, answers = {}) {
  const calls = [];
  const said = await carryOut(async (program, args) => {
    const line = [program, ...args].join(" ");
    calls.push(line);
    const answer = Object.entries(answers).find(([start]) => line.startsWith(start))?.[1] ?? "";
    if (answer instanceof Error) throw answer;
    return answer;
  }, WHERE, PR, act);
  return { calls, said };
}

test("a merge pins the commit and removes the worktree only once GitHub merged it", async () => {
  const act = { kind: "merge", method: "squash", deleteBranch: true, removeTree: true };
  const merge = "gh pr merge --squash --match-head-commit abc --delete-branch 7 -R me/app", view = "gh pr view --json state 7 -R me/app";
  const done = await carried(act, { "gh pr view": '{"state":"MERGED"}' });
  assert.deepEqual(done, { calls: [merge, view, "daft remove --local feat/login"], said: undefined });
  const queued = await carried(act, { "gh pr view": '{"state":"OPEN"}' });
  assert.deepEqual(queued.calls, [merge, view]);
  assert.match(queued.said, /hasn't merged it yet/);
  const refused = await carried(act, { "gh pr view": '{"state":"MERGED"}', daft: new Error("uncommitted changes") });
  assert.match(refused.said, /stayed. uncommitted changes/);
  await assert.rejects(carried(act, { "gh pr merge": new Error("head changed") }), /head changed/);
  assert.deepEqual((await carried({ kind: "merge", method: "rebase" })).calls, ["gh pr merge --rebase --match-head-commit abc 7 -R me/app"]);
});

test("the other actions are one call each", async () => {
  assert.deepEqual((await carried({ kind: "ready" })).calls, ["gh pr ready 7 -R me/app"]);
  assert.deepEqual((await carried({ kind: "base", base: "main" })).calls, ["gh pr edit --base main 7 -R me/app"]);
});

test("links and times", () => {
  assert.equal(compareUrl({ url: "https://github.com/me/app", defaultBranchRef: { name: "main" } }, "fix/a#b"), "https://github.com/me/app/compare/main...fix/a%23b?expand=1");
  assert.deepEqual([38000, 158000, 3720000].map(span), ["38s", "2m 38s", "1h 2m"]);
  assert.equal(ago("2026-01-01T00:00:00Z", Date.parse("2026-01-15T00:00:00Z")), "2w");
});

test("back and forward retrace the same places", () => {
  const trail = { past: [], future: [] };
  assert.equal(step(trail, "list", "past"), undefined);
  visit(trail, "projects"); visit(trail, "list"); // now in #7
  assert.equal(step(trail, "#7", "past"), "list");
  assert.equal(step(trail, "list", "past"), "projects");
  assert.equal(step(trail, "projects", "future"), "list");
  visit(trail, "list"); // now in #8: #7 is no longer ahead
  assert.deepEqual(trail, { past: ["projects", "list"], future: [] });
});

test("a remote's address names its repository on GitHub, or none", () => {
  for (const url of ["git@github.com:me/app.git", "https://github.com/me/app", "https://token@github.com/me/app.git/", "ssh://git@github.com:22/me/app", "ssh://git@ssh.github.com:443/me/app.git"])
    assert.deepEqual(githubRepo(url), { owner: "me", name: "app" }, url);
  assert.deepEqual(githubRepo("git@github.com:me/site.github.io.git"), { owner: "me", name: "site.github.io" });
  for (const url of ["", "git@gitlab.com:me/app.git", "https://notgithub.com/me/app", "/code/app", 'git@github.com:me/a"b']) assert.equal(githubRepo(url), null, url);
});

test("one question counts for every project, and one without an answer doesn't cost the rest", () => {
  const repos = [{ owner: "me", name: "app" }, null, { owner: "me", name: "gone" }, { owner: "me", name: "empty" }];
  assert.deepEqual(countsQuery(repos).match(/r\d+:repository\(owner:"me",name:"\w+"\)/g), ['r0:repository(owner:"me",name:"app")', 'r2:repository(owner:"me",name:"gone")', 'r3:repository(owner:"me",name:"empty")']);
  const data = { r0: { nameWithOwner: "me/renamed", visibility: "PUBLIC", isFork: true, parent: { nameWithOwner: "you/app" }, pullRequests: { totalCount: 3 }, refs: { totalCount: 8 } }, r2: null, r3: { nameWithOwner: "me/empty", visibility: "PRIVATE", isFork: false, parent: null, pullRequests: { totalCount: 0 }, refs: null } };
  assert.deepEqual(countsFrom(repos, data), [{ name: "me/renamed", visibility: "PUBLIC", fork: "you/app", prs: 3, branches: 8 }, null, { name: "me/gone" }, { name: "me/empty", visibility: "PRIVATE", fork: false, prs: 0, branches: 0 }]);
});

test("a number is switched off and on again, and the others stay as they are", () => {
  assert.deepEqual(toggled([], "branches"), ["branches"]);
  assert.deepEqual(toggled(["prs", "branches"], "branches"), ["prs"]);
});

test("a label is colored as on GitHub", () => {
  assert.deepEqual(labelColors("d73a4a", false), { bg: "#d73a4a", text: "#ffffff", border: "#d73a4a" });
  assert.equal(labelColors("a2eeef", false).text, "#000000");
  assert.deepEqual(labelColors("ffffff", false), { bg: "#ffffff", text: "#000000", border: "#bfbfbf" });
  assert.deepEqual(labelColors("a2eeef", true), { bg: "#a2eeef2e", text: "#a2eeef", border: "#a2eeef4d" }); // light enough as it is
  assert.deepEqual(labelColors("000000", true), { bg: "#0000002e", text: "#999999", border: "#9999994d" });
  assert.match(labelColors("0000ff", true).text, /^#(..)\1ff$/); // still blue
});

test("a theme is dark by its background", () => { assert.deepEqual(["#000000", "#1e1e2eff", "#fafafa"].map(isDark), [true, true, false]); });

test("a project is here, only here, or only on GitHub", () => {
  const known = [{ name: "app", path: "/code/app", worktrees: 2 }, { name: "new", path: "/code/new", worktrees: 1 }];
  const all = withClones(known, "/code/app\tgit@github.com:me/app.git\t2\n/code/new\t\t1\n/code/app\tgit@github.com:me/app.git\t2\n/code/Plain\thttps://github.com/me/plain\t1\n");
  assert.deepEqual(all, [{ ...known[0], remote: "git@github.com:me/app.git" }, { ...known[1], remote: "" }, { name: "Plain", path: "/code/Plain", remote: "https://github.com/me/plain", worktrees: 1 }]); // by name, whatever the case
  assert.deepEqual(withClones(known, "").map((p) => p.remote), [undefined, undefined]); // nothing printed isn't "no remote"
  const mine = ["me/App", "me/plain", "me/old"].map((nameWithOwner) => ({ nameWithOwner }));
  assert.deepEqual(notHere(mine, ["me/app", undefined, "me/plain"]), [{ nameWithOwner: "me/old" }]);
  assert.deepEqual(["me/site.github.io", "/code/app", "C:\\code\\app", "/app"].map(isName), [true, false, false, false]);
});

test("a reviewer's verdict stands until the next one, or until they're asked again", () => {
  const by = (login, state) => ({ author: { login }, state });
  const reviews = [by("ana", "APPROVED"), by("ana", "COMMENTED"), by("bo", "COMMENTED"), by("bo", "CHANGES_REQUESTED"), by("cy", "APPROVED"), by("robot", "COMMENTED"), by("me", "PENDING")];
  assert.deepEqual(reviewers({ author: { login: "app/robot" }, reviews, reviewRequests: [{ login: "cy" }, { name: "Core", slug: "me/core" }] }).map((v) => `${v.name} ${v.state}`), ["ana APPROVED", "bo CHANGES_REQUESTED", "cy REQUESTED", "Core REQUESTED"]);
});

test("a conversation is in order, without reviews that only answered", () => {
  const threads = [{ id: "t", comments: [{ review: "b" }, { review: "c" }] }], at = (day) => `2026-01-0${day}T00:00:00Z`;
  const reviews = [{ id: "a", state: "APPROVED", body: "", submittedAt: at(4) }, { id: "b", state: "COMMENTED", body: "", submittedAt: at(1) }, { id: "c", state: "COMMENTED", body: "", submittedAt: at(2) }, { id: "d", state: "PENDING", body: "Not sent", submittedAt: null }];
  const said = conversation({ comments: [{ id: "x", createdAt: at(3) }], reviews, threads });
  assert.deepEqual(said.map((c) => [c.id, c.threads?.length]), [["b", 1], ["x", undefined], ["a", 0]]);
  assert.deepEqual(conversation({}), []);
});

test("a README's links lead to its repository", () => {
  const url = "https://github.com/me/app", of = (text, path = "README.md") => absolute(text, url, path);
  assert.equal(of("[![ci](https://ci/x.svg)](docs/ci.md) ![shot](./a.png) [up](#use) [mail](mailto:me@x)"), `[![ci](https://ci/x.svg)](${url}/blob/HEAD/docs/ci.md) ![shot](${url}/raw/HEAD/a.png) [up](${url}#use) [mail](mailto:me@x)`);
  assert.equal(of('<img src="logo.svg"> <a href="/LICENSE">', ".github/README.md"), `<img src="${url}/raw/HEAD/.github/logo.svg"> <a href="${url}/blob/HEAD/LICENSE">`);
  assert.equal(of("```\n[a](b)\n```\n[a]: b.md"), `\`\`\`\n[a](b)\n\`\`\`\n[a]: ${url}/blob/HEAD/b.md`);
});

test("a picture becomes a link, or its words in one", () => {
  assert.equal(unpictured("![A shot](a.png) ![](b.png) [![ci](x_(1).svg)](ci.md) [![ci][x]][ci]"), "[A shot](a.png) [Picture](b.png) [ci](ci.md) [ci][ci]");
  assert.equal(unpictured('<a href="x"><img src="y" alt="Docs"></a><img src="z">'), '<a href="x">Docs</a>');
  assert.equal(unpictured("```\n![a](b)\n```"), "```\n![a](b)\n```");
});

test("an odd text can't hold up the pane, and only web and mail links open", () => {
  assert.equal(cut("abc", 3), "abc");
  assert.equal(cut("abcd", 3), "abc\n\n…");
  const from = performance.now();
  for (const piece of ["![", "![a](", "![](((", "<img ", "]( ", "\n[x", "```a\n"]) absolute(unpictured(piece.repeat(20000 / piece.length)), "https://github.com/me/app", "README.md");
  assert.ok(performance.now() - from < 1000);
  for (const url of ["https://a.b", "http://a.b", "MAILTO:a@b.c"]) assert.ok(isWeb(url));
  for (const url of ["file:///Applications/Calculator.app", "vscode://x", "javascript:alert(1)", "//a.b", " https://a.b", "a.md"]) assert.ok(!isWeb(url));
});

test("a clone goes where the others are, and an issue's branch is named after it", () => {
  assert.equal(usualFolder(["/me/code/a", "/tmp/x", "/me/code/b"]), "/me/code");
  assert.equal(usualFolder([]), null);
  assert.equal(branchFor({ number: 3, title: "The list is empty!" }), "3-the-list-is-empty");
  assert.equal(branchFor({ number: 3, title: "רשימה" }), "issue-3");
  assert.equal(branchFor({ number: 3, title: "--fork $(rm) ../x" }), "3-fork-rm-x");
  assert.ok(branchFor({ number: 3, title: "word ".repeat(40) }).length <= 50);
});

test("what daft says is told without the terminal's part", () => {
  const sync = daftSays({
    code: 1,
    stdout: "Pruning origin\nURL: x\n * — pruned feat/merged — removed worktree, local branch, remote tracking branch\nPruned 1 branch, removed 1 worktree\nUpdating from origin\n * ✓ up to date feat/behind\n * ⊘ skipped feat/dirty\n * ✗ failed feat/gone\n * ✓ updated ✦ main\n   Updating 6a..93\n   Fast-forward\n",
    stderr: "warning: Skipping feat/gone: remote branch is gone but the local branch is not merged into main (use --force to delete anyway)\nwarning: Skipped 1 gone-but-unmerged branch (use --force to delete): feat/gone\nwarning: Skipping 'feat/dirty': has uncommitted changes (use --force to update anyway)\nwarning:  * ⊘ diverged feat/both\nerror: Failed to update 'feat/gone': Failed: Git pull failed: Your configuration specifies to merge with the ref 'refs/heads/feat/gone'\nfrom the remote, but no such ref was fetched.\n\nerror: 1 worktree updated, 1 worktree failed\nError: 1 worktree(s) failed to update\n",
  });
  assert.equal(sync.sum, "Pruned 1 branch, removed 1 worktree. 1 worktree updated, 1 no longer on GitHub");
  assert.deepEqual(sync.lines.map((l) => [l.state, l.text]), [
    ["pass", "feat/merged: removed"], ["pass", "main: updated"],
    ["skip", "feat/gone: remote branch is gone but the local branch is not merged into main"], ["skip", "feat/dirty: has uncommitted changes"],
    ["skip", "feat/both: not updated, it has commits that GitHub doesn't"],
  ]);
  // daft 1.28 says "updated" of a branch that has diverged, which it left alone.
  assert.deepEqual(daftSays({ stdout: " * [updated] feat/safe\nNothing to update\n" }), { sum: "Nothing to update", lines: [{ state: "skip", text: "feat/safe: not updated, it has commits that GitHub doesn't" }] });
  assert.deepEqual(daftSays({ code: 1, stderr: "error: Failed to update 'a': Failed: Git pull failed: Your configuration specifies to merge with the ref 'refs/heads/a'\nfrom the remote, but no such ref was fetched.\n\nerror: 1 worktree failed\nError: 1 worktree(s) failed to update\n" }).lines, [{ state: "skip", text: "a: no longer on GitHub" }]);
  assert.deepEqual(daftSays({ code: 1, stderr: "error: cannot delete 'feat/x': has uncommitted changes in worktree (use -D to force)\nError: Aborting: 1 of 1 branch failed validation. No branches were deleted.\n" }).lines, [{ state: "fail", text: "cannot delete 'feat/x': has uncommitted changes in worktree" }]);
  assert.deepEqual(daftSays({ code: 1, stderr: "Error: git fetch failed\n\nCaused by:\n    Git fetch failed: fatal: unable to access\n" }).lines, [{ state: "fail", text: "git fetch failed: unable to access" }]);
  assert.deepEqual(daftSays({ stdout: "Cloned into 'app'\n", stderr: "Untrusted repo — 1 daft.yml hook not run: post-clone\n   To run them, trust this repo:       daft hooks trust\n" }).lines, [{ state: "skip", text: "Untrusted repo — 1 daft.yml hook not run: post-clone. If you trust it, run daft hooks trust in it." }]);
  const mixed = daftSays({ code: 1, stderr: "error: Failed to update 'a': Failed: merge with the ref 'refs/heads/a'\nfrom the remote, but no such ref was fetched.\nerror: Failed to update 'b': Failed: disk full\nerror: 2 worktrees failed\n" });
  assert.deepEqual([mixed.sum, mixed.lines.map((l) => l.state)], ["2 worktrees failed", ["skip", "fail"]]);
  assert.deepEqual(daftSays({}), { sum: null, lines: [] });
  assert.equal(daftSays({ code: 2 }).lines[0].state, "fail");
});

test("a throwaway worktree has its facts, though it's on no branch", () => {
  const [tree] = worktrees("worktree /code/app/main-fork\nHEAD 1\ndetached", [{ kind: "worktree", name: "main-fork", is_sandbox: true, staged: 1 }]);
  assert.equal(tree.branch, null);
  assert.equal(tree.facts.staged, 1);
});
