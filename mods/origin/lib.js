// What the pane decides, without Herdr: `node --test` runs this file as it is.

const BAD = ["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE", "STALE"];
const ORDER = { fail: 0, pending: 1, pass: 2, skip: 3 };

function checkState(c) {
  if (c.__typename === "StatusContext") return c.state === "SUCCESS" ? "pass" : BAD.includes(c.state) ? "fail" : "pending";
  if (c.status !== "COMPLETED") return "pending";
  return c.conclusion === "SUCCESS" ? "pass" : BAD.includes(c.conclusion) ? "fail" : "skip";
}

// One entry per check, failures first. A re-run replaces the earlier run of the same name.
export function checks(rollup) {
  const latest = new Map();
  for (const c of rollup ?? []) {
    const name = c.context ?? c.name, id = `${c.workflowName ?? ""}/${name}`;
    if ((latest.get(id)?.startedAt ?? "") > (c.startedAt ?? "")) continue;
    latest.set(id, { name, state: checkState(c), url: c.detailsUrl || c.targetUrl || null, startedAt: c.startedAt || null, completedAt: c.completedAt || null });
  }
  return [...latest.values()].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
}

export const count = (list, state) => list.filter((c) => c.state === state).length;
export const overall = (list) => ["fail", "pending", "pass"].find((state) => count(list, state)) ?? "none";
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ""}` : `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
}

export function ago(iso, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return "";
  for (const [unit, size] of [["y", 31536000], ["mo", 2592000], ["w", 604800], ["d", 86400], ["h", 3600], ["m", 60]]) if (s >= size) return `${Math.floor(s / size)}${unit}`;
  return "now";
}

// Why GitHub won't merge it now, or null when it will.
export function blocker(pr) {
  if (pr.isDraft) return "Draft";
  if (pr.mergeable === "CONFLICTING" || pr.mergeStateStatus === "DIRTY") return "Conflicts";
  if (pr.mergeStateStatus === "BEHIND") return "Behind its base";
  if (pr.mergeStateStatus === "BLOCKED") {
    const failing = count(pr.checks ?? [], "fail");
    if (failing) return `${plural(failing, "check")} failing`;
    if (pr.reviewDecision === "CHANGES_REQUESTED") return "Changes requested";
    if (count(pr.checks ?? [], "pending")) return "Checks running";
    return pr.reviewDecision === "REVIEW_REQUIRED" ? "Needs review" : "Blocked";
  }
  if (!["CLEAN", "UNSTABLE", "HAS_HOOKS"].includes(pr.mergeStateStatus) || pr.mergeable !== "MERGEABLE") return "Checking";
  return null;
}

export const login = (author) => (author?.login ?? "ghost").replace(/^app\//, "");

// Who was asked for a review, and what each reviewer said last. Comments don't take back an earlier verdict.
export function reviewers(pr) {
  const said = new Map(), own = login(pr.author);
  for (const { author, state } of pr.reviews ?? []) if (login(author) !== own && state !== "PENDING" && (state !== "COMMENTED" || !said.has(login(author)))) said.set(login(author), state);
  for (const asked of pr.reviewRequests ?? []) said.set(asked.login ?? asked.name ?? asked.slug, "REQUESTED"); // again, after a review
  return [...said].map(([name, state]) => ({ name, state }));
}

// What was said, oldest first. A review has the threads it started in the code, and one that only answered in others isn't shown.
export function conversation({ comments = [], reviews = [], threads = [] }) {
  const given = reviews.filter((v) => v.state !== "PENDING").map((v) => ({ ...v, createdAt: v.submittedAt, threads: threads.filter((th) => th.comments[0]?.review === v.id) }));
  return [...comments, ...given.filter((v) => v.body?.trim() || v.threads.length || v.state !== "COMMENTED")].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

// The ways of merging this repository allows, the usual one first.
const METHODS = [["squash", "Squash and merge", "squashMergeAllowed"], ["merge", "Create a merge commit", "mergeCommitAllowed"], ["rebase", "Rebase and merge", "rebaseMergeAllowed"]];
export const methods = (repo) => METHODS.filter(([, , allowed]) => repo?.[allowed]).map(([id, label]) => ({ id, label }));
export const canWrite = (repo) => ["WRITE", "MAINTAIN", "ADMIN"].includes(repo?.viewerPermission);

// The folder to work from, for every worktree of a repository and its bare root alike.
export const repoFolder = (commonDir) => commonDir.replace(/\/\.git\/?$/, "") || "/";

// `git worktree list --porcelain`, with what `daft list` knows of each branch.
export function worktrees(porcelain, facts = [], root = "") {
  const place = (path) => (path?.startsWith("/") ? path : `${root}/${path}`.split("/").reduce((at, part) => (part === ".." ? at.slice(0, -1) : part && part !== "." ? [...at, part] : at), [""]).join("/")); // daft's are relative
  return porcelain.split("\n\n").map((block) => {
    const field = (name) => block.match(new RegExp(`^${name} (.+)$`, "m"))?.[1] ?? null;
    const path = field("worktree"), branch = field("branch")?.replace("refs/heads/", "") ?? null;
    const known = facts.find((f) => f.kind === "worktree" && (branch ? f.name === branch : f.is_sandbox ? f.name === path?.split("/").pop() : f.path && place(f.path) === path)) ?? null;
    return { path, branch: branch ?? (known && !known.is_sandbox ? known.name : null), bare: /^bare$/m.test(block), facts: known }; // git gives no branch in the middle of a rebase
  }).filter((w) => w.path && !w.bare);
}

// What git knows of the branches here, and of GitHub's as they were when it last fetched.
export const REFS = ["for-each-ref", `--format=${["refname", "objectname", "upstream:remotename", "upstream:remoteref", "upstream:track,nobracket", "committerdate:iso-strict"].map((f) => `%(${f})`).join("%09")}`, "refs/heads", "refs/remotes/origin"];
const HEAD = "target{oid ...on Commit{committedDate}}";
// GitHub's own as they are now: each of `names`, and the others. shortcut: the first 100, page when someone misses one
export const headsQuery = ({ owner, name }, names) => `{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){refs(refPrefix:"refs/heads/",first:100){totalCount nodes{name ${HEAD}}} ${names.map((n, i) => `b${i}:ref(qualifiedName:${JSON.stringify(`refs/heads/${n}`)}){name ${HEAD}}`).join(" ")}}}`;
export function headsFrom({ refs, ...named }) {
  return { total: refs.totalCount, at: new Map([...refs.nodes, ...Object.values(named)].filter(Boolean).map((b) => [b.name, { oid: b.target.oid, date: b.target.committedDate }])) };
}

// The branches here with how each stands with GitHub, and the ones that are only there. `heads` is null when
// GitHub can't say, and then it's as of the last fetch. `stands`: null when it can't be told, or
//   none: it was never pushed   gone: deleted there   differs: they share a name, and neither follows the other
//   push, pull: commits only here, only there   more: GitHub has some that weren't fetched
export function branches(refs, heads) {
  const here = [], there = new Map();
  for (const line of refs.split("\n")) {
    const [ref, oid, remote, follows, track, date] = line.split("\t");
    if (ref.startsWith("refs/heads/")) here.push({ name: ref.slice(11), oid, remote, follows, track, date });
    else if (ref.startsWith("refs/remotes/origin/") && ref !== "refs/remotes/origin/HEAD") there.set(ref.slice(20), { oid, date });
  }
  const stands = (b, name) => {
    const count = (word) => Number(new RegExp(`${word} (\\d+)`).exec(b.track)?.[1] ?? 0), moves = { push: count("ahead"), pull: count("behind"), more: false };
    if (b.follows && name === null) return b.track === "gone" || !b.track ? null : moves; // a fork's, or a pull request's
    const last = there.get(name), now = heads ? heads.at.get(name) : last;
    if (!now) return b.follows || last ? { gone: true } : { none: true };
    if (!b.follows || b.track === "gone") return now.oid === b.oid ? { push: 0, pull: 0, more: false } : { differs: true };
    return { ...moves, more: now.oid !== last?.oid && now.oid !== b.oid };
  };
  const taken = new Set(), local = here.map((b) => {
    const name = !b.follows ? b.name : b.remote === "origin" && b.follows.startsWith("refs/heads/") ? b.follows.slice(11) : null;
    taken.add(name);
    return { name: b.name, date: b.date, remote: name, stands: stands(b, name) };
  });
  const rest = [...(heads?.at ?? there)].filter(([name]) => !taken.has(name)).map(([name, { date }]) => ({ name, date }));
  return { here: local, there: rest.sort((a, b) => (a.date < b.date ? 1 : -1)), more: Boolean(heads && heads.total > heads.at.size) };
}

// The worktree a folder is in: the deepest one, since some layouts put worktrees inside another.
export const treeOf = (folder, trees) => trees.filter((w) => folder === w.path || folder?.startsWith(`${w.path}/`)).sort((a, b) => b.path.length - a.path.length)[0] ?? null;

// A fork's branch can share a name with one of ours, so only this repository's own branches match.
export const treeFor = (pr, trees) => (pr.isCrossRepository ? null : trees.find((w) => w.branch === pr.headRefName) ?? null);

export const uncommitted = (w) => (w?.facts ? w.facts.staged + w.facts.unstaged + w.facts.untracked + (w.facts.conflicted ?? 0) : null);

// Why a merged pull request's worktree has to stay, or null when daft may take it.
export function keeps(w) {
  const files = uncommitted(w);
  if (files === null) return "daft doesn't know this worktree";
  if (files) return `${plural(files, "file")} in its worktree ${files === 1 ? "isn't" : "aren't"} committed`;
  return w.facts.remote_ahead === 0 ? null : "its worktree has commits that aren't pushed";
}

export const compareUrl = (repo, branch) => `${repo.url}/compare/${[repo.defaultBranchRef.name, branch].map((b) => b.split("/").map(encodeURIComponent).join("/")).join("...")}?expand=1`;

// Carries out a confirmed action. `call(program, args, options)` resolves with what the program
// printed and rejects when it fails. Resolves with something to tell the person, or nothing.
// -R keeps gh away from local branches: in a worktree it would try to switch them.
export async function carryOut(call, { repo, folder }, pr, act) {
  const gh = (...args) => call("gh", ["pr", ...args, String(pr.number), "-R", repo]);
  if (act.kind === "ready") { await gh("ready"); return; }
  if (act.kind === "base") { await gh("edit", "--base", act.base); return; }
  await gh("merge", `--${act.method}`, "--match-head-commit", pr.headRefOid, ...(act.deleteBranch ? ["--delete-branch"] : []));
  if (!act.removeTree) return;
  // With a merge queue gh succeeds before anything is merged.
  if (JSON.parse(await gh("view", "--json", "state")).state !== "MERGED") return "GitHub hasn't merged it yet, so its worktree stays.";
  // Without --force: daft refuses to remove anything that isn't safely on GitHub.
  try { await call("daft", ["remove", "--local", pr.headRefName], { cwd: folder, timeout: 600000 }); }
  catch (e) { return `Merged, but its worktree stayed. ${e.message}`; }
}

// ---- daft's own commands

// Where most of these repositories are, for one more.
export function usualFolder(paths) {
  const seen = new Map();
  for (const path of paths) { const up = path.slice(0, path.lastIndexOf("/")); seen.set(up, (seen.get(up) ?? 0) + 1); }
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// The branch to start for an issue, named as GitHub does it.
export function branchFor({ number, title }) {
  const words = title.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  let name = words.length ? String(number) : `issue-${number}`;
  for (const word of words) { if (name.length + word.length >= 50) break; name += `-${word}`; }
  return name;
}

// What daft printed, as a sum and lines with a state each, without what only helps in a terminal.
export function daftSays({ code = 0, stdout = "", stderr = "" }) {
  const sums = [], lines = [], split = (text) => text.replace(/\x1b\[[\d;]*m/g, "").split("\n").map((line) => line.trimEnd());
  const add = (state, text) => lines.push({ state, text: text.replace(/\s*\(use -[^)]*\)/g, "").replace(/^Skipping '?([^':]+)'?: /, "$1: ") });
  split(stdout).forEach((line, i, all) => {
    const [, tag, word = tag, branch] = /^ \* (?:\[([a-z ]+)\]|\S ([a-z ]+?)) (?:✦ )?(\S+)(?: — .+)?$/.exec(line) ?? [];
    if (word === "pruned") add("pass", `${branch}: removed`);
    // daft calls a branch that has diverged "updated" too. When one really moved, git's own lines follow.
    else if (word === "updated") add(...(all[i + 1]?.startsWith("   ") ? ["pass", `${branch}: updated`] : ["skip", `${branch}: not updated, it has commits that GitHub doesn't`]));
    else if (/^(\d+ |(Updated|Pruned|Skipped|Deleted|Nothing) )/.test(line)) sums.push(line);
  });
  const fatal = /fatal: (.+)/.exec(stderr)?.[1];
  let lost = 0; // branches daft counts as failed because GitHub no longer has them
  for (const line of split(stderr)) {
    const [, kind, text] = /^(warning|error|Error): +(.+)$/.exec(line) ?? [], diverged = /^\* \S diverged (.+)$/.exec(text)?.[1];
    if (diverged) add("skip", `${diverged}: not updated, it has commits that GitHub doesn't`);
    else if (/^\d+ worktrees? /.test(text)) sums.push(text);
    else if (/^(Skipped \d|\d+ worktree\(s\)|Aborting)/.test(text)) continue; // said already
    else if (text) add(kind === "warning" ? "skip" : "fail", kind === "Error" && fatal && !text.includes(fatal) ? `${text}: ${fatal}` : text);
    else if (/no such ref was fetched/.test(line)) { // its branch on GitHub is gone, which prune has said if it ran
      const gone = /'([^']+)'/.exec(lines.pop()?.text)?.[1]; lost++;
      if (!lines.some((l) => l.text.startsWith(`${gone}: `))) add("skip", `${gone}: no longer on GitHub`);
    } else if (/^Untrusted repo/.test(line)) add("skip", `${line}. If you trust it, run daft hooks trust in it.`);
  }
  if (code && !lines.length) add("fail", (stderr || stdout).trim().slice(0, 300) || "daft failed and didn't say why.");
  const sum = sums.join(". ").replace(/(\d+) worktrees? failed/, (all, n) => (Number(n) === lost ? `${n} no longer on GitHub` : all));
  return { sum: sum || null, lines };
}

// Back and forward, as in a browser: going somewhere new drops what was ahead.
export function visit(trail, from) { trail.past = [...trail.past.slice(-49), from]; trail.future = []; }
export function step(trail, from, to) {
  const view = trail[to].pop();
  if (view) trail[to === "past" ? "future" : "past"].push(from);
  return view;
}

// ---- labels

// A label as GitHub draws it from its one color. In light mode it's solid, with black or white text. In dark
// mode it's a tint, and the text and border are the color made light enough to read. The numbers are GitHub's.
const channels = (hex) => hex.replace("#", "").match(/../g).slice(0, 3).map((c) => parseInt(c, 16) / 255);
const brightness = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const isDark = (hex) => brightness(channels(hex)) < 0.5;
export function labelColors(hex, dark) {
  const rgb = channels(hex), seen = brightness(rgb);
  const light = (Math.max(...rgb) + Math.min(...rgb)) / 2, room = (l) => 1 - Math.abs(2 * l - 1);
  // The same hue and saturation at another lightness.
  const at = (l) => `#${rgb.map((c) => Math.round(255 * (l + (room(light) ? ((c - light) * room(l)) / room(light) : 0))).toString(16).padStart(2, "0")).join("")}`;
  if (!dark) return { bg: `#${hex}`, text: seen < 0.453 ? "#ffffff" : "#000000", border: seen > 0.96 ? at(light - 0.25) : `#${hex}` };
  const text = at(Math.min(1, light + Math.max(0, 0.6 - seen)));
  return { bg: `#${hex}2e`, text, border: `${text}4d` };
}

// ---- what each project has on GitHub

export const toggled = (list, id) => (list.includes(id) ? list.filter((other) => other !== id) : [...list, id]);

// The repository a remote's address names. null: it isn't on GitHub.
export function githubRepo(url) {
  const [, owner, name] = /(?:^|[@/.])github\.com(?::\d+)?[/:]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url) ?? [];
  return owner ? { owner, name } : null;
}

// A repository that is here goes by its folder, one that is only on GitHub by "owner/name".
export const isName = (place) => /^[\w.-]+\/[\w.-]+$/.test(place);

// Of your repositories on GitHub, those that none of the clones here came from.
export function notHere(mine, names) {
  const here = new Set(names.filter(Boolean).map((name) => name.toLowerCase()));
  return mine.filter((repo) => !here.has(repo.nameWithOwner.toLowerCase()));
}

// What CLONES printed: the projects daft knows with their remotes, and the clones beside them that it doesn't.
export function withClones(known, printed) {
  const rows = new Map(printed.split("\n").filter(Boolean).map((line) => line.split("\t")).map(([path, remote, trees]) => [path, { remote, trees: Number(trees) }]));
  const others = [...rows].filter(([path]) => !known.some((p) => p.path === path)).map(([path, { remote, trees }]) => ({ name: path.split("/").pop(), path, remote, worktrees: trees }));
  return [...known.map((p) => ({ ...p, remote: rows.get(p.path)?.remote })), ...others].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)); // Herdr's localeCompare puts capitals first
}

const outsideCode = (markdown, change) => markdown.split(/(^ {0,3}```[\s\S]*?^ {0,3}```)/m).map((part, i) => (i % 2 ? part : change(part))).join("");

// Other people's text: cut before anything searches it, and every search below stops after a set length, so an odd text can't freeze the pane.
export const cut = (text, most) => (text.length > most ? `${text.slice(0, most)}\n\n…` : text);
// Links in it can be to anything. A file, or an app's own address, isn't opened.
export const isWeb = (url) => /^(https?|mailto):/i.test(url);

// Herdr draws no pictures from the web in Markdown, and leaves a gap. Link to one by its description, or say that if it's in a link already.
export const unpictured = (markdown) => outsideCode(markdown, (part) => part
  .replace(/!\[([^\]]{0,500})\](?:\((?:[^()]|\([^()]{0,500}\)){0,2000}\)|\[[^\]]{0,500}\])(?=\s{0,9}\])/g, "$1")
  .replace(/!\[([^\]]{0,500})\](\((?:[^()]|\([^()]{0,500}\)){0,2000}\)|\[[^\]]{0,500}\])/g, (_all, says, to) => `[${says || "Picture"}]${to}`)
  .replace(/<img\b[^>]{0,2000}>/gi, (tag) => /\balt=(["'])(.*?)\1/i.exec(tag)?.[2] ?? ""));

// A README's links and pictures are relative to its file.
export function absolute(markdown, url, path) {
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  const full = (to) => (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(to) ? to : to.startsWith("#") ? url + to
    : `${url}/${/\.(png|jpe?g|gif|svg|webp)$/i.test(to) ? "raw" : "blob"}/HEAD/${to.startsWith("/") ? to.slice(1) : folder + to.replace(/^\.\//, "")}`);
  return outsideCode(markdown, (part) => part.replace(/(\]\(\s{0,9}<?|\b(?:src|srcset|href)=["']|^ {0,3}\[[^\]]{1,500}\]:\s{0,9}<?)([^\s)"'>]+)/gm, (_all, before, to) => before + full(to)));
}

// What a row needs to know of a repository on GitHub. GitHub's name wins: a remote can have an old one.
export const ABOUT = 'nameWithOwner visibility isFork parent{nameWithOwner} pullRequests(states:OPEN){totalCount} refs(refPrefix:"refs/heads/"){totalCount}';
export const aboutOf = (repo) => ({ name: repo.nameWithOwner, visibility: repo.visibility, fork: repo.isFork && (repo.parent?.nameWithOwner ?? true), prs: repo.pullRequests.totalCount, branches: repo.refs?.totalCount ?? 0 });

// One question for all of them, which costs GitHub no more than one for each.
// shortcut: not split up, do that when someone has hundreds of projects.
export const countsQuery = (repos) => `{${repos.map((r, i) => (r ? `r${i}:repository(owner:"${r.owner}",name:"${r.name}"){${ABOUT}}` : "")).filter(Boolean).join(" ")}}`;

// Per project: null without a GitHub remote, only its name when GitHub has no answer.
export const countsFrom = (repos, data) => repos.map((r, i) => {
  const found = data?.[`r${i}`];
  return r && (found ? aboutOf(found) : { name: `${r.owner}/${r.name}` });
});
