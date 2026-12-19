import { isScraper, cuttingPlane, cutDistance } from "./scrape.js";
import * as T from "three";
import { V, adjacency, average, tint } from "./geometry.js";
const identity = new T.Matrix4();
export const brushes = [
  "Draw",
  "Clay",
  "Clay Strips",
  "Smooth",
  "Move",
  "Grab",
  "Inflate",
  "Crease",
  "Pinch",
  "Flatten",
  "Scrape",
  "Polish",
  "Trim",
  "Snake Hook",
  "Twist",
  "Mask",
];
export const paint = ["Paint", "Eraser", "Blend", "Eyedropper", "Mask"];
export const defaults = {
  size: 58,
  strength: 0.48,
  hardness: 0.1,
  spacing: 0.2,
  falloff: "Smooth",
  pressure: 1,
  sizePressure: 0,
  stability: 0,
  planes: false,
  subtract: false,
  protect: true,
  stroke: "Freehand",
  through: false,
};
export function weight(x, s) {
  let w = Math.min(1, Math.max(0, (1 - x) / (1 - s.hardness)));
  return {
    Linear: w,
    Sharp: w * w * w,
    Constant: 1,
    Rounded: Math.sqrt(w * (2 - w)),
    Smooth: w * w * (3 - 2 * w),
  }[s.falloff];
}
export function mirrors(o, s) {
  let base = s.local ? o.matrixWorld : new T.Matrix4(),
    out = [];
  for (let i = 0; i < 8; i++) {
    if ((i & 1 && !s.X) || (i & 2 && !s.Y) || (i & 4 && !s.Z)) continue;
    for (let j = 0; j < s.repeat; j++) {
      let rot = new T.Matrix4().makeRotationAxis(
        new V().setComponent("XYZ".indexOf(s.axis), 1),
        (Math.PI * 2 * j) / s.repeat,
      );
      out.push(
        base
          .clone()
          .multiply(rot)
          .multiply(
            new T.Matrix4().makeScale(
              i & 1 ? -1 : 1,
              i & 2 ? -1 : 1,
              i & 4 ? -1 : 1,
            ),
          )
          .multiply(base.clone().invert()),
      );
    }
  }
  return out;
}
function localNormals(o, ids, nodes) {
  let { geometry: g, d, each } = o,
    a = g.attributes.normal,
    all = new Set(ids),
    v = new V(),
    w = new V(),
    u = new V(),
    sum = new V();
  ids.forEach((i) =>
    each(i, (k) => {
      for (let j = k; j < k + 3; j++) all.add(d.i[j]);
    }),
  );
  for (let i of all) {
    sum.setScalar(0);
    each(i, (k) => {
      v.fromArray(d.p, 3 * d.i[k]);
      w.fromArray(d.p, 3 * d.i[k + 1]).sub(v);
      u.fromArray(d.p, 3 * d.i[k + 2]).sub(v);
      sum.add(w.cross(u));
    });
    sum.normalize();
    a.setXYZ(i, sum.x, sum.y, sum.z);
  }
  g.boundsTree.refit(nodes.size ? nodes : undefined);
  g.boundsTree.getBoundingBox(g.boundingBox);
  g.boundingBox.getBoundingSphere(g.boundingSphere);
  update(a, all);
  update(g.attributes.position, ids);
}
function update(a, ids) {
  let min = Infinity,
    max = -1;
  ids.forEach((i) => {
    min = Math.min(i, min);
    max = Math.max(i, max);
  });
  if (max >= 0) {
    a.addUpdateRange(3 * min, 3 * (max - min + 1));
    a.needsUpdate = true;
  }
}
export function dab(
  o,
  hit,
  radius,
  s,
  tool,
  pressure,
  invert,
  motion,
  old,
  alpha,
) {
  const d = o.d,
    g = o.geometry,
    world = o.matrixWorld,
    inv = world.clone().invert(),
    normal = new T.Matrix3().getNormalMatrix(world),
    layer = d.layers[d.active];
  o.each ??= adjacency(d);
  const power = s.strength * pressure ** s.pressure,
    sign = invert !== s.subtract ? -1 : 1;
  const scrape = isScraper(tool);
  const selected = new Map(),
    nodes = new Set(),
    p = new V(),
    n = new V(),
    target = new T.Color(s.color);
  for (let mat of mirrors(o, s)) {
    let center = hit.point.clone().applyMatrix4(mat),
      axis = hit.axis
        .clone()
        .applyNormalMatrix(new T.Matrix3().getNormalMatrix(mat)),
      move = motion.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(mat));
    let sphere = new T.Sphere(
        center.clone().applyMatrix4(inv),
        radius * inv.getMaxScaleOnAxis(),
      ),
      seen = new Set();
    let plane;
    if (scrape) {
      // A mirrored sample may land on a different connected component.
      let seed = mat.equals(identity) ? hit.faceIndex : undefined;
      if (seed === undefined) {
        let near = g.boundsTree.closestPointToPoint(
          sphere.center,
          {},
          0,
          sphere.radius,
        );
        if (!near) continue;
        seed = near.faceIndex;
      }
      plane = cuttingPlane(o, seed, center, axis, radius, tool, power, old);
      if (!plane) continue;
      axis = plane.axis;
    }
    let u = new V(0, 1, 0).cross(axis);
    if (u.lengthSq() < 0.001) u.set(1, 0, 0);
    u.normalize();
    let v = axis.clone().cross(u);
    g.boundsTree.shapecast({
      intersectsBounds(box, leaf, score, depth, id) {
        if (!sphere.intersectsBox(box)) return false;
        nodes.add(id);
        return true;
      },
      intersectsTriangle(_, tri) {
        for (let j = tri * 3; j < tri * 3 + 3; j++) {
          let i = d.i[j];
          if (seen.has(i) || (scrape && !plane.vertices.has(i))) continue;
          seen.add(i);
          p.fromArray(d.p, i * 3)
            .applyMatrix4(world)
            .sub(center);
          let x = p.length() / radius;
          if (x >= 1) continue;
          n.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(
            normal,
          );
          if (s.protect && n.dot(axis) < 0) continue;
          let opacity =
            tool === "Mask" || (s.through && paint.includes(tool))
              ? 1
              : 1 - d.m[i];
          if (alpha)
            opacity *=
              alpha[
                Math.floor(64 - (63 * p.dot(v)) / radius) * 128 +
                  Math.floor(64 + (63 * p.dot(u)) / radius)
              ] / 255;
          let w = scrape
            ? cutDistance(plane, p, n, weight(x, s), opacity, radius)
            : weight(x, s) * opacity;
          if (w <= 0 || w <= (selected.get(i)?.w || 0)) continue;
          selected.set(i, { w, axis, move, p: p.clone(), n: n.clone() });
        }
      },
    });
  }
  let edits = [],
    color = paint.includes(tool);
  for (let [i, { w, axis, move, p, n }] of selected) {
    let k = i * 3,
      t = w * power,
      a = t * sign,
      h = p.dot(axis),
      q = new V().fromArray(d.p, k),
      offset = new V();
    if (!old.has(i))
      old.set(i, [
        ...d.p.subarray(k, k + 3),
        ...d.c.subarray(k, k + 3),
        d.m[i],
        ...(layer ? layer.delta.subarray(k, k + 3) : []),
      ]);
    if (tool === "Mask") {
      d.m[i] = T.MathUtils.clamp(d.m[i] + a, 0, 1);
      continue;
    }
    if (color) {
      let c = new V().fromArray(d.c, k),
        goal =
          tool === "Blend"
            ? average(d, o.each, i, d.c)
            : tool === "Eraser" || sign < 0
              ? new V(1, 1, 1)
              : new V(target.r, target.g, target.b);
      edits.push([k, c.lerp(goal, t)]);
      continue;
    }
    let smooth = () =>
      average(d, o.each, i)
        .sub(q)
        .applyMatrix3(new T.Matrix3().setFromMatrix4(world));
    switch (tool) {
      case "Draw":
        offset.copy(axis).multiplyScalar(radius * a * 0.12);
        break;
      case "Clay":
      case "Clay Strips":
        offset
          .copy(axis)
          .multiplyScalar(
            sign *
              Math.max(0, radius * (tool === "Clay" ? 0.18 : 0.09) - sign * h) *
              t *
              (tool === "Clay" ? 0.55 : Math.sqrt(w)),
          );
        break;
      case "Smooth":
        offset.copy(smooth()).multiplyScalar(t);
        break;
      case "Move":
      case "Grab":
      case "Snake Hook":
        offset
          .copy(move)
          .multiplyScalar(
            power *
              (tool === "Grab"
                ? Math.sqrt(w) * 2
                : tool === "Move"
                  ? w * 1.6
                  : w * 2.6),
          );
        break;
      case "Inflate":
        offset.copy(n).multiplyScalar(radius * a * 0.14);
        break;
      case "Crease":
      case "Pinch":
        offset
          .copy(p)
          .addScaledVector(axis, -h)
          .multiplyScalar(-0.22 * a);
        if (tool === "Crease")
          offset.addScaledVector(axis, -radius * 0.14 * a * w * w);
        break;
      case "Flatten":
      case "Trim":
      case "Scrape":
      case "Polish":
        offset.copy(axis).multiplyScalar(-w);
        break;
      case "Twist":
        offset
          .copy(p)
          .applyAxisAngle(axis, 0.28 * a)
          .sub(p);
        break;
    }
    edits.push([k, q.applyMatrix4(world).add(offset).applyMatrix4(inv)]);
  }
  let ids = new Set(selected.keys());
  for (let [k, q] of edits) {
    if (!color && layer)
      for (let j = 0; j < 3; j++)
        layer.delta[k + j] += (q.getComponent(j) - d.p[k + j]) / layer.factor;
    q.toArray(color ? d.c : d.p, k);
  }
  if (color) {
    tint(o, ids);
    update(g.attributes.color, ids);
  } else if (ids.size) localNormals(o, ids, nodes);
}
