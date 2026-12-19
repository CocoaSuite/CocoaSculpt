import { validQuads } from "./quads.js";

// OBJLoader creates triangle fans. Keep a record of source face arities so
// arbitrary adjacent triangles are never mistaken for a quadrilateral.
export function faceRecords(text) {
  let records = [],
    group = { count: 0, quad: true };
  for (let line of text.split(/\r?\n/)) {
    line = line.split("#")[0].trim();
    if (/^[og]\s/.test(line) && group.count) {
      records.push(group);
      group = { count: 0, quad: true };
    }
    if (/^f\s/.test(line)) {
      group.count++;
      if (line.split(/\s+/).length !== 5) group.quad = false;
    }
  }
  if (group.count) records.push(group);
  return records;
}
export function restoreFaces(d, record) {
  if (!record?.quad || record.count * 6 !== d.i.length) return;
  let q = new Uint32Array(record.count * 4);
  for (let k = 0, j = 0; k < q.length; k += 4, j += 6) {
    q[k] = d.i[j];
    q[k + 1] = d.i[j + 1];
    q[k + 2] = d.i[j + 2];
    q[k + 3] = d.i[j + 5];
  }
  if (validQuads({ ...d, q })) d.q = q;
}
export function writeFaces(root, objects) {
  let lines = ["# CocoaSculpt OBJ"],
    offset = 1;
  root.children.forEach((o, i) => {
    const d = objects[i],
      g = o.geometry,
      position = g.attributes.position.array,
      normal = g.attributes.normal.array;
    lines.push("o " + o.name.replace(/[\r\n#]/g, "_"));
    for (let j = 0; j < position.length; j += 3)
      lines.push(
        "v " + position[j] + " " + position[j + 1] + " " + position[j + 2],
      );
    for (let j = 0; j < normal.length; j += 3)
      lines.push("vn " + normal[j] + " " + normal[j + 1] + " " + normal[j + 2]);
    let faces = d.q || d.i,
      width = d.q ? 4 : 3,
      flip = d.scale[0] * d.scale[1] * d.scale[2] < 0;
    for (let k = 0; k < faces.length; k += width) {
      let line = "f";
      for (let j = 0; j < width; j++) {
        let id = faces[k + (flip && j ? width - j : j)] + offset;
        line += " " + id + "//" + id;
      }
      lines.push(line);
    }
    offset += position.length / 3;
  });
  return lines.join("\n") + "\n";
}
