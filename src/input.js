import { bindTaps } from "./taps.js";
import { changeTransform } from "./hierarchy.js";
import { areaMask, connectedFaces, applyGroup } from "./groups.js";
import { V } from "./geometry.js";
import { dab, mirrors, paint } from "./sculpt.js";
import { delta } from "./document.js";
import { stage, $ } from "./view.js";
import { Color } from "three";
export function bind(a) {
  const v = a.v,
    g = v.gizmo;
  let stroke,
    pen = false;
  g.addEventListener("dragging-changed", (e) => {
    v.controls.enabled = !e.value;
  });
  g.addEventListener("mouseUp", () => {
    let o = g.object;
    if (o)
      changeTransform(a, o.d, () => {
        o.d.pos = o.position.toArray();
        o.d.rot = o.rotation.toArray().slice(0, 3);
        o.d.scale = o.scale.toArray().map((x) => x || 0.001);
      });
  });
  function cursor(x, y) {
    let hit = v.hit(x, y),
      rings = $("#rings");
    rings.replaceChildren();
    if (!hit || !["Sculpt", "Paint"].includes(a.space)) return;
    for (let m of mirrors(hit.object, a.brush)) {
      let [u, w] = v.project(hit.point.clone().applyMatrix4(m)),
        el = document.createElement("i");
      let r = a.brush.size;
      el.style.cssText =
        "left:" +
        u +
        "px;top:" +
        w +
        "px;width:" +
        2 * r +
        "px;height:" +
        2 * r +
        "px";
      rings.append(el);
    }
  }
  function down(e, deferred = false) {
    if (pen && e.pointerType === "touch") {
      e.stopImmediatePropagation();
      return;
    }
    if (
      e.button !== 0 ||
      (g.object && g.axis) ||
      stroke ||
      (e.pointerType === "touch" && (!a.pref.finger || !e.isPrimary))
    )
      return;
    if (a.area && a.area !== "Connected") {
      e.stopImmediatePropagation();
      areaMask(a, stage, e);
      return;
    }
    let x = e.clientX,
      y = e.clientY,
      h = v.hit(x, y);
    if (a.curve && h) {
      a.curve.push(h.point.clone());
      a.notify(a.curve.length + " points · Enter to build or Esc to cancel");
      return;
    }
    if (a.area === "Connected" && h) {
      a.area = null;
      let d = h.object.d;
      if (!d.locked)
        a.edit("Connected mask", () =>
          applyGroup(d, { faces: connectedFaces(d, h.faceIndex * 3) }),
        );
      return;
    }
    if (a.placing && h) {
      a.place(h.point);
      return;
    }
    if (!h) return;
    let o = h.object,
      d = o.d;
    if (d.id !== a.sel.at(-1) || (e.shiftKey && a.space === "Build")) {
      a.select(d.id, e.shiftKey && a.space === "Build");
      return;
    }
    if (!["Sculpt", "Paint"].includes(a.space)) return;
    if (d.locked) return a.notify("Unlock the object first");
    let tool = e.shiftKey ? "Smooth" : a.tool,
      l = d.layers[d.active];
    if (tool === "Eyedropper") {
      a.brush.color =
        "#" + new Color().fromArray(d.c, h.face.a * 3).getHexString();
      a.ui();
      return;
    }
    if (l && !paint.includes(tool) && (l.locked || !l.visible || !l.factor))
      return a.notify(
        "Select a visible, unlocked layer with nonzero intensity",
      );
    if (!deferred) {
      stage.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
    }
    pen = e.pointerType === "pen";
    v.controls.enabled = false;
    stroke = {
      x,
      y,
      id: e.pointerId,
      h,
      o,
      tool,
      old: new Map(),
      drag: ["Grab", "Move", "Snake Hook"].includes(tool),
    };
    a.busy = true;
    if (!stroke.drag && !["Line", "Stamp"].includes(a.brush.stroke))
      sample(x, y, e);
  }
  function sample(x, y, e) {
    let { o, tool, old, drag } = stroke,
      s = a.brush;
    let h = drag ? stroke.h : v.hit(x, y, [o]);
    if (!h) return;
    let u = v.units(h.point),
      motion = new V(x - stroke.x, stroke.y - y, 0)
        .applyQuaternion(v.camera.quaternion)
        .multiplyScalar(u);
    let pressure = pen && e.pressure ? e.pressure : 1;
    dab(
      o,
      h,
      s.size * u * (1 - s.sizePressure * (1 - pressure)),
      s,
      tool,
      pressure,
      e.ctrlKey || e.metaKey,
      motion,
      old,
      a.alpha,
    );
    if (drag) h.point.addScaledVector(motion, s.strength * 1.6);
  }
  function move(e, end = false) {
    if (!stroke) {
      if (!e.buttons && e.pointerType !== "touch") cursor(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== stroke.id) return;
    let s = a.brush;
    if (s.stroke === "Stamp" && !stroke.drag) {
      if (end) sample(e.clientX, e.clientY, e);
      return;
    }
    if (s.stroke === "Line" && !end && !stroke.drag) return;
    let t = end ? 1 : 1 - s.stability,
      dx = (e.clientX - stroke.x) * t,
      dy = (e.clientY - stroke.y) * t;
    let dist = Math.hypot(dx, dy),
      step = Math.max(
        1.5,
        (s.stroke === "Dots" ? Math.max(1.25, s.spacing) : s.spacing) * s.size,
      );
    if (dist < (stroke.drag ? 0.01 : step)) return;
    let n =
      stroke.drag || s.stroke === "Dots"
        ? 1
        : Math.min(256, Math.floor(dist / step));
    for (let i = 1; i <= n; i++)
      sample(stroke.x + (dx * i) / n, stroke.y + (dy * i) / n, e);
    stroke.x += dx;
    stroke.y += dy;
    cursor(stroke.x, stroke.y);
  }
  function finish(e) {
    if (!stroke || (e && e.pointerId !== stroke.id)) return;
    if (e?.type === "pointerup") move(e, true);
    let { old, o, tool } = stroke;
    stroke = null;
    pen = false;
    a.busy = false;
    v.controls.enabled = true;
    if (old.size) {
      a.history.add(
        delta(o.d, old, tool, (id) => a.doc.objects.find((d) => d.id === id)),
      );
      a.changed();
    }
  }
  bindTaps(stage, a, down, finish);
  stage.addEventListener("pointerdown", down, true);
  stage.addEventListener("pointermove", (e) => move(e));
  for (let name of ["pointerup", "pointercancel", "lostpointercapture"])
    stage.addEventListener(name, finish);
  stage.onpointerleave = () => $("#rings").replaceChildren();
  window.addEventListener("blur", () => finish());
  stage.oncontextmenu = (e) => {
    e.preventDefault();
    a.menu("Object", e.clientX, e.clientY);
  };
  window.onkeydown = (e) => {
    if ($("dialog").open || e.target.matches("input,select,textarea") || stroke)
      return;
    let key =
      (e.metaKey || e.ctrlKey ? "Ctrl+" : "") +
      (e.shiftKey ? "Shift+" : "") +
      (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    let cmd = Object.keys(a.keys).find((k) => a.keys[k] === key);
    if (cmd) {
      e.preventDefault();
      a.commands[cmd]();
    }
    if (key === "Enter" && a.curve) a.finishTube();
    if (key === "Escape") {
      a.curve = null;
      a.area = null;
      a.placing = null;
      $("#pop").hidden = true;
      document.body.classList.remove("full");
    }
  };
}
