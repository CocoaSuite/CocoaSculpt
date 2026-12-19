import { Color, Vector3 } from "three";
import { adjacency } from "./geometry.js";
export function connectedFaces(
  d,
  first,
  each = adjacency(d),
  seen = new Set(),
) {
  let stack = [first],
    idx = [];
  seen.add(first);
  while (stack.length) {
    let k = stack.pop();
    idx.push(k);
    for (let j = k; j < k + 3; j++)
      each(d.i[j], (f) => {
        if (!seen.has(f)) {
          seen.add(f);
          stack.push(f);
        }
      });
  }
  return new Uint32Array(idx);
}
export function autoGroups(d) {
  let seen = new Set(),
    each = adjacency(d),
    groups = [];
  for (let i = 0; i < d.i.length; i += 3)
    if (!seen.has(i)) {
      if (groups.length >= 128)
        throw Error("Over 128 islands. Weld before grouping.");
      groups.push({
        name: "Island " + (groups.length + 1),
        faces: connectedFaces(d, i, each, seen),
      });
    }
  return groups;
}
export function maskedGroup(d, name) {
  let indices = [];
  for (let i = 0; i < d.i.length; i += 3)
    if (d.m[d.i[i]] + d.m[d.i[i + 1]] + d.m[d.i[i + 2]] > 0.5) indices.push(i);
  if (!indices.length) throw Error("Paint a mask first");
  return { name, faces: new Uint32Array(indices) };
}
export function applyGroup(d, group, color) {
  let c = color && new Color(color);
  if (!c) d.m.fill(0);
  for (let offset of group.faces)
    for (let k = offset; k < offset + 3; k++) {
      let i = d.i[k];
      if (c) c.toArray(d.c, 3 * i);
      else d.m[i] = 1;
    }
}
export function areaMask(a, stage, e) {
  let d = a.d,
    o = a.v.active(),
    mode = a.area;
  if (!d || d.locked || !o.visible) return;
  let b = stage.getBoundingClientRect(),
    points = [],
    overlay = document.createElement("canvas");
  overlay.width = b.width;
  overlay.height = b.height;
  overlay.style.cssText = "position:absolute;inset:0;pointer-events:none";
  stage.parentNode.append(overlay);
  let ctx = overlay.getContext("2d");
  function draw(m) {
    let x = m.clientX - b.left,
      y = m.clientY - b.top;
    if (mode === "Rectangle" && points.length) {
      let [u, v] = points[0];
      points = [
        [u, v],
        [x, v],
        [x, y],
        [u, y],
      ];
    } else points.push([x, y]);
    ctx.clearRect(0, 0, b.width, b.height);
    ctx.beginPath();
    for (let pt of points) ctx.lineTo(...pt);
    ctx.closePath();
    ctx.strokeStyle = "#eac4a0";
    ctx.fillStyle = "#efbf8b35";
    ctx.stroke();
    ctx.fill();
  }
  function end(m) {
    stage.removeEventListener("pointermove", draw);
    stage.removeEventListener("pointerup", end);
    stage.removeEventListener("pointercancel", end);
    overlay.remove();
    a.area = null;
    a.busy = false;
    if (m.type === "pointercancel") return;
    draw(m);
    a.edit(mode + " mask", () => {
      let p = new Vector3(),
        cam = a.v.camera;
      for (let i = 0; i < d.m.length; i++) {
        p.fromArray(d.p, 3 * i)
          .applyMatrix4(o.matrixWorld)
          .project(cam);
        if (
          Math.abs(p.z) <= 1 &&
          ctx.isPointInPath(
            ((1 + p.x) * b.width) / 2,
            ((1 - p.y) * b.height) / 2,
          )
        )
          d.m[i] = m.ctrlKey ? 0 : 1;
      }
    });
  }
  stage.setPointerCapture(e.pointerId);
  a.busy = true;
  draw(e);
  stage.addEventListener("pointermove", draw);
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
}
