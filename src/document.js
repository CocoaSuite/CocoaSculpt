import { validQuads } from "./quads.js";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
export function pack(scene) {
  let files = Object.create(null),
    n = 0;
  files["manifest.json"] = strToU8(
    JSON.stringify({ version: 1, scene }, (_, v) => {
      if (!ArrayBuffer.isView(v)) return v;
      let path = "buffers/" + n++ + ".bin";
      files[path] = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      return { bufferPath: path, type: v.constructor.name };
    }),
  );
  return zipSync(files, { level: 0 });
}
export function unpack(bytes) {
  let total = 0,
    used = new Set();
  let files = unzipSync(bytes, {
    filter: (f) => {
      if ((total += f.originalSize) > 512e6)
        throw Error("Project exceeds 512 MB");
      return true;
    },
  });
  if (!files["manifest.json"]) throw Error("Missing manifest");
  let { version, scene } = JSON.parse(
    strFromU8(files["manifest.json"]),
    (_, v) => {
      if (!v?.bufferPath) return v;
      if (used.has(v.bufferPath)) throw Error("Duplicate buffer path");
      used.add(v.bufferPath);
      let b = files[v.bufferPath];
      if (!b || !["Uint32Array", "Float32Array"].includes(v.type))
        throw Error("Invalid buffer");
      return v.type === "Float32Array"
        ? new Float32Array(b.slice().buffer)
        : new Uint32Array(b.slice().buffer);
    },
  );
  if (version !== 1) throw Error("Unsupported CocoaSculpt version " + version);
  let ids = new Set();
  function vector(x) {
    return Array.isArray(x) && x.length === 3 && x.every(Number.isFinite);
  }
  function geometry(d) {
    if (
      !(d.i instanceof Uint32Array) ||
      ![d.p, d.c, d.m].every(
        (a) => a instanceof Float32Array && a.every(Number.isFinite),
      ) ||
      !d.i.length ||
      d.i.length % 3 ||
      d.i.some((x) => x >= d.m.length) ||
      d.p.length !== 3 * d.m.length ||
      d.c.length !== d.p.length ||
      !Array.isArray(d.layers) ||
      d.layers.some(
        (l) =>
          !(l.delta instanceof Float32Array) ||
          l.delta.length !== d.p.length ||
          !Number.isFinite(l.factor),
      ) ||
      !Number.isInteger(d.level) ||
      d.level < 0 ||
      d.level > 128
    )
      throw Error("Damaged mesh");
    if (d.q != null && !validQuads(d)) throw Error("Invalid quad faces");
    if (
      d.groups?.some(
        (g) =>
          !(g.faces instanceof Uint32Array) ||
          g.faces.some((k) => k % 3 || k >= d.i.length),
      )
    )
      throw Error("Invalid face groups");
  }
  for (let d of scene.objects) {
    if (
      ids.has(d.id) ||
      typeof d.id !== "string" ||
      !vector(d.pos) ||
      !vector(d.rot) ||
      !vector(d.scale) ||
      d.scale.includes(0)
    )
      throw Error("Invalid object or transform");
    geometry(d);
    for (let [i, l] of Object.entries(d.levels || {})) {
      geometry(l);
      if (String(l.level) !== i) throw Error("Invalid level");
    }
    ids.add(d.id);
  }
  if (
    scene.objects.length &&
    (!vector(scene.settings?.lights) ||
      !Array.isArray(scene.settings?.colors) ||
      typeof scene.name !== "string")
  )
    throw Error("Invalid scene settings");
  if (
    scene.camera &&
    (!vector(scene.camera.position) ||
      !vector(scene.camera.target) ||
      !Number.isFinite(scene.camera.zoom))
  )
    throw Error("Invalid camera");
  if (
    scene.refs.some((r) => !/^data:image\/(png|jpeg|webp);base64,/.test(r.src))
  )
    throw Error("Invalid reference");
  return scene;
}
export class History {
  constructor(limit = 192) {
    this.limit = limit;
    this.undo = [];
    this.redo = [];
  }
  add(item) {
    this.redo = [];
    this.undo.push(item);
    let size = this.undo.reduce((s, i) => s + i.bytes, 0);
    while (size > this.limit * 1048576 && this.undo.length > 1)
      size -= this.undo.shift().bytes;
  }
  step(forward = false) {
    let a = forward ? this.redo : this.undo,
      b = forward ? this.undo : this.redo;
    if (a.length) {
      let x = a.pop();
      x.swap();
      b.push(x);
      return x.label;
    }
  }
}
export function delta(d, old, label, lookup) {
  const ids = Uint32Array.from(old.keys()),
    values = new Float32Array(ids.length * 10),
    layer = d.active,
    id = d.id;
  ids.forEach((x, i) => values.set(old.get(x), i * 10));
  return {
    label,
    objectId: id,
    bytes: values.byteLength + ids.byteLength,
    swap() {
      let a = lookup(id);
      ids.forEach((x, i) => {
        let k = i * 10;
        for (let buf of [a.p, a.c, a.m, a.layers[layer]?.delta]) {
          if (!buf) break;
          let size = buf === a.m ? 1 : 3;
          for (let j = x * size; j < (x + 1) * size; j++) {
            let t = buf[j];
            buf[j] = values[k];
            values[k++] = t;
          }
        }
      });
    },
  };
}
