// Opens the Origin pane at the right of the shown tab, or closes it, then
// closes itself. A key or a button runs it with mod.open; it never draws anything.
import { View, div } from "gpui-kit";
import { panes, focused, run, closeOverlay, props, setShared } from "herdr";

export default class OriginToggle extends View {
  init() {
    const overlay = props()?.overlay;
    if (!overlay) return; // herdr-app check
    const { tab, pane } = focused() ?? {}, open = panes().find((p) => p.tab === tab && p.mod === "origin");
    if (open) run("pane.close", { pane: open.pane });
    else {
      setShared("origin.fit", tab); // a split takes half the tab: the new pane narrows itself
      run("pane.split", { direction: "right", mod: "origin" });
      if (pane) run("pane.focus", { pane }); // nothing in it is typed: leave the keyboard in the terminal
    }
    closeOverlay(overlay);
  }
  render() { return div(); }
}
