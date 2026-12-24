// Loads both mods in Herdr's checker, then draws every state of the pane there.
// The checker alone sees only a mod's first frame, which here is "Loading".
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const mods = resolve(import.meta.dirname, "../mods");
// `parts`: it can be checked in smaller parts, so when time runs out it isn't tried again but answers false.
function check(folder, what, parts) {
  // Herdr gives the checker 30 seconds to start and a frame a time limit. A busy computer misses both.
  let r;
  for (let tries = 0; tries < 4; tries++) {
    r = spawnSync("herdr-app", ["check", folder], { encoding: "utf8" });
    if (r.status === 0 || !/^interrupted$|did not connect/m.test(r.stderr + r.stdout)) break;
    if (parts) return false;
  }
  if (r.error || r.status !== 0) { console.error(`${what}: ${r.error?.message ?? (r.stderr || r.stdout).trim()}`); process.exitCode = 1; }
  else console.log(`${what}: ok`);
  return true;
}
check(join(mods, "origin"), "origin");
check(join(mods, "origin-toggle"), "origin-toggle");

const temp = mkdtempSync(join(tmpdir(), "herdr-prs-"));
try {
  cpSync(join(mods, "origin"), temp, { recursive: true });
  writeFileSync(join(temp, "pane.js"), readFileSync(join(temp, "main.js"), "utf8").replace('from "herdr"', 'from "./host.js"'));
  cpSync(join(import.meta.dirname, "states.js"), join(temp, "states.js"));
  writeFileSync(join(temp, "host.js"), `import { data } from "./states.js";
export { theme, setShared, home, openOverlay, closeOverlay, run } from "herdr";
export const spaces = () => data.spaces, panes = () => data.panes, focused = () => data.focused;
export const settings = () => ({ dark: true, zoom: 1 }), shared = () => null;
export const props = () => data.props, exec = () => new Promise(() => {});`);
  const { states } = await import(pathToFileURL(join(temp, "states.js")));
  const names = Object.keys(states), RUNS = Math.ceil(names.length / 4); // all of them don't fit in one frame's time
  for (let run = 0; run < RUNS; run++) {
    const group = names.filter((_, i) => i % RUNS === run); // neighbours are alike, so the slow ones are spread
    if (!draw(group)) group.forEach((name) => draw([name]));
  }
  function draw(group) {
    writeFileSync(join(temp, "main.js"), `import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import Origin from "./pane.js";
import { data, states } from "./states.js";
export default class States extends Origin {
  init(p, cx) { super.init(p, cx); this.handle = cx.focus_handle(); }
  render(cx) {
    return v_flex().children(${JSON.stringify(group)}.map((name) => {
      data.props = null; // what Herdr gives a pane
      Object.assign(this, { menu: false, tab: "prs", all: false, natural: undefined, trail: { past: [], future: [] }, open: null, detail: null, detailError: null, confirm: null, ask: null, more: false, unnamed: false, narrow: false, busy: null, notes: {}, byTree: new Map(), inbox: null, inboxError: null, projects: null, away: null, awayError: null, projectsOn: null, projectsAt: Infinity, pinned: false });
      try { states[name](this); return div().id(name).h(700).child(super.render(cx)); }
      catch (e) { throw new Error(name + ": " + e.message); }
    }));
  }
}`);
    return check(temp, group.join(", "), group.length > 1);
  }
} finally { rmSync(temp, { recursive: true, force: true }); }
