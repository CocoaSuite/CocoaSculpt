import test from "node:test";
import assert from "node:assert/strict";
import { Matrix3 } from "three";
import { V, mesh, object, primitive } from "../src/geometry.js";
import { dab, defaults } from "../src/sculpt.js";
import { merge } from "../src/topology.js";
import { delta } from "../src/document.js";
const settings = {
  ...defaults,
  axis: "Y",
  repeat: 1,
  color: "#ffffff",
  local: true,
};
function cube(n = 64) {
  const o = mesh(object("Block", primitive("Cube", n, 1, 2)));
  o.updateMatrixWorld();
  return o;
}
function cut(
  o,
  tool,
  point,
  axis,
  old = new Map(),
  override = {},
  radius = 0.45,
) {
  dab(
    o,
    { point, axis },
    radius,
    { ...settings, ...override },
    tool,
    1,
    false,
    new V(),
    old,
  );
  return old;
}
for (const tool of ["Scrape", "Trim", "Flatten", "Polish"]) {
  test(
    tool +
      " cuts an off-center right angle at 45 degrees without raising vertices",
    () => {
      const o = cube(),
        d = o.d,
        before = d.p.slice(),
        indices = d.i.slice();
      const old = cut(o, tool, new V(1, 0, 0.965), new V(1, 0, 0));
      assert(old.size > 0);
      const strip = [];
      for (let i = 0; i < before.length; i += 3) {
        const [x, y, z] = d.p.subarray(i, i + 3);
        assert(x <= before[i] + 1e-6 && z <= before[i + 2] + 1e-6);
        assert(y === before[i + 1]);
        if (Math.abs(y) < 1e-6 && Math.min(before[i], before[i + 2]) > 0.94)
          strip.push([x, z]);
      }
      assert(strip.length >= 3);
      const height = strip[0][0] + strip[0][1];
      assert(height < 1.99);
      for (let [x, z] of strip)
        assert(Math.abs(x + z - height) < 1e-5, JSON.stringify(strip));
      assert.deepEqual(d.i, indices);
      const after = d.p.slice();
      const record = delta(d, old, tool, () => d);
      record.swap();
      assert.deepEqual(d.p, before);
      record.swap();
      assert.deepEqual(d.p, after);
    },
  );
  test(tool + " leaves flat surfaces unchanged in either mode", () => {
    let o = cube(16),
      p = o.d.p.slice();
    for (let subtract of [false, true])
      assert.equal(
        cut(o, tool, new V(0, 0, 1), new V(0, 0, 1), new Map(), { subtract })
          .size,
        0,
      );
    assert.deepEqual(o.d.p, p);
  });
}
test("stroke overlap preserves the bevel, mask and mirror", () => {
  let o = cube(36),
    d = o.d,
    before = d.p.slice(),
    old = new Map();
  for (let j = 0; j < d.m.length; j++) if (d.p[3 * j + 1] < -0.1) d.m[j] = 1;
  for (let k = 0; k < 8; k++)
    cut(o, "Scrape", new V(0.97, 0, 1), new V(0, 0, 1), old, {
      X: true,
      subtract: true,
    });
  for (let i = 0; i < d.p.length; i += 3) {
    if (d.m[i / 3])
      assert.deepEqual(d.p.subarray(i, i + 3), before.subarray(i, i + 3));
    if (
      before[i + 1] === 0 &&
      Math.abs(before[i]) === 1 &&
      before[i + 2] === 1
    ) {
      const dest = 1 - (0.45 * 0.52 * 0.48) / Math.SQRT2;
      assert(Math.abs(Math.abs(d.p[i]) - dest) < 1e-5);
      assert(Math.abs(d.p[i + 2] - dest) < 1e-5);
    }
  }
  assert(old.size > 0);
});
test("world-space bisector survives rotation and unequal scale", () => {
  let o = cube(40);
  o.scale.set(1.7, 1, 0.65);
  o.rotation.set(0.2, 0.8, 0.42);
  o.updateMatrixWorld();
  const old = cut(
    o,
    "Scrape",
    new V(1, 0, 0.92).applyMatrix4(o.matrixWorld),
    new V(1, 0, 0).applyNormalMatrix(
      new Matrix3().getNormalMatrix(o.matrixWorld),
    ),
  );
  assert(old.size > 0);
  for (let [i, p] of old)
    assert(
      Math.abs((p[0] - o.d.p[3 * i]) * 1.7 - (p[2] - o.d.p[3 * i + 2]) * 0.65) <
        1e-5,
    );
});
test("does not cut through nearby disconnected parts", () => {
  const a = primitive("Cube", 24, 1, 2),
    b = primitive("Cube", 24, 1, 2);
  for (let i = 0; i < b.p.length; i += 3) b.p[i] += 0.04;
  let o = mesh(object("Two", merge([a, b])));
  o.updateMatrixWorld();
  const old = cut(o, "Trim", new V(1, 0, 0.95), new V(1, 0, 0));
  assert(old.size > 0);
  assert.deepEqual(o.d.p.slice(a.p.length), b.p);
});
test("sparse cube gets a planar chamfer without inserting a supporting row", () => {
  const o = cube(24),
    d = o.d,
    before = d.p.slice();
  cut(o, "Scrape", new V(1, 0, 1), new V(1, 0, 0), new Map(), {}, 0.22);
  let heights = [];
  for (let i = 0; i < before.length; i += 3)
    if (before[i + 1] === 0 && Math.min(before[i], before[i + 2]) > 0.91)
      heights.push(d.p[i] + d.p[i + 2]);
  assert.equal(heights.length, 3);
  assert(Math.max(...heights) - Math.min(...heights) < 1e-6);
});
test("scraping a continuous surface only reduces high points and tracks displacement layers", () => {
  const o = mesh(object("Sphere", primitive("Sphere", 28, 1))),
    d = o.d;
  o.updateMatrixWorld();
  d.layers = [{ factor: 0.5, delta: new Float32Array(d.p.length) }];
  d.active = 0;
  const p = d.p.slice();
  let old = cut(o, "Scrape", new V(0, 0, 1), new V(0, 0, 1));
  assert(old.size > 0);
  for (let [i] of old) {
    const a = new V().fromArray(d.p, i * 3),
      b = new V().fromArray(p, i * 3);
    assert(a.length() <= b.length() + 1e-6);
    assert(
      a
        .sub(b)
        .distanceTo(
          new V().fromArray(d.layers[0].delta, i * 3).multiplyScalar(0.5),
        ) < 1e-6,
    );
  }
});
