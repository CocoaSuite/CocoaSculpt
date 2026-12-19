import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
export const V = T.Vector3;
export const shapes = [
  "Sphere",
  "UV sphere",
  "Icosphere",
  "Cube",
  "Rounded cube",
  "Cylinder",
  "Capsule",
  "Cone",
  "Torus",
  "Plane",
  "Tube",
  "Disc",
];
export function primitive(
  type = "Sphere",
  n = 36,
  r = 0.65,
  h = 1.3,
  b = 0.15,
  points,
) {
  n = Math.max(4, Math.min(type === "UV sphere" ? 640 : 160, n | 0));
  return clean(
    [
      () => new T.IcosahedronGeometry(r, n - 1),
      () => new T.SphereGeometry(r, 2 * n, n),
      () => new T.IcosahedronGeometry(r, n - 1),
      () => new T.BoxGeometry(2 * r, h, 2 * r, n, n, n),
      () => new RoundedBoxGeometry(2 * r, h, 2 * r, n >> 1, b),
      () => new T.CylinderGeometry(r, r, h, n * 2, n, false),
      () => new T.CapsuleGeometry(r, h, n >> 1, n * 2),
      () => new T.ConeGeometry(r, h, n * 2, n),
      () => new T.TorusGeometry(r, b, n, n * 2),
      () => new T.PlaneGeometry(2 * r, h, n, n),
      () =>
        new T.TubeGeometry(
          new T.CatmullRomCurve3(
            points || [
              new V(-r, -h / 2, 0),
              new V(r, 0, 0),
              new V(0, h / 2, 0),
            ],
          ),
          n * 2,
          b,
          Math.min(n, 32),
        ),
      () => new T.RingGeometry(0, r, 2 * n, n),
    ][shapes.indexOf(type)](),
  );
}
export function clean(g) {
  let a = g.attributes.position,
    c = g.attributes.color;
  if (!a?.count || a.count > 8000000)
    throw Error("Missing or oversized geometry");
  let p = new Float32Array(a.count * 3),
    rgb = c && new Float32Array(p.length);
  for (let i = 0; i < a.count; i++) {
    new V().fromBufferAttribute(a, i).toArray(p, i * 3);
    if (c) new V().fromBufferAttribute(c, i).toArray(rgb, i * 3);
  }
  let t = new T.BufferGeometry();
  t.setAttribute("position", new T.BufferAttribute(p, 3));
  if (rgb) t.setAttribute("color", new T.BufferAttribute(rgb, 3));
  if (g.index) t.setIndex(g.index);
  t = mergeVertices(t, 1e-5);
  let index = [],
    q = t.index.array;
  for (let i = 0; i < q.length; i += 3) {
    let x = q[i],
      y = q[i + 1],
      z = q[i + 2];
    if (x !== y && x !== z && y !== z) index.push(x, y, z);
  }
  return data(
    t.attributes.position.array,
    new Uint32Array(index),
    t.attributes.color?.array,
  );
}
export function data(p, i, c, m) {
  if (
    !i.length ||
    i.length % 3 ||
    p.length % 3 ||
    !p.every(Number.isFinite) ||
    i.some((x) => x >= p.length / 3)
  )
    throw Error("Invalid triangle data");
  return {
    p,
    i,
    c: c || new Float32Array(p.length).fill(1),
    m: m || new Float32Array(p.length / 3),
    layers: [],
    active: -1,
    level: 0,
  };
}
export function geometry(d) {
  let g = new T.BufferGeometry();
  g.setIndex(new T.BufferAttribute(d.i, 1));
  g.setAttribute(
    "position",
    new T.BufferAttribute(d.p, 3).setUsage(T.DynamicDrawUsage),
  );
  g.setAttribute(
    "color",
    new T.BufferAttribute(d.c.slice(), 3).setUsage(T.DynamicDrawUsage),
  );
  return g;
}
export function mesh(d) {
  let g = geometry(d);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundsTree = new MeshBVH(g, { indirect: true });
  let o = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  o.raycast = acceleratedRaycast;
  o.d = d;
  o.name = d.name;
  o.visible = d.visible;
  o.position.fromArray(d.pos);
  o.rotation.fromArray(d.rot);
  o.scale.fromArray(d.scale);
  tint(o);
  return o;
}
export function tint(o, ids) {
  let a = o.geometry.attributes.color,
    { m, c } = o.d;
  function set(i) {
    let f = 1 - 0.84 * m[i];
    a.setXYZ(i, c[i * 3] * f, c[i * 3 + 1] * f, c[i * 3 + 2] * f);
  }
  if (ids) ids.forEach(set);
  else for (let i = 0; i < m.length; i++) set(i);
  a.needsUpdate = true;
}
export function adjacency(d) {
  let offsets = new Uint32Array(d.m.length + 1),
    faces = new Uint32Array(d.i.length);
  for (let x of d.i) offsets[x + 1]++;
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
  let cursor = offsets.slice();
  d.i.forEach((x, i) => (faces[cursor[x]++] = i - (i % 3)));
  return (i, fn) => {
    for (let j = offsets[i]; j < offsets[i + 1]; j++) fn(faces[j]);
  };
}
export function average(d, each, i, arr = d.p, size = 3) {
  let v = new V(),
    n = 0;
  each(i, (k) => {
    for (let j = k; j < k + 3; j++) {
      let a = d.i[j];
      if (a === i) continue;
      // Two render triangles share an internal diagonal that is not a quad edge.
      if (d.q) {
        const start = k - (k % 6);
        if (
          (i === d.i[start] && a === d.i[start + 2]) ||
          (i === d.i[start + 2] && a === d.i[start])
        )
          continue;
      }
      n++;
      v.x += arr[a * size];
      if (size === 3) {
        v.y += arr[a * 3 + 1];
        v.z += arr[a * 3 + 2];
      }
    }
  });
  return v.divideScalar(n || 1);
}
export function shiftLayer(d, l, amount) {
  for (let i = 0; i < d.p.length; i++) d.p[i] += l.delta[i] * amount;
}
export function object(
  name,
  geo,
  pos = [0, 0, 0],
  scale = [1, 1, 1],
  color = "#c4b5a7",
) {
  return {
    ...geo,
    id: crypto.randomUUID(),
    name,
    pos,
    scale,
    rot: [0, 0, 0],
    visible: true,
    locked: false,
    color,
    roughness: 0.66,
    metalness: 0,
    opacity: 1,
    emissive: "#000000",
  };
}
