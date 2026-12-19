import { splitFaces, projectQuads, boundaries } from "./quads.js";
import { data, adjacency, average } from "./geometry.js";
import { MeshoptSimplifier as simplify } from "meshoptimizer";
function relax(d, amount) {
  let each = adjacency(d),
    p = d.p.slice();
  d.m.forEach((_, i) =>
    average(d, each, i)
      .lerp({ x: d.p[3 * i], y: d.p[3 * i + 1], z: d.p[3 * i + 2] }, 1 - amount)
      .toArray(p, 3 * i),
  );
  d.p = p;
}
export function subdivide(d, smooth) {
  if (d.q) return splitFaces(d, smooth);
  let p = Array.from(d.p),
    m = Array.from(d.m),
    c = Array.from(d.c),
    idx = [],
    map = new Map();
  function edge(a, b) {
    let key = Math.min(a, b) * d.m.length + Math.max(a, b);
    if (map.has(key)) return map.get(key);
    map.set(key, m.length);
    for (let j = 0; j < 3; j++) {
      p.push((d.p[3 * a + j] + d.p[3 * b + j]) / 2);
      c.push((d.c[3 * a + j] + d.c[3 * b + j]) / 2);
    }
    m.push((d.m[a] + d.m[b]) / 2);
    return m.length - 1;
  }
  for (let j = 0; j < d.i.length; j += 3) {
    let a = d.i[j],
      b = d.i[j + 1],
      z = d.i[j + 2],
      x = edge(a, b),
      y = edge(b, z),
      w = edge(z, a);
    idx.push(a, x, w, x, b, y, y, z, w, x, y, w);
  }
  let result = data(
    new Float32Array(p),
    new Uint32Array(idx),
    new Float32Array(c),
    new Float32Array(m),
  );
  if (smooth) relax(result, 0.48);
  result.level = d.level + 1;
  return result;
}
export async function reduce(d, fraction) {
  await simplify.ready;
  let [i] = simplify.simplify(
    d.i,
    d.p,
    3,
    Math.max(3, Math.floor((d.i.length * fraction) / 3) * 3),
    1,
  );
  return compact(d, i);
}
function compact(d, i) {
  let map = new Map(),
    p = [],
    c = [],
    m = [];
  let index = i.map((x) => {
    if (!map.has(x)) {
      map.set(x, m.length);
      m.push(d.m[x]);
      for (let j = x * 3; j < x * 3 + 3; j++) {
        p.push(d.p[j]);
        c.push(d.c[j]);
      }
    }
    return map.get(x);
  });
  return data(
    new Float32Array(p),
    new Uint32Array(index),
    new Float32Array(c),
    new Float32Array(m),
  );
}
export function separate(d) {
  let each = adjacency(d),
    seen = new Uint8Array(d.i.length / 3),
    parts = [];
  for (let i = 0; i < seen.length; i++) {
    if (seen[i]) continue;
    let stack = [3 * i],
      idx = [];
    seen[i] = 1;
    while (stack.length) {
      let k = stack.pop();
      for (let j = k; j < k + 3; j++) {
        idx.push(d.i[j]);
        each(d.i[j], (f) => {
          if (!seen[f / 3]) {
            seen[f / 3] = 1;
            stack.push(f);
          }
        });
      }
    }
    parts.push(compact(d, idx));
    if (parts.length > 256) throw Error("More than 256 components");
  }
  return parts;
}
export function merge(ds) {
  let p = [],
    c = [],
    m = [],
    i = [];
  for (let d of ds) {
    for (let x of d.i) i.push(x + m.length);
    for (let x of d.p) p.push(x);
    for (let x of d.c) c.push(x);
    for (let x of d.m) m.push(x);
  }
  return data(
    new Float32Array(p),
    new Uint32Array(i),
    new Float32Array(c),
    new Float32Array(m),
  );
}
// Rasterize triangle crossings into Z columns, then contour the combined occupancy grid.
export function voxel(ds, mode, n, passes, progress = () => {}) {
  let lo = [Infinity, Infinity, Infinity],
    hi = lo.map((x) => -x);
  for (let d of ds)
    d.p.forEach((x, i) => {
      let j = i % 3;
      lo[j] = Math.min(x, lo[j]);
      hi[j] = Math.max(x, hi[j]);
    });
  let step = Math.max(...hi.map((x, i) => x - lo[i])) / n;
  if (!(step > 0) || n > 192) throw Error("Invalid voxel resolution");
  let [X, Y, Z] = hi.map((x, i) => Math.ceil((x - lo[i]) / step) + 5),
    L = X * Y,
    grid = new Uint8Array(L * Z);
  ds.forEach((d, di) => {
    let rays = Array.from({ length: L }, () => []);
    let p = Float64Array.from(
      d.p,
      (x, i) => (x - lo[i % 3]) / step + 2.187314159 + (i % 3) * 0.107418033,
    );
    for (let t = 0; t < d.i.length; t += 3) {
      let a = d.i[t] * 3,
        b = d.i[t + 1] * 3,
        c = d.i[t + 2] * 3;
      let u = p[b] - p[a],
        v = p[c] - p[a],
        w = p[b + 1] - p[a + 1],
        h = p[c + 1] - p[a + 1],
        det = u * h - v * w;
      if (Math.abs(det) < 1e-10) continue;
      for (
        let y = Math.ceil(Math.min(p[a + 1], p[b + 1], p[c + 1]));
        y <= Math.max(p[a + 1], p[b + 1], p[c + 1]);
        y++
      )
        for (
          let x = Math.ceil(Math.min(p[a], p[b], p[c]));
          x <= Math.max(p[a], p[b], p[c]);
          x++
        ) {
          let s = ((x - p[a]) * h - (y - p[a + 1]) * v) / det,
            r = ((y - p[a + 1]) * u - (x - p[a]) * w) / det;
          if (s >= 0 && r >= 0 && s + r <= 1)
            rays[x + y * X].push(
              p[a + 2] + s * (p[b + 2] - p[a + 2]) + r * (p[c + 2] - p[a + 2]),
            );
        }
    }
    rays.forEach((ray, k) => {
      ray.sort((a, b) => a - b);
      let j = 0;
      for (let z = 0; z < Z; z++) {
        while (j < ray.length && ray[j] < z) j++;
        let idx = k + L * z,
          value = j % 2;
        grid[idx] =
          di === 0
            ? value
            : mode === "Subtract"
              ? grid[idx] & !value
              : mode === "Intersect"
                ? grid[idx] & value
                : grid[idx] | value;
      }
    });
    progress(Math.round((55 * (di + 1)) / ds.length));
  });
  let verts = new Int32Array(grid.length).fill(-1),
    p = [],
    idx = [],
    strides = [1, X, L],
    quads = mode === "Quad Remesh" ? [] : null;
  for (let z = 0; z < Z - 1; z++) {
    if (z % 10 === 0) progress(55 + Math.round((40 * z) / Z));
    for (let y = 0; y < Y - 1; y++)
      for (let x = 0; x < X - 1; x++) {
        let k = x + y * X + z * L,
          a = grid[k];
        if (
          [1, X, X + 1, L, L + 1, L + X, L + X + 1].every(
            (b) => grid[k + b] === a,
          )
        )
          continue;
        let sum = [0, 0, 0],
          cnt = 0;
        for (let j = 0; j < 8; j++) {
          let b = [j & 1, (j >> 1) & 1, j >> 2],
            q = k + b[0] + X * b[1] + L * b[2];
          for (let l = 0; l < 3; l++)
            if (!b[l] && grid[q] !== grid[q + strides[l]]) {
              cnt++;
              for (let r = 0; r < 3; r++) sum[r] += b[r] + (r === l ? 0.5 : 0);
            }
        }
        verts[k] = p.length / 3;
        for (let l = 0; l < 3; l++)
          p.push(
            lo[l] +
              ([x, y, z][l] + sum[l] / cnt - 2.187314159 - l * 0.107418033) *
                step,
          );
        for (let l = 0; l < 3; l++)
          if (grid[k + strides[l]] !== a) {
            let u = strides[(l + 1) % 3],
              v = strides[(l + 2) % 3],
              A = verts[k],
              B = verts[k - u],
              C = verts[k - u - v],
              D = verts[k - v];
            if (quads) {
              if (a) quads.push(A, B, C, D);
              else quads.push(A, D, C, B);
            }
            if (a) idx.push(A, B, C, A, C, D);
            else idx.push(A, D, C, A, C, B);
          }
      }
  }
  if (!idx.length) throw Error("Empty result. Use overlapping, closed solids.");
  let result = data(new Float32Array(p), new Uint32Array(idx));
  if (quads) result.q = new Uint32Array(quads);
  for (let i = 0; i < passes; i++) relax(result, 0.66);
  return result;
}
// Clip each triangle to the positive local half-space and share seam vertices.
export function symmetrize(d, axis = 0) {
  let p = [],
    c = [],
    m = [],
    idx = [],
    cache = new Map();
  function vertex(a, b = a) {
    let x = d.p[a * 3 + axis],
      y = d.p[b * 3 + axis];
    if (a !== b && x === 0) return vertex(a);
    if (a !== b && y === 0) return vertex(b);
    let key = Math.min(a, b) * d.m.length + Math.max(a, b);
    if (cache.has(key)) return cache.get(key);
    let t = a === b ? 0 : x / (x - y),
      i = m.length;
    for (let j = 0; j < 3; j++) {
      p.push(
        a !== b && j === axis
          ? 0
          : d.p[3 * a + j] * (1 - t) + d.p[3 * b + j] * t,
      );
      c.push(d.c[3 * a + j] * (1 - t) + d.c[3 * b + j] * t);
    }
    m.push(d.m[a] * (1 - t) + d.m[b] * t);
    cache.set(key, i);
    return i;
  }
  for (let k = 0; k < d.i.length; k += 3) {
    let poly = [];
    for (let j = 0; j < 3; j++) {
      let a = d.i[k + j],
        b = d.i[k + ((j + 1) % 3)],
        inside = d.p[3 * a + axis] >= 0;
      if (inside) poly.push(vertex(a));
      if (inside !== d.p[3 * b + axis] >= 0) poly.push(vertex(a, b));
    }
    for (let j = 1; j < poly.length - 1; j++) {
      let tri = [poly[0], poly[j], poly[j + 1]];
      if (new Set(tri).size === 3) idx.push(...tri);
    }
  }
  let mirror = new Uint32Array(m.length);
  for (let i = 0; i < mirror.length; i++) {
    if (!p[i * 3 + axis]) {
      mirror[i] = i;
      continue;
    }
    mirror[i] = m.length;
    m.push(m[i]);
    for (let j = 0; j < 3; j++) {
      p.push(p[i * 3 + j] * (j === axis ? -1 : 1));
      c.push(c[i * 3 + j]);
    }
  }
  let count = idx.length;
  for (let k = 0; k < count; k += 3)
    idx.push(mirror[idx[k]], mirror[idx[k + 2]], mirror[idx[k + 1]]);
  return data(
    new Float32Array(p),
    new Uint32Array(idx),
    new Float32Array(c),
    new Float32Array(m),
  );
}

export async function quadRemesh(
  d,
  method,
  target,
  passes,
  progress = () => {},
) {
  target = Math.max(100, Math.min(80000, Math.round(target)));
  passes = Math.min(8, Math.max(0, Math.round(passes)));
  progress(1);
  let solid = method === "Solid";
  boundaries(d.i, 3, d.m.length, solid);
  let result;
  if (solid) {
    // The number of crossed grid edges is proportional to axis-projected surface area.
    let low = [Infinity, Infinity, Infinity],
      high = low.map((x) => -x),
      area = 0;
    d.p.forEach((v, k) => {
      let j = k % 3;
      low[j] = Math.min(low[j], v);
      high[j] = Math.max(high[j], v);
    });
    for (let k = 0; k < d.i.length; k += 3) {
      let a = 3 * d.i[k],
        b = 3 * d.i[k + 1],
        c = 3 * d.i[k + 2];
      for (let j = 0; j < 3; j++) {
        let l = (j + 1) % 3;
        area +=
          Math.abs(
            (d.p[b + j] - d.p[a + j]) * (d.p[c + l] - d.p[a + l]) -
              (d.p[b + l] - d.p[a + l]) * (d.p[c + j] - d.p[a + j]),
          ) * 0.5;
      }
    }
    let span = Math.max(...high.map((x, i) => x - low[i]));
    if (!area) throw Error("Input has no area");
    let n = Math.min(
      192,
      Math.max(5, Math.round(span * Math.sqrt(target / area))),
    );
    result = voxel([d], "Quad Remesh", n, 0, (x) =>
      progress(Math.floor(x * 0.55)),
    );
    boundaries(result.q, 4, result.m.length, true);
  } else {
    let base = d;
    if (d.i.length > target) base = await reduce(d, target / d.i.length);
    if (base.i.length > Math.max(250000, target * 4))
      throw Error(
        "Reduction could not meet the budget. Simplify or separate the mesh first.",
      );
    progress(30);
    result = splitFaces({ ...base, q: null });
    while (result.q.length / 4 < target * 0.4) result = splitFaces(result);
    progress(54);
  }
  return projectQuads(d, result, passes, progress);
}
