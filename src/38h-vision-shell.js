// ---------- Vision shell: shared constants and the one place the Vision motion layer is switched on ----------
// Pickers and numbers (38m), dialogs (38n), tab moves and the curtain (38o), the scroll's weight (38l), the top bar (38q),
// the Day/Week folder (38r) and Vision Wrapped (38v, 38w) use these. Everything here is Vision (Liquid) only.
const labSay = (en, vi) => (LANG === 'vi' ? vi : en);
let LAB_PLUGIN = null; // the instance visionShell was given: the plugin id differs between the dev build and Vision
const labPlugin = () => LAB_PLUGIN;
const labPage = () => document.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard');
const labStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || motionLevel() !== 'full';
const labMotion = () => typeof document !== 'undefined' && !!document.body && isLiquid() && motionLevel() === 'full';
const labOut = 'cubic-bezier(0.26, 1, 0.48, 1)';
const labEase = 'cubic-bezier(0.48, 0, 0.11, 1)';
let labSeq = 0; // a token for each running roll or swap, so a late timer can tell it has been replaced

const LAB_MARKS = ['data-tvj-lab', 'data-tvj-bar'];
/** The marks the Vision CSS keys on, on <body>: on in Vision (Liquid), off in any other look. */
function visionMark() {
  if (typeof document === 'undefined' || !document.body || !document.body.setAttribute) return;
  if (isLiquid()) { bodyAttr('data-tvj-lab', 'on'); if (typeof labBarApply === 'function') labBarApply(); return; }
  for (const name of LAB_MARKS) bodyAttr(name, null);
}

/** Switches the Vision layer on when the plugin loads. Everything it listens to is released when the plugin unloads. */
function visionShell(plugin) {
  LAB_PLUGIN = plugin;
  if (typeof document === 'undefined' || !document.body || !document.body.setAttribute) return;
  visionMark();
  if (typeof labWatchBar === 'function') labWatchBar(plugin); // 38q: the bar tucks while you read
  if (typeof labGlide === 'function') labGlide(plugin); // 38l: the wheel eases the page
  for (const View of [DashboardView, JournalView, AccountsView, TrueVisionView, LogicView, LessonsView]) {
    const proto = View && View.prototype;
    if (!proto || proto.__visionFlowRender || typeof proto.render !== 'function') continue;
    const render = proto.render;
    proto.render = function (...args) {
      const result = render.apply(this, args);
      if (result && typeof result.then === 'function') return result.then((value) => { labFlow(this, this.contentEl); return value; });
      labFlow(this, this.contentEl);
      return result;
    };
    proto.__visionFlowRender = true;
  }
  if (typeof labMigrate === 'function') labMigrate(plugin); // 38r: the Day/Week choice moves from the browser's storage to the settings
  // The Dashboard has one wrapper, here: the trade folder (38r), then Wrapped's weekend row (38w), go in after the usual screen.
  if (typeof DashboardView === 'function' && !DashboardView.prototype.__visionHome) {
    DashboardView.prototype.__visionHome = true;
    const base = DashboardView.prototype.renderLiquidHome;
    DashboardView.prototype.renderLiquidHome = function (root, allItems, groups) {
      base.call(this, root, allItems, groups);
      if (!isLiquid() || (typeof isPriority === 'function' && isPriority(this.plugin.settings))) return;
      try { if (typeof labDaysHome === 'function') labDaysHome(this, root, allItems, groups); } catch (e) { console.error('Vision trade folder:', e); }
      if (typeof wrappedHome === 'function') wrappedHome(this, root, allItems, groups); // 38w: the weekend row
    };
  }
  plugin.register(() => { for (const name of LAB_MARKS) bodyAttr(name, null); if (typeof wrappedDrop === 'function') wrappedDrop(); });
  if (typeof wrappedCommand === 'function') wrappedCommand(plugin); // 38w: the command "Vision Wrapped"
}
