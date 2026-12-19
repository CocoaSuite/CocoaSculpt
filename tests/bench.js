import { object, primitive, mesh, V, adjacency } from "../src/geometry.js";
import { dab, defaults } from "../src/sculpt.js";
for (let n of [51, 159, 354, 501, 560]) {
  let t = performance.now();
  let d = object("Ball", primitive("UV sphere", n, 1)),
    o = mesh(d);
  o.updateMatrixWorld();
  o.each = adjacency(d);
  let build = Math.round(performance.now() - t),
    times = [];
  let old = new Map();
  for (let i = 0; i < 12; i++) {
    let start = performance.now();
    dab(
      o,
      { point: new V(0.2 + i * 0.005, 0, 0.98), axis: new V(0, 0, 1) },
      0.09,
      { ...defaults, repeat: 1, axis: "Y", color: "#eeeeee" },
      "Draw",
      1,
      false,
      new V(),
      old,
    );
    times.push(performance.now() - start);
  }
  console.log(
    d.i.length / 3,
    build,
    times.sort((x, y) => x - y)[6].toFixed(2),
    old.size,
  );
}
