import { Triangle, Vector3 as V } from "three";

// Maximum depth as a fraction of the brush radius, along the bisector.
const depths = { Scrape: 0.52, Flatten: 0.4, Trim: 0.66, Polish: 0.27 };
export const isScraper = (tool) => Object.hasOwn(depths, tool);

function original(d, old, i, world, center) {
  const before = old.get(i);
  return new V()
    .fromArray(before || d.p, before ? 0 : i * 3)
    .applyMatrix4(world)
    .sub(center);
}

// Walk just the connected patch at the pick. Read stroke-start positions
// so overlapping samples do not tilt the plane toward an earlier cut.
export function cuttingPlane(o, seed, center, guide, radius, tool, power, old) {
  if (seed === undefined || power <= 0) return null;
  const { d, each, matrixWorld: world } = o,
    side = world.determinant() < 0 ? -1 : 1;
  const queue = [3 * seed],
    visited = new Set(queue),
    points = new Map(),
    vertices = new Set();
  const bands = [],
    mean = new V(),
    normal = new V(),
    tri = new Triangle(),
    nearest = new V(),
    origin = new V();
  let area = 0;
  function point(i) {
    if (!points.has(i)) points.set(i, original(d, old, i, world, center));
    return points.get(i);
  }
  while (queue.length) {
    const k = queue.pop();
    tri.a = point(d.i[k]);
    tri.b = point(d.i[k + 1]);
    tri.c = point(d.i[k + 2]);
    const face = tri.getNormal(new V()).multiplyScalar(side);
    if (face.dot(guide) < -0.12 || !face.lengthSq()) continue;
    tri.closestPointToPoint(origin, nearest);
    const r2 = nearest.lengthSq() / (radius * radius);
    if (r2 >= 1) continue;
    for (let j = k; j < k + 3; j++) {
      let i = d.i[j];
      if (vertices.has(i)) continue;
      vertices.add(i);
      each(i, (f) => {
        if (!visited.has(f)) {
          visited.add(f);
          queue.push(f);
        }
      });
    }
    const mid = tri.getMidpoint(new V());
    const w = Math.min(tri.getArea(), radius * radius * 0.25) * (1 - r2) ** 2;
    area += w;
    mean.addScaledVector(mid, w);
    normal.addScaledVector(face, w);
    // Near-planar faces vote by area, independent of tessellation density.
    let band = bands.find((b) => b.direction.dot(face) > 0.985);
    if (!band && bands.length < 32) {
      band = { direction: face, sum: new V(), mid: new V(), area: 0 };
      bands.push(band);
    }
    if (band) {
      band.sum.addScaledVector(face, w);
      band.mid.addScaledVector(mid, w);
      band.area += w;
    }
  }
  if (!area || normal.lengthSq() === 0) return null;
  mean.divideScalar(area);
  normal.normalize();
  const strong = bands.filter((b) => b.area > area * 0.06);
  for (const b of strong) {
    b.sum.normalize();
    b.mid.divideScalar(b.area);
  }
  let best = 0,
    axis,
    originHeight;
  for (const [index, a] of strong.entries())
    for (let j = index + 1; j < strong.length; j++) {
      const b = strong[j],
        dot = a.sum.dot(b.sum);
      if (dot < -0.75 || dot > 0.84) continue;
      const across = a.mid.clone().sub(b.mid);
      // Convex shoulders lie behind each other's supporting planes.
      if (across.dot(a.sum) <= 0 || across.dot(b.sum) >= 0) continue;
      const length = Math.sqrt(2 + 2 * dot);
      const direction = a.sum.clone().add(b.sum).divideScalar(length);
      const support = (a.mid.dot(a.sum) + b.mid.dot(b.sum)) / length;
      const dist = Math.hypot(
        support,
        (a.mid.dot(a.sum) - b.mid.dot(b.sum)) / Math.sqrt(2 - 2 * dot),
      );
      if (dist > radius * 0.78 || direction.dot(guide) < 0.25) continue;
      const score = Math.sqrt(a.area * b.area) * (1 - dot) ** 1.5;
      if (score > best) {
        best = score;
        axis = direction;
        originHeight = support;
      }
    }
  if (!axis || best < area * 0.1) {
    // On a continuous surface use the local average plane. A planar face
    // remains untouched and depressions never get filled.
    if (normal.dot(guide) <= 0) return null;
    return {
      axis: normal,
      height: mean.dot(normal),
      vertices,
      gain: Math.min(1, power * depths[tool] * 2.5),
    };
  }
  // Anchor to the actual high point, including on an already bevelled ridge.
  let peak = -Infinity;
  for (const i of vertices) {
    const p = points.get(i);
    if (p.lengthSq() <= radius * radius) peak = Math.max(peak, p.dot(axis));
  }
  if (!Number.isFinite(peak)) return null;
  let depth = radius * depths[tool] * Math.min(1, power);
  // On coarse grids a cut just shy of the first row moves only the ridge,
  // leaving two little slopes. Let that row be the shoulder of a flat bevel.
  if (Math.abs(originHeight - peak) < radius * 1e-5) {
    let first = Infinity;
    for (const i of vertices) {
      const p = points.get(i),
        drop = peak - p.dot(axis);
      if (drop > radius * 1e-5 && p.lengthSq() < radius * radius * 0.36)
        first = Math.min(first, drop);
    }
    if (first > depth && first <= depth * 1.35) depth = first;
  }
  return {
    axis,
    height: Math.min(peak, originHeight) - depth,
    vertices,
    gain: 1,
  };
}

export function cutDistance(plane, p, n, weight, opacity, radius) {
  if (n.dot(plane.axis) <= 0) return 0;
  const excess = p.dot(plane.axis) - plane.height;
  if (excess <= radius * 1e-6) return 0;
  // Saturate falloff at the center so the cut is flat across both sides.
  return excess * plane.gain * Math.min(1, weight * 2) * opacity;
}
