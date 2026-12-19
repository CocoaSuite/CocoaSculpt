import { faceRecords, restoreFaces, writeFaces } from "./quad-obj.js";
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJExporter } from "three/addons/exporters/OBJExporter.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { PLYExporter } from "three/addons/exporters/PLYExporter.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import { geometry, object, clean } from "./geometry.js";
export function download(name, data) {
  let a = document.createElement("a");
  a.download = name;
  a.href =
    typeof data === "string" && data.startsWith("data:image/")
      ? data
      : URL.createObjectURL(new Blob([data]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function choose(accept, fn) {
  let input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.onchange = async () => {
    try {
      if (input.files[0]) await fn(input.files[0]);
    } catch (e) {
      alert("Unable to load file. " + e.message);
    }
  };
  input.click();
}
export async function readModel(file) {
  let ext = file.name.split(".").pop().toLowerCase(),
    buf = await file.arrayBuffer(),
    root,
    records = [];
  if (ext === "obj") {
    let text = new TextDecoder().decode(buf);
    records = faceRecords(text);
    root = new OBJLoader().parse(text);
  } else if (["glb", "gltf"].includes(ext)) {
    let manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/.test(url)) throw Error("Use a self-contained GLB");
      return url;
    });
    root = (await new GLTFLoader(manager).parseAsync(buf, "")).scene;
  } else if (["ply", "stl"].includes(ext))
    root = new T.Mesh(
      (ext === "ply" ? new PLYLoader() : new STLLoader()).parse(buf),
    );
  else throw Error("Use GLB, embedded glTF, OBJ, PLY or STL");
  root.updateMatrixWorld(true);
  let objects = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld),
      mat = o.material;
    g.computeBoundingBox();
    let center = g.boundingBox.getCenter(new T.Vector3());
    g.center();
    let d = object(o.name || file.name, clean(g), center.toArray());
    if (mat?.isMeshStandardMaterial) {
      d.color = "#" + mat.color.getHexString();
      d.metalness = mat.metalness;
      d.roughness = mat.roughness;
      d.opacity = mat.opacity;
    }
    restoreFaces(d, records[objects.length]);
    objects.push(d);
  });
  if (!objects.length) throw Error("No triangle meshes found");
  return objects;
}
export async function exportModel(
  objects,
  { format, scale, zUp, colors, materials },
) {
  let root = new T.Group();
  for (let d of objects) {
    let g = geometry({ ...d, p: d.p.slice() });
    if (!colors) g.deleteAttribute("color");
    let m = new T.MeshStandardMaterial(
      materials
        ? {
            color: d.color,
            roughness: d.roughness,
            metalness: d.metalness,
            opacity: d.opacity,
            transparent: d.opacity < 1,
            emissive: d.emissive,
            vertexColors: colors,
          }
        : { vertexColors: colors },
    );
    let o = new T.Mesh(g, m);
    o.name = d.name;
    o.position.fromArray(d.pos);
    o.rotation.fromArray(d.rot);
    o.scale.fromArray(d.scale);
    o.updateMatrix();
    g.applyMatrix4(o.matrix);
    o.position.setScalar(0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    if (zUp) g.rotateX(Math.PI / 2);
    g.scale(scale, scale, scale);
    g.computeVertexNormals();
    root.add(o);
  }
  root.updateMatrixWorld(true);
  if (format === "OBJ")
    return objects.some((d) => d.q)
      ? writeFaces(root, objects)
      : new OBJExporter().parse(root);
  if (format === "STL") return new STLExporter().parse(root, { binary: true });
  if (format === "PLY")
    return new PLYExporter().parse(root, null, { binary: true });
  let out = await new GLTFExporter().parseAsync(root, {
    binary: format === "GLB",
  });
  return format === "GLB" ? out : JSON.stringify(out);
}
