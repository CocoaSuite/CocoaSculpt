import { triangulate } from "./quads.js";
import { levelData, setLevel, pushLevel, topLevel } from "./levels.js";
import "./style.css";
import { get, set, del } from "idb-keyval";
import { Vector3 as V, Color, TextureLoader } from "three";
import {
  object,
  primitive,
  geometry,
  clean,
  average,
  adjacency,
  shiftLayer,
} from "./geometry.js";
import { defaults } from "./sculpt.js";
import { History, pack, unpack } from "./document.js";
import { viewport, $ } from "./view.js";
import { bind } from "./input.js";
import { choose, download, readModel, exportModel } from "./io.js";
import { starter } from "./starter.js";
import { interfaceUI } from "./ui.js";
function empty() {
  return {
    name: "Untitled",
    objects: [],
    refs: [],
    settings: {
      shade: "Solid",
      wire: false,
      grid: false,
      floor: false,
      axes: false,
      ortho: false,
      bg: "#383838",
      transparent: false,
      fov: 38,
      lights: [2.4, 0.76, 2.8],
      colors: ["#fff3e7", "#e1ebff", "#ffffff"],
      rotation: 0,
      environment: 0.6,
    },
  };
}
const a = {
  doc: empty(),
  sel: [],
  space: "Sculpt",
  tool: "Draw",
  pref: {
    pixel: Math.min(devicePixelRatio, 1.5),
    scale: 1,
    history: 192,
    local: false,
    snap: 0,
    finger: false,
    favorites: [],
    presets: {},
    swatches: [],
    ...JSON.parse(localStorage.cocoa || "{}"),
  },
  brush: {
    ...defaults,
    X: true,
    Y: false,
    Z: false,
    local: true,
    repeat: 1,
    axis: "Y",
    color: "#cb623f",
  },
  settings: {
    resolution: 72,
    method: "Solid",
    target: 5000,
    relax: 2,
    smooth: 3,
    keep: 50,
    n: 24,
    r: 0.55,
    h: 1.1,
    b: 0.13,
  },
  output: {
    format: "GLB",
    scope: "Visible",
    scale: 1,
    zUp: false,
    colors: true,
    materials: true,
    width: 1920,
    height: 1080,
  },
  recent: [],
  get d() {
    return this.doc.objects.find((o) => o.id === this.sel.at(-1));
  },
  get selected() {
    return this.doc.objects.filter((o) => this.sel.includes(o.id));
  },
};
const v = (a.v = viewport(a));
let timer,
  toast,
  revision = 0;
function snapshot() {
  a.doc.camera = {
    position: v.camera.position.toArray(),
    target: v.controls.target.toArray(),
    zoom: v.camera.zoom,
  };
  return pack(a.doc);
}
function changed() {
  revision++;
  a.dirty = true;
  a.saveState = "Unsaved";
  a.ui();
  clearTimeout(timer);
  let rev = revision;
  async function auto() {
    if (rev !== revision) return;
    if (a.busy) {
      timer = setTimeout(auto, 1500);
      return;
    }
    try {
      await set("recovery", snapshot());
      if (rev === revision) a.saveState = "Auto-saved";
    } catch {
      notify("Recovery unavailable. Save a project file.");
    }
  }
  timer = setTimeout(auto, 2400);
}
function notify(text) {
  let el = $("#toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast);
  toast = setTimeout(() => (el.hidden = true), 3200);
}
function edit(label, fn) {
  if (a.busy) return;
  let bytes = snapshot(),
    sel = a.sel.slice();
  try {
    fn();
    v.rebuild();
  } catch (e) {
    a.doc = unpack(bytes);
    a.sel = sel;
    v.rebuild();
    notify(e.message);
    return;
  }
  a.history.add({
    label,
    bytes: bytes.length,
    swap() {
      let doc = unpack(bytes);
      bytes = snapshot();
      a.doc = doc;
      [a.sel, sel] = [sel, a.sel];
    },
  });
  changed();
}
function undo(forward = false) {
  if (a.busy) return;
  let id = (forward ? a.history.redo : a.history.undo).at(-1)?.objectId;
  let label = a.history.step(forward);
  if (label) {
    if (id) v.refresh(id);
    else v.rebuild();
    changed();
    notify((forward ? "Redo " : "Undo ") + label);
  }
}
function select(id, multi = false) {
  if (a.busy) return;
  a.sel = multi
    ? a.sel.includes(id)
      ? a.sel.filter((x) => x !== id)
      : [...a.sel, id]
    : [id];
  v.sync();
  a.ui();
}
function load(doc, fresh = false) {
  if (a.busy) return;
  if (
    a.dirty &&
    !confirm("Discard unsaved changes? Save a project file first to keep them.")
  )
    return;
  clearTimeout(timer);
  revision++;
  a.curve = null;
  a.area = null;
  a.placing = null;
  a.doc = doc;
  a.sel = doc.objects.slice(-1).map((o) => o.id);
  a.history = new History(a.pref.history);
  a.dirty = false;
  a.saveState = fresh ? "New project" : "Opened";
  a.space = "Sculpt";
  a.tool = "Draw";
  a.spin = false;
  v.rebuild();
  if (doc.camera) {
    v.camera.position.fromArray(doc.camera.position);
    v.controls.target.fromArray(doc.camera.target);
    v.camera.zoom = doc.camera.zoom;
    v.camera.updateProjectionMatrix();
    v.controls.update();
  } else {
    v.orient([0, 0, 1]);
    v.frame(true);
  }
  $("dialog").close();
  a.ui();
}
function start(type) {
  let doc = empty();
  doc.objects =
    type === "Rabbit"
      ? starter()
      : [object(type, primitive(type, 36, 1, 2, 0.28))];
  if (type === "Rabbit") doc.name = "Clover";
  load(doc, true);
}
async function save(as = false) {
  let name =
    as || a.doc.name === "Untitled"
      ? await a.ask("Project name", a.doc.name)
      : a.doc.name;
  if (!name?.trim()) return;
  a.doc.name = name.trim().replace(/\.cocoasculpt$/i, "");
  let bytes = snapshot();
  if (bytes.byteLength > 512e6)
    return alert(
      "This file exceeds the 512 MB project limit. Reduce the number of levels or references first.",
    );
  download(a.doc.name + ".cocoasculpt", bytes);
  a.dirty = false;
  a.saveState = "Downloaded";
  a.ui();
  try {
    let previous = a.recent.slice();
    let recent = [
      a.doc.name,
      ...a.recent.filter((n) => n !== a.doc.name),
    ].slice(0, 4);
    await set("project:" + a.doc.name, bytes);
    await set("recent", recent);
    a.recent = recent;
    for (let old of previous)
      if (!recent.includes(old)) await del("project:" + old);
  } catch {
    notify("Downloaded. No local space for recent projects.");
  }
}
function add(ds) {
  edit("Add object", () => {
    a.doc.objects.push(...ds);
    a.sel = ds.map((d) => d.id);
  });
}
function place(point) {
  let { n, r, h, b } = a.settings,
    type = a.placing;
  a.placing = null;
  add([
    object(type, primitive(type, n, r, h, b), point?.toArray() || [0.8, 0, 0]),
  ]);
  a.tool = "Translate";
  v.sync();
  a.ui();
}
function finishTube() {
  if (!a.curve || a.curve.length < 2)
    return notify("Click two or more surface points first");
  let { n, b } = a.settings;
  add([object("Curve tube", primitive("Tube", n, 1, 1, b, a.curve))]);
  a.curve = null;
}
function remove() {
  for (let d of a.doc.objects) if (a.sel.includes(d.parent)) delete d.parent;
  a.doc.objects = a.doc.objects.filter((d) => !a.sel.includes(d.id));
  a.sel = a.doc.objects.slice(-1).map((d) => d.id);
}
function unlocked() {
  if (!a.d || a.selected.some((d) => d.locked)) {
    notify("Select unlocked objects");
    return false;
  }
  return true;
}
function operation(mode) {
  if (!unlocked()) return;
  let many = ["Merge", "Union", "Subtract", "Intersect", "Remesh"].includes(
      mode,
    ),
    ds = many ? a.selected : [a.d],
    d = a.d;
  if (many && mode !== "Remesh" && ds.length < 2)
    return notify("Shift-select at least two objects");
  if (
    mode.includes("Subdivide") &&
    d.i.length > 1500000 &&
    !confirm(
      "This will create over two million triangles and may exhaust memory. Continue?",
    )
  )
    return;
  let subdiv = mode.startsWith("Subdivide");
  if (subdiv && d.level < topLevel(d))
    return notify("Select the highest level before subdividing");
  if (
    !subdiv &&
    ds.some((o) => o.levels) &&
    !confirm("Discard inactive subdivision levels and use the current mesh?")
  )
    return;
  let quad = mode === "Quad Remesh";
  if (
    !quad &&
    !subdiv &&
    ds.some((o) => o.q) &&
    !confirm("This operation converts quad faces to triangles. Continue?")
  )
    return;
  let voxel = many && mode !== "Merge";
  if (
    (voxel || ds.some((d) => d.layers.length || d.groups?.length)) &&
    !confirm(
      voxel
        ? "Replace selection with triangulated voxels? Layers are baked. Paint, groups and masks reset. Subtract cuts later rows from the first."
        : "Bake visible displacement layers and remove layer stacks and face groups?",
    )
  )
    return;
  let worker = new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
  a.busy = true;
  function done() {
    worker.terminate();
    a.busy = false;
    $("dialog").close();
  }
  a.progress(mode, done);
  worker.onerror = (e) => {
    done();
    notify(e.message || "Worker failed. Try a lower resolution.");
  };
  worker.onmessage = ({ data: { progress, result, error } }) => {
    if (progress !== undefined) {
      $("progress").value = progress;
      return;
    }
    done();
    if (error) return notify(error);
    let before = ds.reduce((n, o) => n + o.i.length / 3, 0);
    edit(mode, () => {
      if (many || Array.isArray(result)) {
        a.sel = ds.map((d) => d.id);
        remove();
        let items = [result].flat().map((geo, i) =>
          many
            ? object(mode, geo, [0, 0, 0], [1, 1, 1], d.color)
            : {
                ...d,
                ...geo,
                q: null,
                levels: undefined,
                groups: [],
                name: d.name + " " + (i + 1),
                id: crypto.randomUUID(),
              },
        );
        a.doc.objects.push(...items);
        a.sel = items.map((o) => o.id);
      } else if (subdiv) pushLevel(d, result);
      else {
        delete d.levels;
        delete d.q;
        delete d.groups;
        Object.assign(d, result);
        if (quad) a.doc.settings.wire = true;
      }
    });
    if (quad && d.q)
      return notify(
        (d.q.length / 4).toLocaleString() + " quads · W toggles edges",
      );
    notify(
      before.toLocaleString() +
        " → " +
        a.selected.reduce((n, o) => n + o.i.length / 3, 0).toLocaleString() +
        " triangles",
    );
  };
  worker.postMessage({
    mode,
    n: a.settings.resolution,
    method: a.settings.method,
    target: a.settings.target,
    passes: quad ? a.settings.relax : a.settings.smooth,
    fraction: a.settings.keep / 100,
    ds: ds.map((d) => {
      if (!many) return levelData(d);
      let g = geometry({ ...d, p: d.p.slice() });
      g.applyMatrix4(v.objects.find((o) => o.d === d).matrixWorld);
      return { ...levelData(d), p: g.attributes.position.array };
    }),
  });
}
function mask(mode) {
  if (!unlocked()) return;
  edit(mode, () => {
    let d = a.d,
      m = d.m,
      each = adjacency(d),
      src = m.slice();
    m.forEach((x, i) => {
      if (mode === "Clear") m[i] = 0;
      if (mode === "Invert") m[i] = 1 - x;
      if (mode === "Sharpen") m[i] = x >= 0.5 ? 1 : 0;
      if (mode === "Blur") m[i] = average(d, each, i, src, 1).x;
      if (mode === "Grow" || mode === "Shrink")
        each(i, (k) => {
          for (let j = k; j < k + 3; j++)
            m[i] = (mode === "Grow" ? Math.max : Math.min)(m[i], src[d.i[j]]);
        });
    });
  });
}
function layer(action, value) {
  if (!unlocked()) return;
  let d = a.d,
    l = d.layers[d.active];
  edit(action, () => {
    if (action === "New") {
      d.active =
        d.layers.push({
          name: "Detail " + (d.layers.length + 1),
          delta: new Float32Array(d.p.length),
          factor: 1,
          locked: false,
          visible: true,
        }) - 1;
      return;
    }
    if (action === "Flatten") {
      d.layers = [];
      d.active = -1;
      return;
    }
    if (!l) return;
    if (action === "Merge down" && d.active > 0) {
      let prev = d.layers[d.active - 1];
      if (prev.locked || l.locked) throw Error("Unlock both layers first");
      for (let j = 0; j < prev.delta.length; j++)
        prev.delta[j] =
          prev.delta[j] * (prev.visible ? prev.factor : 0) +
          l.delta[j] * (l.visible ? l.factor : 0);
      prev.factor = 1;
      prev.visible = true;
      d.layers.splice(d.active--, 1);
      return;
    }
    if (action === "Duplicate") {
      let copy = structuredClone(l);
      copy.name += " copy";
      d.active = d.layers.push(copy) - 1;
      if (l.visible) shiftLayer(d, l, l.factor);
      return;
    }
    if (l.visible) shiftLayer(d, l, -l.factor);
    if (action === "Delete") {
      d.layers.splice(d.active, 1);
      d.active = -1;
      return;
    }
    l[action] = value;
    if (l.visible) shiftLayer(d, l, l.factor);
  });
}
function image(kind) {
  choose("image/png,image/jpeg,image/webp", (file) => {
    let reader = new FileReader();
    reader.onload = () => {
      let src = reader.result;
      if (kind === "Reference")
        edit("Reference", () =>
          a.doc.refs.push({
            src,
            x: 20,
            y: 64,
            width: 190,
            angle: 0,
            opacity: 1,
            locked: false,
            visible: true,
          }),
        );
      if (kind === "MatCap")
        new TextureLoader().load(src, (t) => {
          a.matcap?.dispose();
          a.matcap = t;
          a.doc.settings.shade = "MatCap";
          v.sync();
          a.ui();
        });
      if (kind === "Alpha") {
        let im = new Image();
        im.onload = () => {
          let cv = document.createElement("canvas");
          cv.width = cv.height = 128;
          let ctx = cv.getContext("2d");
          ctx.drawImage(im, 0, 0, 128, 128);
          a.alpha = ctx
            .getImageData(0, 0, 128, 128)
            .data.filter((x, i) => i % 4 === 0);
          a.ui();
        };
        im.src = src;
      }
    };
    reader.readAsDataURL(file);
  });
}
Object.assign(a, {
  switchLevel: (i) => {
    if (unlocked() && i !== a.d.level) edit("Level", () => setLevel(a.d, i));
  },
  finishTube,
  edit,
  changed,
  notify,
  select,
  start,
  save,
  undo,
  add,
  place,
  remove,
  operation,
  mask,
  layer,
  image,
  unlocked,
  open: () =>
    choose(".cocoasculpt", async (f) =>
      load(unpack(new Uint8Array(await f.arrayBuffer()))),
    ),
  recover: async (name) => {
    try {
      let bytes = await get(name ? "project:" + name : "recovery");
      if (!bytes) return notify("No recovery found");
      load(unpack(bytes));
    } catch (e) {
      alert(e.message);
    }
  },
  import: () =>
    choose(".glb,.gltf,.obj,.stl,.ply", async (f) => {
      let ds = await readModel(f);
      $("dialog").close();
      add(ds);
      v.frame();
    }),
  export: async (ds) => {
    try {
      download(
        a.doc.name + "." + a.output.format.toLowerCase(),
        await exportModel(ds, a.output),
      );
    } catch (e) {
      alert(e.message);
    }
  },
  render: (format) =>
    download(
      a.doc.name + "." + format,
      v.capture(a.output.width, a.output.height, format),
    ),
  duplicate: () => {
    if (unlocked())
      add(
        a.selected.map((d) => {
          let x = structuredClone(d);
          x.id = crypto.randomUUID();
          delete x.group;
          delete x.parent;
          x.name += " copy";
          x.pos[0] += 0.35;
          return x;
        }),
      );
  },
  fill: () => {
    if (unlocked())
      edit("Fill", () => {
        let c = new Color(a.brush.color);
        a.d.m.forEach((m, i) =>
          new Color()
            .fromArray(a.d.c, i * 3)
            .lerp(c, a.brush.through ? 1 : 1 - m)
            .toArray(a.d.c, i * 3),
        );
      });
  },
  utility: (mode) => {
    if (!unlocked()) return;
    let d = a.d;
    if (
      d.levels &&
      !confirm("Apply to this level and discard inactive subdivision levels?")
    )
      return;
    if (
      mode === "Weld" &&
      !confirm(
        "Weld matching positions and colors into triangles? This bakes layers and resets masks and face groups.",
      )
    )
      return;
    if (
      mode !== "Weld" &&
      d.layers.length &&
      !confirm("Bake visible layers first?")
    )
      return;
    edit(mode, () => {
      delete d.levels;
      d.level = 0;
      d.layers = [];
      d.active = -1;
      if (mode === "Flip normals" && d.q) {
        for (let k = 0; k < d.q.length; k += 4)
          [d.q[k + 1], d.q[k + 3]] = [d.q[k + 3], d.q[k + 1]];
        d.i = triangulate(d.q);
      } else if (mode === "Flip normals") {
        for (let j = 0; j < d.i.length; j += 3)
          [d.i[j], d.i[j + 1]] = [d.i[j + 1], d.i[j]];
      }
      if (mode === "Apply transforms") {
        geometry(d).applyMatrix4(v.active().matrixWorld);
        d.scale = [1, 1, 1];
        d.rot = [0, 0, 0];
        d.pos = [0, 0, 0];
      }
      if (mode === "Center origin") {
        let g = geometry(d);
        g.computeBoundingBox();
        d.pos = g.boundingBox
          .getCenter(new V())
          .applyMatrix4(v.active().matrixWorld)
          .toArray();
        g.center();
      }
      if (mode === "Weld") {
        delete d.groups;
        delete d.q;
        Object.assign(d, clean(geometry(d)));
      }
    });
  },
});
interfaceUI(a);
bind(a);
start("Sphere");
get("recent")
  .then((r) => {
    a.recent = r || [];
    if (!localStorage.launched) {
      a.welcome();
      localStorage.launched = "yes";
    }
  })
  .catch(() => a.welcome());
window.onbeforeunload = (e) => {
  if (a.dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
if (
  import.meta.env.PROD &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
)
  navigator.serviceWorker.register("./sw.js").then(
    (r) =>
      (r.onupdatefound = () => {
        let w = r.installing;
        w.onstatechange = () => {
          if (w.state === "installed" && navigator.serviceWorker.controller)
            notify("Update ready. Close all CocoaSculpt tabs to apply.");
        };
      }),
  );
if (import.meta.env.DEV) window.editor = a;
