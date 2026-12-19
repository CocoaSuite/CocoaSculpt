import { primitive, object } from "./geometry.js";
export function starter() {
  const parts = [];
  function part(name, pos, scale, color, tilt = 0, n = 15) {
    let d = object(name, primitive("Sphere", n, 1), pos, scale, color);
    d.rot[2] = tilt;
    parts.push(d);
    return d;
  }
  let clay = "#cfa887",
    dark = "#45352f",
    cream = "#efdbbc";
  part("Shoulders", [0, -0.98, -0.12], [0.84, 0.61, 0.59], clay);
  part("Ruff", [0, -0.98, 0.34], [0.51, 0.52, 0.21], cream);
  for (let i of [-1, 1]) {
    let sign = i === 1 ? "R" : "L",
      tilt = i === 1 ? -0.28 : 0.15;
    part(
      "Ear " + sign,
      [i * 0.44, 1.06, -0.21],
      [0.265, 0.87, 0.215],
      clay,
      tilt,
      24,
    );
    part(
      "Inner ear " + sign,
      [i * 0.45, 1.1, -0.085],
      [0.188, 0.69, 0.128],
      "#b07662",
      tilt,
      20,
    );
    part("Cheek " + sign, [i * 0.46, -0.19, 0.15], [0.395, 0.365, 0.48], clay);
    part(
      "Eye " + sign,
      [i * 0.426, 0.042, 0.59],
      [0.092, 0.126, 0.082],
      dark,
    ).roughness = 0.25;
    part(
      "Glint " + sign,
      [i * 0.426 - 0.021, 0.083, 0.666],
      [0.02, 0.022, 0.013],
      "#fff4da",
      0,
      6,
    );
    part(
      "Muzzle " + sign,
      [i * 0.16, -0.23, 0.69],
      [0.236, 0.181, 0.161],
      cream,
      i * 0.15,
    );
    for (let j = 0; j < 3; j++)
      part(
        "Freckle",
        [i * (0.167 + j * 0.046), -0.226 + (j % 2) * 0.046, 0.85 - j * 0.009],
        [0.012, 0.012, 0.01],
        "#825645",
        0,
        5,
      );
  }
  part("Nose", [0, -0.107, 0.834], [0.12, 0.078, 0.067], "#764940");
  part("Chin", [0, -0.362, 0.53], [0.33, 0.155, 0.218], cream);
  let scarf = object(
    "Scarf",
    primitive("Torus", 32, 0.548, 1, 0.16),
    [0, -0.643, 0],
    [1.12, 1, 1.14],
    "#556f69",
  );
  scarf.rot[0] = 1.48;
  parts.push(scarf);
  part("Knot", [0.46, -0.743, 0.464], [0.205, 0.18, 0.177], "#597872", 0.36);
  part("Fold", [0.53, -0.996, 0.497], [0.148, 0.315, 0.088], "#54736f", 0.26);
  let head = part("Head", [0, 0, 0], [0.802, 0.721, 0.732], clay, 0, 40);
  for (let i = 0; i < head.p.length; i += 3)
    head.p[i] *= 1 - 0.13 * head.p[i + 1];
  return parts;
}
