// Opens the Pull requests pane at the right of the shown tab, or closes it, then
// closes itself. A key or a button runs it with mod.open; it never draws anything.
import { View, div } from "gpui-kit";
import { panes, focused, run, closeOverlay, props, setShared } from "herdr";

export default class PrsToggle extends View {
  init() {
    const overlay = props()?.overlay;
    if (!overlay) return; // herdr-app check
    const { tab, pane } = focused() ?? {}, open = panes().find((p) => p.tab === tab && p.mod === "prs");
    if (open) run("pane.close", { pane: open.pane });
    else {
      setShared("prs.fit", Date.now()); // a split takes half the tab: the new pane narrows itself
      run("pane.split", { direction: "right", mod: "prs" });
      if (pane) run("pane.focus", { pane }); // nothing in it is typed: leave the keyboard in the terminal
    }
    closeOverlay(overlay);
  }
  render() { return div(); }
}
