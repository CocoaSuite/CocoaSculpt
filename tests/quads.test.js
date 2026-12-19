import test from "node:test";
import assert from "node:assert/strict";
import { primitive, object } from "../src/geometry.js";
import { quadRemesh, subdivide } from "../src/topology.js";
import { validQuads, boundaries } from "../src/quads.js";
import { pack, unpack } from "../src/document.js";
import { setLevel, pushLevel } from "../src/levels.js";
import { readModel, exportModel } from "../src/io.js";
for (let type of ["Sphere", "Cube", "Torus", "Cylinder", "Rounded cube"]) {
  test("solid " + type + " yields closed oriented quads", async () => {
    let d = primitive(type, 24);
    for (let i = 0; i < d.m.length; i++) {
      d.m[i] = 0.5 + 0.4 * d.p[3 * i];
      d.c[3 * i] = d.m[i];
    }
    let result = await quadRemesh(d, "Solid", 5000, 2);
    assert(validQuads(result));
    assert(result.q.length / 4 > 4200 && result.q.length / 4 < 5800);
    boundaries(result.q, 4, result.m.length, true);
    assert(
      result.m.every(
        (m, i) =>
          Math.abs(m - 0.5 - 0.4 * result.p[3 * i]) < 0.001 &&
          Math.abs(m - result.c[3 * i]) < 1e-5,
      ),
    );
  });
}
test("surface mode preserves open boundary and rejects solid mode for a plane", async () => {
  let plane = primitive("Plane", 30);
  await assert.rejects(quadRemesh(plane, "Solid", 1500, 1), /Open boundary/);
  let result = await quadRemesh(plane, "Surface", 1500, 2);
  assert(validQuads(result));
  assert(boundaries(result.q, 4, result.m.length).some(Boolean));
  assert(result.p.every((x, i) => i % 3 !== 2 || x === 0));
});
test("quad levels, Catmull-Clark, binary round trip, corrupted faces", async () => {
  let d = object(
    "Solid",
    await quadRemesh(primitive("Sphere", 24), "Solid", 900, 2),
  );
  let count = d.q.length;
  pushLevel(d, subdivide(d, true));
  assert.equal(d.q.length, count * 4);
  let scene = {
    name: "Quad",
    objects: [d],
    refs: [],
    settings: { lights: [1, 1, 1], colors: [] },
  };
  let restored = unpack(pack(scene)).objects[0];
  assert.deepEqual(restored.q, d.q);
  setLevel(restored, 0);
  assert(validQuads(restored));
  assert.equal(restored.q.length, count);
  d.q[0] = d.q[1];
  assert.throws(() => unpack(pack(scene)), /quad faces/);
});
test("multi-object OBJ retains quads, transforms never mutate source", async () => {
  let d = object(
    "Cage",
    await quadRemesh(primitive("Sphere", 16), "Solid", 1200, 1),
    [1, 2, 3],
  );
  let p = d.p.slice(),
    t = object("Triangle", primitive("Cube", 5));
  let text = await exportModel([t, d], {
    format: "OBJ",
    scale: 2,
    zUp: true,
    colors: false,
  });
  assert.deepEqual(p, d.p);
  let quads = text
    .split("\n")
    .filter((l) => l.startsWith("f ") && l.split(" ").length === 5);
  assert.equal(quads.length, d.q.length / 4);
  let [a, b] = await readModel(new File([text], "mixed.obj"));
  assert(!a.q);
  assert(validQuads(b));
  assert.equal(b.q.length, d.q.length);
});
import { adjacency, average, data } from "../src/geometry.js";
import { triangulate } from "../src/quads.js";
test("quad smoothing excludes render diagonal", () => {
  const q = new Uint32Array([0, 1, 2, 3]);
  const d = {
    ...data(
      new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
      triangulate(q),
    ),
    q,
  };
  assert.deepEqual(average(d, adjacency(d), 0).toArray(), [0.5, 0.5, 0]);
});
