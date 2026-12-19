import { launch } from "./browser.js";
import assert from "node:assert/strict";
let { page: p, browser } = await launch();
try {
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Trial" : undefined));
  let click = async (text) =>
    p.getByRole("button", { name: text, exact: true }).first().click();
  let run = (fn) => p.evaluate(fn);
  await click("Start from Sphere");
  let box = await p.locator("#stage").boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  async function stroke(offset = 46, len = 50) {
    await p.mouse.move(x + offset, y);
    await p.mouse.down();
    await p.mouse.move(x + offset + len, y - 30, { steps: 3 });
    await p.mouse.up();
  }
  let hash = () =>
    run(() => editor.d.p.reduce((s, x, i) => s + x * (i % 47), 0));
  let base = await hash();
  await stroke();
  let first = await hash();
  assert.notEqual(first, base);
  assert(
    await run(() => {
      let { p } = editor.d;
      return [-1, 1].every((sign) =>
        p.some(
          (x, i) =>
            i % 3 === 0 &&
            x * sign > 0.1 &&
            Math.hypot(x, p[i + 1], p[i + 2]) > 1.005,
        ),
      );
    }),
  );
  await click("Inflate");
  await stroke();
  let second = await hash();
  assert.notEqual(first, second);
  await click("Smooth");
  await stroke();
  let third = await hash();
  assert.notEqual(third, second);
  await click("Undo");
  assert.equal(await hash(), second);
  await click("Undo");
  assert.equal(await hash(), first);
  await click("Redo");
  await click("Redo");
  assert.equal(await hash(), third);
  console.log("PASS mirrored deformation, smooth, two undo/redo");
  await click("Mask");
  await stroke();
  await stroke();
  await run(() => {
    let d = editor.d;
    window.protectedPoints = d.m.flatMap
      ? []
      : Array.from(d.m, (m, i) => (m === 1 ? i : -1)).filter((i) => i >= 0);
    window.positions = d.p.slice();
  });
  await click("Draw");
  await stroke();
  assert(
    await run(
      () =>
        protectedPoints.length > 0 &&
        protectedPoints.every((i) =>
          [0, 1, 2].every(
            (j) => positions[i * 3 + j] === editor.d.p[i * 3 + j],
          ),
        ),
    ),
  );
  console.log("PASS mask protection");
  await click("Build");
  await click("Sphere");
  await p.locator("dialog").getByText("Add", { exact: true }).click();
  assert.equal(await run(() => editor.doc.objects.length), 2);
  await run(() => {
    editor.edit("Scale", () => {
      editor.d.scale = [1.2, 1, 0.85];
      editor.d.pos = [0.75, 0, 0.9];
    });
    editor.v.frame();
  });
  await p.locator("nav").getByText("Sculpt").click();
  let before = await hash();
  await stroke(0);
  assert.notEqual(await hash(), before);
  await p.keyboard.press("Delete");
  assert.equal(await run(() => editor.doc.objects.length), 1);
  await click("Undo");
  await p.keyboard.press("Control+a");
  await click("Topology");
  await click("Remesh");
  await p.waitForFunction(
    () => !editor.busy && editor.doc.objects.length === 1,
  );
  assert(await run(() => editor.d.i.length > 1000));
  console.log("PASS transformed sculpt, deletion, worker remesh");
  await click("Paint");
  await stroke();
  assert(await run(() => editor.d.c.some((x) => x < 0.99)));
  await p.locator("nav").getByText("Sculpt").click();
  await click("New");
  await stroke();
  assert(await run(() => editor.d.layers[0].delta.some((x) => x !== 0)));
  let edited = await hash();
  async function download(fn) {
    let wait = p.waitForEvent("download");
    await fn();
    let d = await wait;
    let path = "/tmp/" + d.suggestedFilename();
    await d.saveAs(path);
    return path;
  }
  let path = await download(async () => {
    await p.keyboard.press("Control+s");
    await p.locator("dialog input").fill("Trial");
    await click("OK");
  });
  await run(() => editor.start("Sphere"));
  async function upload(command, path) {
    let wait = p.waitForEvent("filechooser");
    await click("File");
    await p.locator("#pop").getByText(command, { exact: true }).click();
    await (await wait).setFiles(path);
  }
  await upload("Open Project", path);
  await p.waitForFunction(() => editor.doc.name === "Trial");
  assert.equal(await hash(), edited);
  assert(
    await run(
      () =>
        editor.d.layers[0].delta.some((x) => x !== 0) &&
        editor.d.c.some((x) => x < 0.99),
    ),
  );
  console.log("PASS project save/reopen, layer, colors");
  for (let format of ["GLB", "OBJ", "STL", "PLY", "GLTF"]) {
    await click("File");
    await p.locator("#pop").getByText("Export Model").click();
    await p.locator("dialog select").first().selectOption(format);
    await p.locator("dialog select").nth(1).selectOption("Selected");
    let path = await download(() => click("Export"));
    let count = await run(() => editor.doc.objects.length);
    await upload("Import Model", path);
    await p.waitForFunction((n) => editor.doc.objects.length > n, count);
    console.log("PASS " + format + " reload");
  }
  await p.waitForFunction(() => editor.saveState === "Auto-saved");
  let saved = await run(() => editor.doc.objects.map((d) => d.i.length));
  await run(() => {
    editor.start("Sphere");
    return editor.recover();
  });
  assert.deepEqual(
    await run(() => editor.doc.objects.map((d) => d.i.length)),
    saved,
  );
  assert.equal(await run(() => editor.doc.objects.length), 6);
  console.log("PASS autosave recovery");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
