// Wait for the third tap before committing an undo. Finger brush dabs
// share this window so a history gesture never adds its own strokes.
const interval = 300,
  slop = 10,
  radius = 36;
const distance = (a, b) =>
  Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

export function bindTaps(stage, app, begin, end) {
  let current, sequence, timer;
  const fingers = new Set();
  function clear() {
    clearTimeout(timer);
    sequence = null;
  }
  function reset() {
    current = null;
    clear();
  }
  function commit() {
    const taps = sequence;
    clear();
    if (
      !taps ||
      app.busy ||
      app.history !== taps.history ||
      document.querySelector("dialog[open]")
    )
      return;
    if (taps.count > 1) app.undo(taps.count === 3);
    else if (taps.dab && app.tool === taps.tool && app.d === taps.object) {
      begin(taps.down, true);
      end(taps.up);
    }
  }
  function start(e) {
    if (e.pointerType === "touch") fingers.add(e.pointerId);
    if (fingers.size > 1 || !e.isPrimary) {
      reset();
      return;
    }
    if (
      e.target !== stage ||
      e.pointerType !== "touch" ||
      app.busy ||
      app.v.gizmo.dragging ||
      app.placing ||
      app.area ||
      app.curve
    ) {
      if (!current && sequence?.count === 1) commit();
      reset();
      return;
    }
    if (
      sequence &&
      (e.timeStamp - sequence.up.timeStamp > interval ||
        distance(sequence.down, e) > radius)
    )
      commit();
    clearTimeout(timer);
    const finger = app.pref.finger;
    const dab =
      finger &&
      ["Paint", "Sculpt"].includes(app.space) &&
      !!app.v.hit(e.clientX, e.clientY);
    current = {
      down: e,
      dab,
      history: app.history,
      tool: app.tool,
      object: app.d,
    };
    if (dab) {
      stage.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
    }
  }
  function move(e) {
    if (current?.down.pointerId !== e.pointerId) return;
    if (distance(current.down, e) <= slop && !app.v.gizmo.dragging) {
      e.stopImmediatePropagation();
      return;
    }
    const drag = current;
    reset();
    if (drag.dab) begin(drag.down, true);
  }
  function up(e) {
    fingers.delete(e.pointerId);
    if (current?.down.pointerId !== e.pointerId) return;
    const tap = current;
    current = null;
    if (
      app.v.gizmo.dragging ||
      app.busy ||
      distance(tap.down, e) > slop ||
      e.timeStamp - tap.down.timeStamp > interval
    ) {
      clear();
      if (tap.dab && !app.busy) {
        begin(tap.down, true);
        end(e);
      }
      return;
    }
    sequence = { ...tap, up: e, count: (sequence?.count || 0) + 1 };
    if (sequence.count === 3) commit();
    else timer = setTimeout(commit, interval);
  }
  document.addEventListener("pointerdown", start, true);
  stage.addEventListener("pointermove", move, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener(
    "pointercancel",
    (e) => {
      fingers.delete(e.pointerId);
      reset();
    },
    true,
  );
  stage.addEventListener("lostpointercapture", (e) => {
    if (current?.down.pointerId === e.pointerId) reset();
  });
  window.addEventListener("blur", () => {
    fingers.clear();
    reset();
  });
  document.addEventListener("visibilitychange", () => {
    fingers.clear();
    reset();
  });
  window.addEventListener("keydown", reset, true);
}
