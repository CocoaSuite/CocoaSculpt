import test from "node:test";
import assert from "node:assert/strict";
import { object, primitive, mesh, V, shiftLayer } from "../src/geometry.js";
import { pack, unpack, History, delta } from "../src/document.js";
import { subdivide, separate, voxel, reduce, merge } from "../src/topology.js";
import { dab, defaults } from "../src/sculpt.js";
import { zipSync, strToU8 } from "fflate";
const sphere = () => object("Sphere", primitive("Sphere", 12, 1));
test("native binary round trip and version rejection", () => {
  let d = sphere();
  d.layers.push({ delta: d.p.slice(), factor: 1 });
  let doc = {
    name: "Project",
    settings: { lights: [1, 1, 1], colors: [] },
    objects: [d],
    refs: [],
  };
  assert.deepEqual(unpack(pack(doc)), doc);
  assert.throws(
    () => unpack(zipSync({ "manifest.json": strToU8('{"version":55}') })),
    /Unsupported/,
  );
});
test("simple and smooth subdivision, decimation and components", async () => {
  let d = sphere(),
    s = subdivide(d, true);
  assert.equal(s.i.length, d.i.length * 4);
  assert.notDeepEqual(s.p, subdivide(d, false).p);
  assert.ok((await reduce(s, 0.45)).i.length < s.i.length * 0.6);
  assert.equal(separate(merge([d, d])).length, 2);
});
test("voxel union subtraction and intersection", () => {
  let d = sphere(),
    b = sphere();
  b.p.forEach((_, i) => {
    if (i % 3 === 0) b.p[i] += 0.75;
  });
  for (let mode of ["Union", "Subtract", "Intersect"]) {
    let out = voxel([d, b], mode, 48, 2);
    assert.ok(out.p.length > 1000);
    assert.equal(separate(out).length, 1);
    let max = Math.max(...out.p.filter((_, i) => i % 3 === 0));
    if (mode === "Union") assert.ok(max > 1.7);
    else assert.ok(max < 1.1);
  }
});
test("nonuniform scale, mirrored sparse history, layer and mask", () => {
  let d = sphere();
  d.scale = [2, 0.5, 1];
  d.pos = [2, 0, 0];
  d.layers = [{ factor: 1, delta: new Float32Array(d.p.length) }];
  d.active = 0;
  let o = mesh(d);
  o.updateMatrixWorld();
  let old = new Map(),
    src = d.p.slice(),
    history = new History();
  function stroke() {
    dab(
      o,
      { point: new V(2.4, 0, 0.98), axis: new V(0, 0, 1) },
      0.3,
      {
        ...defaults,
        X: true,
        local: true,
        axis: "Y",
        repeat: 1,
        color: "#ff0000",
      },
      "Draw",
      1,
      false,
      new V(),
      old,
    );
  }
  stroke();
  assert.ok(old.size > 0 && old.size < d.m.length / 2);
  history.add(delta(d, old, "Draw", () => d));
  let edited = d.p.slice();
  assert.notDeepEqual(src, edited);
  history.step();
  assert.deepEqual(d.p, src);
  history.step(true);
  assert.deepEqual(d.p, edited);
  d.m.fill(1);
  stroke();
  assert.deepEqual(d.p, edited);
  shiftLayer(d, d.layers[0], -1);
  assert.ok(src.every((x, i) => Math.abs(x - d.p[i]) < 1e-6));
});
import { autoGroups, maskedGroup, applyGroup } from "../src/groups.js";
test("face groups and selective tint", () => {
  let d = merge([sphere(), sphere()]);
  let groups = autoGroups(d);
  assert.equal(groups.length, 2);
  applyGroup(d, groups[0]);
  assert.equal(maskedGroup(d, "A").faces.length, d.i.length / 6);
  applyGroup(d, groups[1], "#000000");
  assert.equal(d.c.at(-1), 0);
  assert.equal(d.c[0], 1);
});
import { pushLevel, setLevel, topLevel } from "../src/levels.js";
import { symmetrize } from "../src/topology.js";
test("stored independent subdivision edits and local symmetry", () => {
  let d = sphere();
  pushLevel(d, subdivide(d, true));
  d.p[0] = 0.76;
  setLevel(d, 0);
  let restored = unpack(
    pack({
      name: "Project",
      settings: { lights: [1, 1, 1], colors: [] },
      objects: [d],
      refs: [],
    }),
  ).objects[0];
  assert.equal(topLevel(restored), 1);
  setLevel(restored, 1);
  assert.ok(Math.abs(restored.p[0] - 0.76) < 0.001);
  let s = symmetrize(restored);
  assert.ok(
    Math.abs(s.p.reduce((sum, x, i) => (i % 3 ? sum : sum + x), 0)) < 1e-5,
  );
});
