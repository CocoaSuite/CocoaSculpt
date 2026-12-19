import { Triangle, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { geometry, data } from "./geometry.js";

// Four indices are authoritative. Triangles are derived for WebGL and BVH picking.
export function triangulate(q) {
  const i = new Uint32Array((q.length / 4) * 6);
  for (let k = 0, j = 0; k < q.length; k += 4, j += 6) {
    i[j] = i[j + 3] = q[k];
    i[j + 1] = q[k + 1];
    i[j + 2] = i[j + 4] = q[k + 2];
    i[j + 5] = q[k + 3];
  }
  return i;
}
export function validQuads(d) {
  if (!(d.q instanceof Uint32Array) || d.q.length * 3 !== d.i.length * 2)
    return false;
  for (let k = 0, j = 0; k < d.q.length; k += 4, j += 6) {
    let a = d.q[k],
      b = d.q[k + 1],
      c = d.q[k + 2],
      e = d.q[k + 3];
    if (
      a === b ||
      a === c ||
      a === e ||
      b === c ||
      b === e ||
      c === e ||
      a !== d.i[j] ||
      b !== d.i[j + 1] ||
      c !== d.i[j + 2] ||
      a !== d.i[j + 3] ||
      c !== d.i[j + 4] ||
      e !== d.i[j + 5]
    )
      return false;
  }
  return true;
}
export function edges(q) {
  let lines = new Uint32Array(q.length * 2);
  for (let k = 0; k < q.length; k++) {
    lines[2 * k] = q[k];
    lines[2 * k + 1] = q[k % 4 === 3 ? k - 3 : k + 1];
  }
  return lines;
}
// Verify oriented edge pairs. Boundary vertices are fixed during relaxation.
export function boundaries(indices, width, count, closed = false) {
  const map = new Map(),
    boundary = new Uint8Array(count);
  for (let i = 0; i < indices.length; i++) {
    let a = indices[i],
      b = indices[(i + 1) % width ? i + 1 : i + 1 - width];
    let key = Math.min(a, b) * count + Math.max(a, b),
      direction = a < b ? 1 : -1;
    if (a === b || (map.has(key) && map.get(key) !== -direction))
      throw Error(
        "Non-manifold or inconsistent edges. Try a different resolution or clean the input.",
      );
    map.set(key, map.has(key) ? 0 : direction);
  }
  for (let [key, val] of map)
    if (val) {
      if (closed)
        throw Error(
          "Open boundary detected. Choose Surface mode for open geometry.",
        );
      boundary[Math.floor(key / count)] = boundary[key % count] = 1;
    }
  return boundary;
}
// Split arbitrary triangles or existing quads around shared edge points.
// Smooth quad subdivision uses Catmull-Clark face, edge and vertex stencils.
export function splitFaces(d, smooth = false) {
  let src = d.q || d.i,
    w = d.q ? 4 : 3,
    n = d.m.length;
  let p = Array.from(d.p),
    c = Array.from(d.c),
    m = Array.from(d.m),
    q = [],
    edgeMap = new Map();
  const faceSums = new Float64Array(3 * n),
    neighbors = new Float64Array(3 * n),
    valence = new Uint32Array(n),
    rim = new Float64Array(3 * n),
    rimCount = new Uint32Array(n);
  function avg(ids) {
    let id = m.length;
    for (let arr of [p, c])
      for (let j = 0; j < 3; j++)
        arr.push(ids.reduce((v, x) => v + arr[3 * x + j], 0) / ids.length);
    m.push(ids.reduce((v, x) => v + m[x], 0) / ids.length);
    return id;
  }
  for (let k = 0; k < src.length; k += w) {
    let face = src.subarray(k, k + w),
      center = avg(face),
      mid = [];
    for (let j = 0; j < w; j++) {
      let a = face[j],
        b = face[(j + 1) % w],
        key = Math.min(a, b) * n + Math.max(a, b);
      let e = edgeMap.get(key);
      if (!e) {
        e = { id: avg([a, b]), center, a, b };
        edgeMap.set(key, e);
      } else {
        if (e.center < 0 || e.a === a)
          throw Error("Cannot split inconsistent faces");
        if (smooth)
          for (let r = 0; r < 3; r++)
            p[3 * e.id + r] =
              (p[3 * a + r] +
                p[3 * b + r] +
                p[3 * center + r] +
                p[3 * e.center + r]) /
              4;
        e.center = -1;
      }
      mid.push(e.id);
      valence[a]++;
      if (smooth)
        for (let r = 0; r < 3; r++) {
          faceSums[3 * a + r] += p[3 * center + r];
          neighbors[3 * a + r] += p[3 * b + r];
        }
    }
    for (let j = 0; j < w; j++)
      q.push(face[j], mid[j], center, mid[(j + w - 1) % w]);
  }
  if (smooth) {
    for (let { a, b, center } of edgeMap.values())
      if (center >= 0) {
        rimCount[a]++;
        rimCount[b]++;
        for (let r = 0; r < 3; r++) {
          rim[3 * a + r] += p[3 * b + r];
          rim[3 * b + r] += p[3 * a + r];
        }
      }
    for (let k = 0; k < n; k++)
      for (let r = 0; r < 3; r++) {
        let j = k * 3 + r,
          t = valence[k];
        if (rimCount[k] === 2) p[j] = 0.75 * p[j] + 0.125 * rim[j];
        else if (!rimCount[k] && t > 1)
          p[j] = ((faceSums[j] + neighbors[j]) / t + (t - 2) * p[j]) / t;
      }
  }
  q = new Uint32Array(q);
  return {
    ...data(
      new Float32Array(p),
      triangulate(q),
      new Float32Array(c),
      new Float32Array(m),
    ),
    q,
    level: d.level + 1,
  };
}
export function projectQuads(source, result, passes, progress) {
  const { q, p, c, m } = result;
  if (!validQuads(result)) throw Error("Incomplete quad mesh");
  const boundary = boundaries(q, 4, m.length);
  // Build a private indexed BVH so the returned face is always in the reordered index.
  const projected = geometry({ ...source, i: source.i.slice() }),
    tree = new MeshBVH(projected),
    idx = projected.index.array;
  const point = new Vector3(),
    triangle = new Triangle(),
    weights = new Vector3(),
    hit = {};
  let sum = new Float64Array(p.length),
    degree = new Uint32Array(m.length);
  for (let i of q) degree[i]++;
  for (let pass = 0; pass <= passes; pass++) {
    sum.fill(0);
    if (pass < passes)
      for (let k = 0; k < q.length; k++) {
        let a = q[k],
          b = q[k % 4 === 3 ? k - 3 : k + 1];
        for (let j = 0; j < 3; j++) {
          sum[3 * a + j] += p[3 * b + j];
          sum[3 * b + j] += p[3 * a + j];
        }
      }
    for (let i = 0; i < m.length; i++) {
      if (!(i % 2048))
        progress(Math.floor(55 + (44 * (pass + i / m.length)) / (passes + 1)));
      point.fromArray(p, 3 * i);
      if (pass < passes && !boundary[i] && degree[i])
        for (let j = 0; j < 3; j++)
          point.setComponent(
            j,
            0.52 * p[3 * i + j] + (0.48 * sum[3 * i + j]) / (2 * degree[i]),
          );
      if (!tree.closestPointToPoint(point, hit))
        throw Error("Unable to project surface");
      if (!boundary[i])
        point.lerp(hit.point, pass === passes ? 1 : 0.8).toArray(p, i * 3);
      if (pass !== passes) continue;
      let t = hit.faceIndex * 3,
        a = idx[t],
        b = idx[t + 1],
        z = idx[t + 2];
      triangle.a.fromArray(source.p, a * 3);
      triangle.b.fromArray(source.p, b * 3);
      triangle.c.fromArray(source.p, z * 3);
      if (!triangle.getBarycoord(hit.point, weights)) weights.set(1, 0, 0);
      let blend = (arr, step, j) =>
        weights.x * arr[a * step + j] +
        weights.y * arr[b * step + j] +
        weights.z * arr[z * step + j];
      m[i] = Math.max(0, Math.min(1, blend(source.m, 1, 0)));
      for (let j = 0; j < 3; j++) c[3 * i + j] = blend(source.c, 3, j);
    }
  }
  for (let k = 0; k < result.i.length; k += 3) {
    triangle.a.fromArray(p, result.i[k] * 3);
    triangle.b.fromArray(p, result.i[k + 1] * 3);
    triangle.c.fromArray(p, result.i[k + 2] * 3);
    if (!(triangle.getArea() > 0))
      throw Error("Collapsed face. Adjust target count or use Surface mode.");
  }
  result.level = 0;
  progress(100);
  return result;
}
