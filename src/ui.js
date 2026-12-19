import { isScraper } from "./scrape.js";
import { topLevel } from "./levels.js";
import { parent, group, distribute, changeTransform } from "./hierarchy.js";
import { maskedGroup, autoGroups, applyGroup } from "./groups.js";
import {
  createElement,
  Box,
  Boxes,
  Layers,
  PenTool,
  Brush,
  Grid3x3,
  Palette,
  Camera,
  Undo2,
  Redo2,
  Search,
  Save,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Plus,
  Minus,
  Maximize,
  Scan,
  Trash2,
  Copy,
  Move,
  Rotate3d,
  Scaling,
  Star,
  PanelRight,
  PanelLeft,
  Settings2,
  Sun,
  Image,
  Workflow,
  FlipHorizontal,
  ChevronDown,
  Circle,
  Triangle,
  Cylinder,
  Torus,
  Cone,
  Square,
  Disc,
  MousePointer2,
  History,
  File,
  FolderOpen,
  Download,
  Upload,
  Lightbulb,
  Paintbrush,
  SlidersHorizontal,
  Globe,
} from "lucide";
import { shapes } from "./geometry.js";
import { brushes, paint, defaults, weight } from "./sculpt.js";
import { $ } from "./view.js";
const icons = {
  Build: Boxes,
  Sculpt: Brush,
  Topology: Grid3x3,
  Paint: Palette,
  Present: Camera,
  Undo: Undo2,
  Redo: Redo2,
  Search,
  Save,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Plus,
  Minus,
  Maximize,
  Scan,
  Trash2,
  Copy,
  Translate: Move,
  Rotate: Rotate3d,
  Scale: Scaling,
  Star,
  PanelRight,
  PanelLeft,
  Settings2,
  Sun,
  Image,
  Workflow,
  FlipHorizontal,
  ChevronDown,
  Sphere: Circle,
  "UV sphere": Globe,
  Icosphere: Triangle,
  Cylinder,
  Torus,
  Cone,
  Plane: Square,
  Disc,
  Select: MousePointer2,
  History,
  File,
  FolderOpen,
  Download,
  Upload,
  Lightbulb,
  Paintbrush,
  SlidersHorizontal,
  Layers,
  Box,
};
function el(tag, cls = "", txt = "") {
  let e = document.createElement(tag);
  e.className = cls;
  e.textContent = txt;
  return e;
}
function row(...children) {
  let e = el("div", "row");
  e.append(...children);
  return e;
}
function icon(name) {
  return createElement(icons[name] || Box);
}
function btn(text, fn, symbol, on = false, title = text) {
  let b = el("button", on ? "on" : "", text);
  b.title = title;
  b.ariaLabel = title;
  if (symbol) b.prepend(icon(symbol));
  b.onclick = (e) => fn(e);
  return b;
}
function field(text, obj, key, options, callback, live = false) {
  let line = el("label", "field"),
    select = Array.isArray(options) && typeof options[0] === "string",
    input = el(select ? "select" : "input"),
    val = obj[key];
  line.append(el("span", "", text));
  if (select) for (let t of options) input.add(new Option(t, t));
  else
    input.type =
      typeof val === "boolean"
        ? "checkbox"
        : typeof val === "number"
          ? "number"
          : val.startsWith("#")
            ? "color"
            : "text";
  input.ariaLabel = text;
  let range;
  if (input.type === "number") {
    let [min, max, step = 0.01, slider = true] = options;
    Object.assign(input, { min, max, step });
    let drag = line.firstChild;
    drag.style.cursor = "ew-resize";
    drag.onpointerdown = (e) => {
      drag.setPointerCapture(e.pointerId);
      let base = +input.value;
      drag.onpointermove = (m) => {
        input.value = Math.min(
          max,
          Math.max(min, +(base + (m.clientX - e.clientX) * step).toFixed(5)),
        );
        if (range) range.value = input.value;
        if (live) change();
      };
      drag.onpointerup = () => {
        drag.onpointermove = null;
        change();
      };
    };
    input.ondblclick = () => {
      input.value = val;
      change();
    };
    if (slider) {
      range = el("input");
      Object.assign(range, { type: "range", min, max, step, value: val });
      range.ariaLabel = text + " slider";
      line.append(range);
      range.oninput = () => {
        input.value = range.value;
        if (live) change();
      };
      range.onchange = () => {
        input.value = range.value;
        change();
      };
      range.ondblclick = async () => {
        range.value = val;
        range.onchange();
      };
    }
  }
  input.value = val;
  input.checked = !!val;
  function change() {
    let out =
      input.type === "checkbox"
        ? input.checked
        : input.type === "number"
          ? Math.min(+input.max, Math.max(+input.min, +input.value))
          : input.value;
    if (input.type === "number") input.value = out;
    if (range) range.value = out;
    if (callback) callback(out);
    else obj[key] = out;
  }
  input.onchange = change;
  line.append(input);
  return line;
}
function filter(box, container) {
  box.type = "search";
  box.placeholder = "Search";
  box.oninput = () => {
    for (let b of container.children)
      b.hidden = !b.textContent.toLowerCase().includes(box.value.toLowerCase());
  };
}
function preview(name) {
  let c = el("canvas");
  c.width = c.height = 64;
  let ctx = c.getContext("2d"),
    im = ctx.createImageData(64, 64);
  function z(x, y) {
    let d = Math.hypot(x, y),
      q = name === "Clay Strips" ? Math.max(Math.abs(x), Math.abs(y)) : d;
    let profile = Math.exp(-q * q * 5);
    if (["Move", "Grab", "Snake Hook"].includes(name))
      profile = Math.exp(-((x - y * 0.5) ** 2 * 9 + y * y * 3));
    if (["Pinch", "Crease"].includes(name))
      profile = -Math.exp(-Math.abs(x + y * 0.38) * 10 - y * y * 3);
    if (["Flatten", "Scrape", "Trim", "Polish"].includes(name))
      profile = -Math.max(0, 0.55 - d * d);
    if (name === "Twist")
      profile = Math.sin(Math.atan2(y, x) * 3 + d * 10) * profile * 0.45;
    return (
      Math.sqrt(Math.max(0, 1 - d * d)) +
      profile *
        (name === "Smooth"
          ? 0.04
          : name === "Clay"
            ? 0.21
            : name === "Inflate"
              ? 0.55
              : 0.34)
    );
  }
  for (let i = 0; i < 4096; i++) {
    let x = ((i % 64) - 32) / 30,
      y = ((i >> 6) - 32) / 30;
    if (x * x + y * y > 1) continue;
    let dx = (z(x + 0.02, y) - z(x - 0.02, y)) * 25,
      dy = (z(x, y + 0.02) - z(x, y - 0.02)) * 25;
    let l =
      62 +
      170 * Math.max(0, (0.6 + dx * 0.44 + dy * 0.72) / Math.hypot(dx, dy, 1));
    if (name === "Mask" && Math.abs(x - y) < 0.4) l *= 0.25;
    im.data.set([l, l * 0.96, l * 0.91, 255], i * 4);
  }
  ctx.putImageData(im, 0, 0);
  return c;
}
const previews = {};
export function interfaceUI(a) {
  const v = a.v,
    p = a.pref,
    b = a.brush,
    t = a.settings,
    out = a.output,
    dialog = $("dialog"),
    pop = $("#pop"),
    body = document.body,
    left = $("#left"),
    right = $("#right");
  let fps = 0;
  const persist = () => (localStorage.cocoa = JSON.stringify(p));
  const prefs = (label, k, opts) =>
    field(label, p, k, opts, (x) => {
      p[k] = x;
      persist();
      a.history.limit = p.history;
      v.resize();
      v.sync();
      ui();
    });
  function modal(title, ...items) {
    dialog.replaceChildren(
      row(
        el("strong", "", title),
        btn("×", () => dialog.close(), null, false, "Close"),
      ),
      ...items,
    );
    dialog.showModal();
  }
  function ask(text, initial) {
    return new Promise((resolve) => {
      let input = el("input");
      input.value = initial;
      input.ariaLabel = text;
      function submit() {
        resolve(input.value.trim());
        dialog.close();
      }
      modal(text, input, btn("OK", submit));
      dialog.addEventListener("close", () => resolve(null), { once: true });
      input.onkeydown = (e) => {
        if (e.key === "Enter") submit();
      };
      input.select();
    });
  }
  function progress(name, cancel) {
    let bar = el("progress");
    bar.max = 100;
    modal(name, bar, btn("Cancel", cancel));
    dialog.firstChild.lastChild.onclick = cancel;
    dialog.oncancel = () => cancel();
    dialog.onclose = () => {
      dialog.oncancel = null;
    };
  }
  function welcome() {
    let recent = el("div", "stack");
    recent.append(el("h4", "", "Recent projects"));
    for (let name of a.recent)
      recent.append(btn(name, () => a.recover(name), "File"));
    recent.append(btn("Recover last autosave", () => a.recover(), "History"));
    modal(
      "CocoaSculpt",
      row(
        btn("New Sculpt", () => a.start("Sphere"), "Plus"),
        btn("Open Project", a.open, "FolderOpen"),
      ),
      row(
        btn("Start from Sphere", () => a.start("Sphere"), "Sphere"),
        btn("Start from Base Mesh", () => a.start("Rabbit"), "Boxes"),
      ),
      row(
        btn("Import Model", a.import, "Upload"),
        btn("Quick guide", guide, "Lightbulb"),
      ),
      recent,
    );
  }
  function guide() {
    modal(
      "Quick guide",
      ...[
        "Double-tap the viewport with one finger to undo. Triple-tap to redo.",
        "Orbit with middle mouse or one finger. Shift + middle mouse pans. Zoom with the wheel or pinch.",
        "Choose a brush, then drag with the left button or a pen. Shift smooths. Ctrl reverses supported brushes. Scrape, Trim, Flatten and Polish only cut. Use [ and ] to resize.",
        "X, Y and Z mirror strokes. Mask darkens protected areas. Ctrl with Mask erases.",
        "Build adds objects. Shift-click rows to select several, then use Topology → Remesh for closed solids.",
        "Ctrl + S downloads the project. File → Export Model creates a shareable asset.",
      ].map((x) => el("p", "", x)),
    );
  }
  function exportDialog() {
    let ds =
      out.scope === "Selected"
        ? a.selected
        : a.doc.objects.filter((d) => out.scope === "All" || d.visible);
    function setting(label, k, opts) {
      return field(label, out, k, opts, (x) => {
        out[k] = x;
        exportDialog();
      });
    }
    modal(
      "Export Model",
      setting("Format", "format", ["GLB", "GLTF", "OBJ", "STL", "PLY"]),
      setting("Objects", "scope", ["Visible", "Selected", "All"]),
      field("Scale", out, "scale", [0.001, 1000, 0.01, false]),
      field("Z up", out, "zUp"),
      ...(["GLB", "GLTF", "PLY"].includes(out.format)
        ? [field("Vertex colors", out, "colors")]
        : []),
      ...(["GLB", "GLTF"].includes(out.format)
        ? [field("Materials", out, "materials")]
        : []),
      el(
        "p",
        "",
        out.format +
          "   /   " +
          ds.length +
          " objects   /   " +
          (out.format === "OBJ" && ds.some((d) => d.q)
            ? ds
                .reduce((s, d) => s + (d.q?.length || 0) / 4, 0)
                .toLocaleString() +
              " quads + " +
              ds
                .reduce((s, d) => s + (d.q ? 0 : d.i.length / 3), 0)
                .toLocaleString() +
              " triangles"
            : ds.reduce((s, d) => s + d.i.length / 3, 0).toLocaleString() +
              " triangles") +
          " · transforms applied",
      ),
      btn(
        "Export",
        () => {
          if (ds.length) {
            dialog.close();
            a.export(ds);
          }
        },
        "Download",
      ),
    );
  }
  async function preset() {
    let name = await ask("Brush preset name", a.tool);
    if (name && name !== "__proto__") {
      p.presets[name] = { tool: a.tool, values: { ...b } };
      persist();
      ui();
    }
  }
  function preferences() {
    let keys = el("div", "stack");
    for (let k in a.keys)
      keys.append(
        field(k, a.keys, k, null, (x) => {
          a.keys[k] = x;
          p.keys = a.keys;
          persist();
        }),
      );
    modal(
      "Preferences",
      prefs("Interface scale", "scale", [0.8, 1.4, 0.05]),
      prefs("Render scale", "pixel", [0.5, 2, 0.1]),
      prefs("History MB", "history", [16, 1024, 16]),
      prefs("Finger sculpting", "finger"),
      el("h4", "", "Keyboard shortcuts"),
      keys,
    );
  }
  function setSpace(space, tool) {
    a.area = null;
    a.curve = null;
    a.placing = null;
    a.space = space;
    a.tool =
      tool ||
      {
        Sculpt: "Draw",
        Paint: "Paint",
        Build: "Translate",
        Topology: "Select",
        Present: "Select",
      }[space];
    a.spin = false;
    right.scrollTop = left.scrollTop = 0;
    v.sync();
    ui();
  }
  function viewChange(k, x) {
    a.doc.settings[k] = x;
    v.sync();
    a.changed();
  }
  function toggle(k) {
    viewChange(k, !a.doc.settings[k]);
  }
  function all() {
    a.sel = a.doc.objects.map((d) => d.id);
    v.sync();
    ui();
  }
  const actions = {
    File: {
      "New Sculpt": () => a.start("Sphere"),
      "Open Project": a.open,
      Save: () => a.save(),
      "Save As": () => a.save(true),
      "Import Model": a.import,
      "Export Model": exportDialog,
      "Recover autosave": () => a.recover(),
    },
    Edit: {
      Undo: () => a.undo(),
      Redo: () => a.undo(true),
      "Select all": all,
      Preferences: preferences,
    },
    View: {
      "Frame selected": () => v.frame(),
      "Frame all": () => v.frame(true),
      Orthographic: () => toggle("ortho"),
      Wireframe: () => toggle("wire"),
      Grid: () => toggle("grid"),
      ...Object.fromEntries(
        ["Front", "Back", "Left", "Right", "Top", "Bottom"].map((k, i) => [
          k,
          () =>
            v.orient(
              [
                [0, 0, 1],
                [0, 0, -1],
                [-1, 0, 0],
                [1, 0, 0],
                [0, 1, 0],
                [0, -1, 0],
              ][i],
            ),
        ]),
      ),
    },
    Mesh: Object.fromEntries(
      [
        "Quad Remesh",
        "Subdivide smooth",
        "Subdivide simple",
        "Remesh",
        "Decimate",
        "Merge",
        "Separate",
        "Union",
        "Subtract",
        "Intersect",
        "Symmetrize X",
        "Symmetrize Y",
        "Symmetrize Z",
        "Weld",
        "Flip normals",
        "Apply transforms",
        "Center origin",
      ].map((k, i) => [k, () => (i < 13 ? a.operation(k) : a.utility(k))]),
    ),
    Sculpt: {
      ...Object.fromEntries(
        brushes.map((k) => [k, () => setSpace("Sculpt", k)]),
      ),
      "Larger brush": () => {
        b.size = Math.min(300, b.size + 5);
        ui();
      },
      "Smaller brush": () => {
        b.size = Math.max(2, b.size - 5);
        ui();
      },
      "Clear mask": () => a.mask("Clear"),
      "Invert mask": () => a.mask("Invert"),
    },
    Object: {
      Group: () => group(a),
      Ungroup: () =>
        a.edit("Ungroup", () => {
          for (let d of a.selected) delete d.group;
        }),
      "Select group": () => {
        if (a.d?.group) {
          a.sel = a.doc.objects
            .filter((o) => o.group === a.d.group)
            .map((o) => o.id);
          v.sync();
          ui();
        } else a.notify("Select a grouped object");
      },
      "Parent to active": () => parent(a),
      Unparent: () =>
        a.edit("Unparent", () => {
          for (let d of a.selected) delete d.parent;
        }),
      "Distribute X": () => distribute(a),
      Duplicate: a.duplicate,
      Delete: () => {
        if (a.unlocked()) a.edit("Delete", a.remove);
      },
      Rename: async () => {
        if (!a.d) return;
        let n = await ask("Object name", a.d.name);
        if (n) a.edit("Rename", () => (a.d.name = n));
      },
      Isolate: () => {
        if (a.d)
          a.edit("Isolate", () =>
            a.doc.objects.forEach((d) => (d.visible = a.sel.includes(d.id))),
          );
      },
      "Show all": () =>
        a.edit("Show all", () =>
          a.doc.objects.forEach((d) => (d.visible = true)),
        ),
      Mirror: () => {
        if (a.unlocked()) a.edit("Mirror", () => (a.d.scale[0] *= -1));
      },
      "Align X": () => {
        if (a.unlocked())
          a.edit("Align", () =>
            a.selected.forEach((d) => (d.pos[0] = a.d.pos[0])),
          );
      },
    },
    Window: {
      "Full viewport": () => body.classList.toggle("full"),
      "Reset layout": () => {
        p.panels = {};
        p.scale = 1;
        p.width = 276;
        body.className = "";
        persist();
        ui();
      },
      "Find command": palette,
    },
    Help: {
      Welcome: welcome,
      "Quick guide": guide,
      "Keyboard shortcuts": preferences,
    },
  };
  a.keys = {
    Undo: "Ctrl+Z",
    Redo: "Ctrl+Shift+Z",
    Save: "Ctrl+S",
    "Save As": "Ctrl+Shift+S",
    "Frame selected": "F",
    "Full viewport": "Tab",
    "Select all": "Ctrl+A",
    Delete: "Delete",
    Duplicate: "Ctrl+D",
    "Find command": "Ctrl+K",
    "Larger brush": "]",
    "Smaller brush": "[",
    Orthographic: "5",
    Wireframe: "W",
    ...p.keys,
  };
  a.commands = Object.assign({}, ...Object.values(actions));
  function commands(group) {
    let list = el("div", "stack");
    for (let [name, fn] of Object.entries(group)) {
      let button = btn(name, () => {
        pop.hidden = true;
        dialog.close();
        fn();
      });
      if (a.keys[name]) button.append(el("kbd", "", a.keys[name]));
      list.append(button);
    }
    return list;
  }
  function palette() {
    let input = el("input"),
      list = commands(a.commands);
    filter(input, list);
    input.onkeydown = (e) => {
      if (e.key === "Enter")
        list.querySelector("button:not([hidden])")?.click();
    };
    modal("Commands", input, list);
    input.focus();
  }
  function menu(name, x, y) {
    pop.replaceChildren(commands(actions[name]));
    pop.hidden = false;
    pop.style.left =
      Math.max(0, Math.min(x, innerWidth - pop.offsetWidth - 4)) + "px";
    pop.style.top =
      Math.max(0, Math.min(y, innerHeight - pop.offsetHeight - 4)) + "px";
  }
  document.addEventListener("pointerdown", (e) => {
    if (!pop.contains(e.target)) pop.hidden = true;
  });
  function panel(title, symbol, open, ...items) {
    let d = el("details"),
      s = el("summary"),
      key = a.space + title;
    p.panels ??= {};
    d.open = p.panels[key] ?? open;
    s.append(icon(symbol), title, icon("ChevronDown"));
    let content = el("section");
    content.append(...items);
    d.append(s, content);
    right.append(d);
    d.ontoggle = () => {
      if (d.isConnected) {
        p.panels[key] = d.open;
        persist();
      }
    };
    return content;
  }
  function toolList() {
    let list = el("div", "tools");
    if (["Sculpt", "Paint"].includes(a.space)) {
      let search = el("input");
      filter(search, list);
      search.placeholder = "Find brush";
      left.append(search);
      let names = a.space === "Paint" ? paint : brushes;
      let order = p[a.space + "Order"] || names;
      for (let name of [...names].sort(
        (x, y) =>
          (+p.favorites.includes(y) - p.favorites.includes(x)) * 100 +
          order.indexOf(x) -
          order.indexOf(y),
      )) {
        let button = btn(
          name,
          () => {
            a.tool = name;
            ui();
          },
          null,
          a.tool === name,
        );
        button.draggable = true;
        button.ondragstart = (e) => e.dataTransfer.setData("text/plain", name);
        button.ondragover = (e) => e.preventDefault();
        button.ondrop = (e) => {
          let from = e.dataTransfer.getData("text/plain");
          if (!names.includes(from)) return;
          let next = [...order];
          next.splice(
            order.indexOf(name),
            0,
            next.splice(order.indexOf(from), 1)[0],
          );
          p[a.space + "Order"] = next;
          persist();
          ui();
        };
        previews[name] ??= preview(name);
        button.prepend(previews[name]);
        let star = icon("Star");
        star.classList.toggle("fav", p.favorites.includes(name));
        star.onclick = (e) => {
          e.stopPropagation();
          p.favorites = p.favorites.includes(name)
            ? p.favorites.filter((n) => n !== name)
            : [...p.favorites, name];
          persist();
          ui();
        };
        button.append(star);
        list.append(button);
      }
    } else if (a.space === "Build") {
      for (let name of ["Select", "Translate", "Rotate", "Scale"])
        list.append(
          btn(
            name,
            () => {
              a.tool = name;
              v.sync();
              ui();
            },
            name,
            name === a.tool,
          ),
        );
      list.append(
        el("h4", "", "Surface curve"),
        btn(
          "Draw tube",
          () => {
            a.curve = [];
            a.notify(
              "Click mesh points, then Finish tube. Radius uses the tube setting.",
            );
          },
          "Workflow",
        ),
        btn("Finish tube", a.finishTube),
        field("Radius", t, "b", [0.01, 1, 0.01, false]),
        el("h4", "", "Add primitive"),
      );
      for (let name of shapes)
        list.append(
          btn(
            name,
            () => {
              a.placing = name;
              modal(
                "Add " + name,
                field("Resolution", t, "n", [4, 128, 1]),
                field("Radius", t, "r", [0.05, 4]),
                field("Height", t, "h", [0.05, 6]),
                field("Bevel / tube", t, "b", [0.01, 1]),
                row(
                  btn("Add", () => {
                    dialog.close();
                    a.place();
                  }),
                  btn("Place on surface", () => {
                    dialog.close();
                    a.notify("Click a mesh to place the center. Esc cancels.");
                  }),
                ),
              );
              dialog.firstChild.lastChild.onclick = () => {
                a.placing = null;
                dialog.close();
              };
            },
            name,
          ),
        );
    } else if (a.space === "Topology") {
      for (let k of Object.keys(actions.Mesh))
        list.append(btn(k, actions.Mesh[k], "Topology"));
    } else {
      for (let k of [
        "Front",
        "Back",
        "Left",
        "Right",
        "Top",
        "Bottom",
        "Frame all",
        "Full viewport",
      ])
        list.append(btn(k, actions.View[k] || actions.Window[k], "Camera"));
      list.append(
        btn(
          "Turntable",
          () => {
            a.spin = !a.spin;
            ui();
          },
          "Rotate",
          a.spin,
        ),
      );
    }
    left.append(list);
  }
  function hierarchy() {
    let container = panel("Objects", "Boxes", true),
      list = el("div", "stack");
    container.append(list);
    list.classList.add("hierarchy");
    for (let d of a.doc.objects) {
      let button = btn(
        d.name,
        (e) => {
          if (
            a.d !== d ||
            a.sel.length > 1 ||
            e.shiftKey ||
            e.ctrlKey ||
            e.metaKey
          )
            a.select(d.id, e.shiftKey || e.ctrlKey || e.metaKey);
        },
        "Box",
        a.sel.includes(d.id),
      );
      button.ondblclick = actions.Object.Rename;
      if (d.parent) {
        button.style.paddingLeft = "18px";
        button.title +=
          " · Child of " +
          (a.doc.objects.find((x) => x.id === d.parent)?.name ||
            "missing parent");
      }
      if (d.group) button.style.borderLeft = "2px solid #bf9e79";
      let item = row(
        button,
        btn(
          "",
          () => a.edit("Lock", () => (d.locked = !d.locked)),
          d.locked ? "Lock" : "LockOpen",
          d.locked,
          "Toggle lock",
        ),
        btn(
          "",
          () => a.edit("Visibility", () => (d.visible = !d.visible)),
          d.visible ? "Eye" : "EyeOff",
          false,
          "Toggle visibility",
        ),
      );
      item.className += " object";
      item.draggable = true;
      item.ondragstart = (e) => e.dataTransfer.setData("text/plain", d.id);
      item.ondragover = (e) => e.preventDefault();
      item.ondrop = (e) => {
        let i = a.doc.objects.findIndex(
          (o) => o.id === e.dataTransfer.getData("text/plain"),
        );
        if (i >= 0)
          a.edit("Reorder", () => {
            let arr = a.doc.objects,
              j = arr.indexOf(d);
            arr.splice(j, 0, arr.splice(i, 1)[0]);
          });
      };
      list.append(item);
    }
    container.append(
      row(
        btn("Add", () => setSpace("Build"), "Plus"),
        btn("", actions.Object.Duplicate, "Copy", false, "Duplicate"),
        btn("", actions.Object.Delete, "Trash2", false, "Delete"),
        btn("All", all),
      ),
    );
  }
  function brushPanel() {
    let line = el("canvas", "curve");
    line.width = 440;
    line.height = 76;
    function draw() {
      let c = line.getContext("2d");
      c.clearRect(0, 0, 440, 76);
      c.beginPath();
      c.moveTo(0, 76);
      for (let x = 0; x <= 440; x++)
        c.lineTo(x, 74 - 70 * b.strength * weight(Math.abs(x - 220) / 220, b));
      c.lineTo(440, 76);
      c.fillStyle = "#99836c";
      c.fill();
      c.strokeStyle = "#efcfac";
      c.lineWidth = 2;
      c.stroke();
    }
    draw();
    let f = (label, k, opt) =>
      field(
        label,
        b,
        k,
        opt,
        (x) => {
          b[k] = x;
          draw();
        },
        true,
      );
    panel(
      a.tool + " brush",
      "Brush",
      true,
      isScraper(a.tool)
        ? el("small", "", "Cut only · Strength sets bevel depth.")
        : row(
            ...["Add", "Subtract"].map((n, i) =>
              btn(
                n,
                () => {
                  b.subtract = !!i;
                  ui();
                },
                i ? "Minus" : "Plus",
                b.subtract === !!i,
              ),
            ),
          ),
      f("Size", "size", [2, 300, 1]),
      f("Strength", "strength", [0, 1]),
      f("Hardness", "hardness", [0, 0.99]),
      f("Spacing", "spacing", [0.03, 2]),
      f("Falloff", "falloff", [
        "Smooth",
        "Sharp",
        "Linear",
        "Constant",
        "Rounded",
      ]),
      line,
    );
    panel(
      "Stroke & pressure",
      "SlidersHorizontal",
      false,
      f("Stroke", "stroke", ["Freehand", "Line", "Dots", "Stamp"]),
      f("Stabilize", "stability", [0, 0.96]),
      f("Pen strength", "pressure", [0, 3]),
      f("Pen size", "sizePressure", [0, 0.95]),
      f("Protect backfaces", "protect"),
      row(
        btn("Load alpha", () => a.image("Alpha"), "Image"),
        btn(a.alpha ? "Clear alpha" : "Default tip", () => {
          a.alpha = null;
          ui();
        }),
      ),
      row(
        btn("Save preset", preset),
        btn("Reset", () => {
          Object.assign(b, defaults);
          ui();
        }),
      ),
      ...Object.entries(p.presets).map(([n, s]) =>
        row(
          btn(n, () => {
            Object.assign(b, s.values);
            setSpace(
              paint.includes(s.tool) && s.tool !== "Mask" ? "Paint" : "Sculpt",
              s.tool,
            );
          }),
          btn(
            "",
            () => {
              delete p.presets[n];
              persist();
              ui();
            },
            "Trash2",
            false,
            "Delete preset",
          ),
        ),
      ),
    );
    panel(
      "Symmetry",
      "FlipHorizontal",
      true,
      row(
        ...["X", "Y", "Z"].map((k) =>
          btn(
            k,
            () => {
              b[k] = !b[k];
              v.sync();
              ui();
            },
            null,
            b[k],
          ),
        ),
        btn(b.local ? "Local" : "World", () => {
          b.local = !b.local;
          v.sync();
          ui();
        }),
      ),
      row(
        f("Radial", "repeat", [1, 16, 1, false]),
        f("Axis", "axis", ["X", "Y", "Z"]),
      ),
      field("Show mirror planes", b, "planes", null, (x) => {
        b.planes = x;
        v.sync();
      }),
    );
    panel(
      "Mask",
      "Layers",
      a.tool === "Mask",
      row(
        ...["Rectangle", "Lasso", "Connected"].map((k) =>
          btn(k, () => {
            a.area = k;
            a.notify(
              k === "Connected"
                ? "Click an island"
                : "Drag to mask through the object",
            );
          }),
        ),
      ),
      row(...["Invert", "Clear", "Blur"].map((k) => btn(k, () => a.mask(k)))),
      row(...["Sharpen", "Grow", "Shrink"].map((k) => btn(k, () => a.mask(k)))),
    );
  }
  function groupsPanel(d) {
    let pane = panel(
      "Face groups",
      "Layers",
      false,
      row(
        btn("From mask", () => {
          if (a.unlocked())
            a.edit("Group", () => {
              d.groups ??= [];
              d.groups.push(maskedGroup(d, "Group " + (d.groups.length + 1)));
            });
        }),
        btn("Auto islands", () => {
          if (a.unlocked())
            a.edit("Group islands", () => {
              d.groups ??= [];
              d.groups.push(...autoGroups(d));
            });
        }),
      ),
    );
    for (let group of d.groups || []) {
      let pick = btn(
        group.name,
        () => {
          if (a.unlocked()) a.edit("Mask group", () => applyGroup(d, group));
        },
        null,
        false,
        "Mask this group · double-click to rename",
      );
      pick.ondblclick = async () => {
        let name = await ask("Group name", group.name);
        if (name) a.edit("Rename group", () => (group.name = name));
      };
      pane.append(
        row(
          pick,
          btn("", () => pick.ondblclick(), "Sculpt", false, "Rename group"),
          btn("Fill", () => {
            if (a.unlocked())
              a.edit("Fill group", () => applyGroup(d, group, b.color));
          }),
          btn(
            "",
            () =>
              a.edit("Delete group", () =>
                d.groups.splice(d.groups.indexOf(group), 1),
              ),
            "Trash2",
            false,
            "Delete group",
          ),
        ),
      );
    }
  }
  function objectPanels(d) {
    groupsPanel(d);
    let l = d.layers[d.active],
      layers = panel(
        "Sculpting layers",
        "Layers",
        a.space === "Sculpt",
        row(
          btn("New", () => a.layer("New"), "Plus"),
          btn("Flatten", () => a.layer("Flatten")),
        ),
      );
    function choose(i) {
      d.active = i;
      ui();
    }
    d.layers.forEach((x, i) => {
      let button = btn(
        x.name,
        () => {
          if (i !== d.active) choose(i);
        },
        null,
        i === d.active,
      );
      button.ondblclick = async () => {
        let name = await ask("Layer name", x.name);
        if (name) a.layer("name", name);
      };
      layers.append(
        row(
          button,
          btn(
            "",
            () => {
              d.active = i;
              a.layer("visible", !x.visible);
            },
            x.visible ? "Eye" : "EyeOff",
            false,
            "Visibility",
          ),
          btn(
            "",
            () => {
              d.active = i;
              a.layer("locked", !x.locked);
            },
            x.locked ? "Lock" : "LockOpen",
            false,
            "Lock",
          ),
        ),
      );
    });
    layers.append(btn("Base mesh", () => choose(-1), "Box", d.active === -1));
    if (l)
      layers.append(
        field("Intensity", l, "factor", [-2, 2], (x) => a.layer("factor", x)),
        row(
          ...(d.active > 0
            ? ["Duplicate", "Merge down", "Delete"]
            : ["Duplicate", "Delete"]
          ).map((k) => btn(k, () => a.layer(k))),
        ),
      );
    let tr = panel(
      "Transform",
      "Translate",
      a.space === "Build",
      prefs("Local axes", "local"),
      prefs("Snap increment", "snap", [0, 10, 0.05, false]),
    );
    for (let [k, name] of [
      ["pos", "Position"],
      ["rot", "Rotation °"],
      ["scale", "Scale"],
    ]) {
      let vals = d[k].map(
        (x) => +(x * (k === "rot" ? 180 / Math.PI : 1)).toFixed(4),
      );
      tr.append(
        el("h4", "", name),
        row(
          ...vals.map((_, i) =>
            field("XYZ"[i], vals, i, [-1e5, 1e5, 0.01, false], (x) => {
              if (!d.locked)
                changeTransform(
                  a,
                  d,
                  () =>
                    (d[k][i] =
                      k === "rot"
                        ? (x * Math.PI) / 180
                        : k === "scale"
                          ? x || 0.001
                          : x),
                );
            }),
          ),
        ),
      );
    }
    tr.append(
      row(
        btn("Center origin", actions.Mesh["Center origin"]),
        btn("Apply", actions.Mesh["Apply transforms"]),
      ),
    );
    let m = (label, k, opt) =>
      field(label, d, k, opt, (x) => a.edit("Material", () => (d[k] = x)));
    let swatches = row();
    for (let [name, color, rough, metal] of [
      ["Neutral", "#bcb9b4", 0.75, 0],
      ["Terracotta", "#bb6448", 0.78, 0],
      ["Skin", "#deaa88", 0.65, 0],
      ["Wax", "#dfd1b3", 0.42, 0],
      ["Plastic", "#4d766e", 0.26, 0],
      ["Stone", "#888884", 0.92, 0],
      ["Metal", "#909aa2", 0.38, 1],
      ["Chrome", "#ededed", 0.1, 1],
      ["Bronze", "#b38455", 0.4, 0.86],
    ]) {
      let sw = btn(
        "",
        () =>
          a.edit(name, () => {
            Object.assign(d, { color, roughness: rough, metalness: metal });
            a.doc.settings.shade = "Material";
          }),
        null,
        false,
        name,
      );
      sw.style.background = color;
      swatches.append(sw);
    }
    panel(
      "Material",
      "Sphere",
      a.space === "Paint" || a.space === "Present",
      swatches,
      m("Base color", "color"),
      m("Roughness", "roughness", [0, 1]),
      m("Metallic", "metalness", [0, 1]),
      m("Opacity", "opacity", [0.01, 1]),
      m("Emission", "emissive"),
      btn("Import MatCap", () => a.image("MatCap"), "Image"),
    );
  }
  function geometryPanel() {
    if (a.space === "Topology") {
      let d = a.d;
      panel(
        "Quad Remesh",
        "Topology",
        true,
        field("Method", t, "method", ["Solid", "Surface"], (x) => {
          t.method = x;
          ui();
        }),
        field("Target quads", t, "target", [100, 80000, 100, false]),
        field("Relax passes", t, "relax", [0, 8, 1]),
        el(
          "small",
          "",
          t.method === "Solid"
            ? "Closed solids. Rebuilds the active mesh on a grid."
            : "Open or closed surfaces. Splits a simplified mesh into quads.",
        ),
        btn("Remesh active object", actions.Mesh["Quad Remesh"], "Topology"),
        el(
          "small",
          "",
          d?.q
            ? (d.q.length / 4).toLocaleString() +
                " quads · Export OBJ to keep faces."
            : "Approximate target. Transfers paint and mask.",
        ),
      );
    }
    if (a.d && topLevel(a.d) > 0) {
      let d = a.d,
        top = topLevel(d);
      panel(
        "Subdivision levels",
        "Layers",
        true,
        row(
          ...Array.from({ length: top + 1 }, (_, i) =>
            btn(String(i), () => a.switchLevel(i), null, i === d.level),
          ),
        ),
        el("small", "", "Each level keeps independent edits."),
      );
    }
    panel(
      "Geometry",
      "Topology",
      a.space === "Topology",
      field("Voxel resolution", t, "resolution", [16, 192, 1]),
      field("Smoothing", t, "smooth", [0, 10, 1]),
      btn("Remesh selection", actions.Mesh.Remesh),
      field("Keep %", t, "keep", [1, 99, 1]),
      btn("Decimate", actions.Mesh.Decimate),
    );
  }
  function paintPanel() {
    let hex = el("input");
    hex.type = "text";
    hex.value = b.color;
    hex.ariaLabel = "Hex color";
    hex.onchange = () => {
      if (/^#[0-9a-f]{6}$/i.test(hex.value)) b.color = hex.value;
      ui();
    };
    let rgb = [1, 3, 5].map((i) => parseInt(b.color.slice(i, i + 2), 16));
    let channels = row(
      ...rgb.map((val, i) =>
        field("RGB"[i], rgb, i, [0, 255, 1, false], (x) => {
          rgb[i] = Math.round(x);
          b.color =
            "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
          ui();
        }),
      ),
    );
    let sw = row();
    for (let color of [
      ...new Set([
        ...p.swatches,
        "#ffffff",
        "#302e30",
        "#b34836",
        "#d6a576",
        "#76816b",
        "#577597",
      ]),
    ].slice(0, 10)) {
      let bt = btn(
        "",
        () => {
          b.color = color;
          ui();
        },
        null,
        false,
        color,
      );
      bt.style.background = color;
      sw.append(bt);
    }
    panel(
      "Vertex color",
      "Palette",
      true,
      row(
        field("Color", b, "color", null, (x) => {
          b.color = x;
          ui();
        }),
        hex,
        btn(
          "",
          () => {
            p.swatches.unshift(b.color);
            persist();
            ui();
          },
          "Plus",
          false,
          "Save swatch",
        ),
      ),
      channels,
      sw,
      field("Ignore mask", b, "through"),
      btn("Fill object", a.fill),
    );
  }
  function lighting() {
    let s = a.doc.settings,
      f = (label, k, opts) => field(label, s, k, opts, (x) => viewChange(k, x));
    if (a.space === "Present") {
      let l = panel(
        "Studio lights",
        "Sun",
        true,
        row(
          ...Object.entries({
            Soft: [1.8, 1.4, 1.6],
            Drama: [3, 0.1, 4],
            Bright: [3, 2, 2],
          }).map(([k, x]) => btn(k, () => viewChange("lights", x))),
        ),
      );
      s.lights.forEach((_, i) =>
        l.append(
          row(
            field(["Key", "Fill", "Rim"][i], s.lights, i, [0, 7, 0.1], (x) => {
              s.lights[i] = x;
              v.sync();
              a.changed();
            }),
            field("", s.colors, i, null, (x) => {
              s.colors[i] = x;
              v.sync();
              a.changed();
            }),
          ),
        ),
      );
      l.append(
        f("Rotation", "rotation", [-3.14, 3.14]),
        f("Environment", "environment", [0, 3]),
      );
      panel(
        "Render",
        "Camera",
        true,
        row(
          field("W", out, "width", [64, 4096, 1, false]),
          field("H", out, "height", [64, 4096, 1, false]),
        ),
        f("Transparent PNG", "transparent"),
        row(
          btn("PNG", () => a.render("png"), "Download"),
          btn("JPEG", () => a.render("jpeg"), "Download"),
        ),
      );
    }
    panel(
      "Viewport",
      "Settings2",
      a.space === "Present",
      f("Background", "bg"),
      f("Field of view", "fov", [12, 100, 1]),
      f("Floor", "floor"),
      f("Grid", "grid"),
      f("World axes", "axes"),
      f("Orthographic", "ortho"),
    );
  }
  function references() {
    let refs = $("#refs");
    refs.replaceChildren();
    let r = panel(
      "Reference images",
      "Image",
      false,
      btn("Add image", () => a.image("Reference"), "Plus"),
    );
    for (let item of a.doc.refs) {
      let img = el("img");
      img.src = item.src;
      img.draggable = false;
      Object.assign(img.style, {
        left: item.x + "px",
        top: item.y + "px",
        width: item.width + "px",
        opacity: item.opacity,
        transform: "rotate(" + item.angle + "deg)",
        pointerEvents: item.locked ? "none" : "auto",
      });
      if (item.visible) refs.append(img);
      img.onpointerdown = (e) => {
        img.setPointerCapture(e.pointerId);
        img.onpointermove = (m) => {
          img.style.left = item.x + m.clientX - e.clientX + "px";
          img.style.top = item.y + m.clientY - e.clientY + "px";
        };
        img.onpointerup = (m) => {
          img.onpointermove = null;
          a.edit("Move reference", () => {
            item.x += m.clientX - e.clientX;
            item.y += m.clientY - e.clientY;
          });
        };
      };
      function prop(k, range) {
        return field(k, item, k, range, (x) => a.edit(k, () => (item[k] = x)));
      }
      r.append(
        row(
          prop("visible"),
          prop("locked"),
          btn(
            "",
            () =>
              a.edit("Delete image", () =>
                a.doc.refs.splice(a.doc.refs.indexOf(item), 1),
              ),
            "Trash2",
            false,
            "Delete reference",
          ),
        ),
        prop("width", [25, 1200, 1]),
        prop("angle", [-180, 180, 1]),
        prop("opacity", [0, 1]),
      );
    }
  }
  function status(f) {
    fps = f ?? fps;
    let o = a.doc.objects;
    $("footer").replaceChildren(
      ...[
        a.d?.name || "No selection",
        a.tool,
        o.length + " objects",
        o.reduce((n, d) => n + d.m.length, 0).toLocaleString() + " verts",
        o.reduce((n, d) => n + d.i.length / 3, 0).toLocaleString() + " tris",
        ...(a.d?.q ? [(a.d.q.length / 4).toLocaleString() + " quads"] : []),
        "Level " + (a.d?.level || 0) + " / " + (a.d ? topLevel(a.d) : 0),
        "Mirror " +
          ("XYZ"
            .split("")
            .filter((k) => b[k])
            .join("") || "off"),
        fps + " FPS",
        ...(performance.memory
          ? [Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB"]
          : []),
        a.saveState,
      ].map((x) => el("span", "", x)),
    );
  }
  function ui() {
    v.sync();
    let s = a.doc.settings;
    body.style.setProperty("--scale", p.scale);
    body.style.setProperty("--width", (p.width || 276) + "px");
    let top = $("header"),
      nav = $("nav"),
      hud = $("#hud");
    let brand = el("strong", "", "CocoaSculpt"),
      logo = el("img");
    logo.src = "./icon.svg";
    brand.prepend(logo);
    top.replaceChildren(
      brand,
      ...Object.keys(actions).map((n) =>
        btn(
          n,
          (e) => {
            let r = e.currentTarget.getBoundingClientRect();
            menu(n, r.left, r.bottom);
          },
          null,
          false,
          n,
        ),
      ),
      el("span", "file", a.doc.name + (a.dirty ? " *" : "")),
      btn("", palette, "Search", false, "Find command"),
      btn("", () => a.save(), "Save", false, "Save project"),
    );
    nav.replaceChildren(
      btn(
        "",
        () => body.classList.toggle("toolsOpen"),
        "PanelLeft",
        false,
        "Tools",
      ),
      ...["Build", "Sculpt", "Topology", "Paint", "Present"].map((k) =>
        btn(k, () => setSpace(k), k, a.space === k),
      ),
      el("span", "spacer"),
      btn("", actions.Edit.Undo, "Undo", false, "Undo"),
      btn("", actions.Edit.Redo, "Redo", false, "Redo"),
      btn(
        "",
        () => body.classList.toggle("propsOpen"),
        "PanelRight",
        false,
        "Properties",
      ),
    );
    hud.replaceChildren(
      field("", s, "shade", ["Solid", "Material", "MatCap"], (x) =>
        viewChange("shade", x),
      ),
      btn("", actions.View.Orthographic, "Box", s.ortho, "Orthographic"),
      btn("", actions.View.Grid, "Topology", s.grid, "Grid"),
      btn("", actions.View.Wireframe, "Workflow", s.wire, "Wireframe"),
      btn("", actions.View["Frame selected"], "Scan", false, "Frame selected"),
      btn(
        "",
        actions.Window["Full viewport"],
        "Maximize",
        false,
        "Full viewport",
      ),
    );
    left.replaceChildren();
    toolList();
    let scroll = right.scrollTop;
    right.replaceChildren();
    if (a.space === "Paint") paintPanel();
    if (a.space === "Topology") geometryPanel();
    hierarchy();
    if (["Sculpt", "Paint"].includes(a.space)) brushPanel();
    if (a.space === "Present") lighting();
    if (a.d) objectPanels(a.d);
    if (a.space !== "Topology") geometryPanel();
    if (a.space !== "Present") lighting();
    references();
    panel(
      "History",
      "History",
      false,
      ...a.history.undo
        .slice(-20)
        .reverse()
        .map((x) => el("div", "entry", x.label)),
    );
    right.scrollTop = scroll;
    $("#quick").replaceChildren(
      ...(["Sculpt", "Paint"].includes(a.space)
        ? [
            field("Size", b, "size", [2, 300, 1], (x) => (b.size = x), true),
            field(
              "Strength",
              b,
              "strength",
              [0, 1],
              (x) => (b.strength = x),
              true,
            ),
          ]
        : []),
    );
    status();
  }
  let grip = el("div", "grip");
  $("main").insertBefore(grip, right);
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove = (m) => {
      p.width = Math.max(235, Math.min(480, innerWidth - m.clientX));
      body.style.setProperty("--width", p.width + "px");
    };
  };
  grip.onpointerup = () => {
    grip.onpointermove = null;
    persist();
  };
  for (let side of [left, right])
    side.addEventListener("touchstart", (e) => {
      side.ontouchend = null;
      if (e.touches.length !== 1 || e.target.closest("label, input, select"))
        return;
      let x = e.touches[0].clientX;
      side.ontouchend = (m) => {
        if ((m.changedTouches[0].clientX - x) * (side === left ? -1 : 1) > 80)
          body.classList.remove(side === left ? "toolsOpen" : "propsOpen");
      };
    });
  Object.assign(a, { ui, status, welcome, menu, progress, ask });
}
