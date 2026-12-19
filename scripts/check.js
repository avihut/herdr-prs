// Loads both mods in Herdr's checker, then draws every state of the pane there.
// The checker alone sees only a mod's first frame, which here is "Loading".
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const mods = resolve(import.meta.dirname, "../mods");
function check(folder, what) {
  const r = spawnSync("herdr-app", ["check", folder], { encoding: "utf8" });
  if (r.error || r.status !== 0) { console.error(`${what}: ${r.error?.message ?? (r.stderr || r.stdout).trim()}`); process.exitCode = 1; }
  else console.log(`${what}: ok`);
}
check(join(mods, "prs"), "prs");
check(join(mods, "prs-toggle"), "prs-toggle");

const temp = mkdtempSync(join(tmpdir(), "herdr-prs-"));
try {
  cpSync(join(mods, "prs"), temp, { recursive: true });
  writeFileSync(join(temp, "pane.js"), readFileSync(join(temp, "main.js"), "utf8").replace('from "herdr"', 'from "./host.js"'));
  cpSync(join(import.meta.dirname, "states.js"), join(temp, "states.js"));
  writeFileSync(join(temp, "host.js"), `import { data } from "./states.js";
export { theme, setShared, openOverlay, closeOverlay, run } from "herdr";
export const spaces = () => data.spaces, panes = () => data.panes, focused = () => data.focused;
export const settings = () => ({ dark: true, zoom: 1 }), window = () => null, shared = () => null;
export const props = () => ({ url: "https://github.com/me/app/pull/7" }), exec = () => new Promise(() => {});`);
  writeFileSync(join(temp, "main.js"), `import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import Prs from "./pane.js";
import { states } from "./states.js";
export default class States extends Prs {
  init(p, cx) { super.init(p, cx); this.handle = cx.focus_handle(); }
  render(cx) {
    return v_flex().children(Object.entries(states).map(([name, set]) => {
      Object.assign(this, { menu: false, tab: "prs", open: null, detail: null, detailError: null, confirm: null, more: false, busy: null, notes: {}, inbox: null, inboxError: null, projects: null, pinned: false });
      try { set(this); return div().id(name).h(700).child(super.render(cx)); }
      catch (e) { throw new Error(name + ": " + e.message); }
    }));
  }
}`);
  check(temp, "every state");
} finally { rmSync(temp, { recursive: true, force: true }); }
