import { launch } from "./browser.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { page: p, browser } = await launch();
try {
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Start from Sphere");
  await click("Topology");
  await click("Remesh active object");
  await p.waitForFunction(() => editor.d.q && editor.v.active().cage?.visible);
  let count = await p.evaluate(() => editor.d.q.length / 4);
  console.log("Quad count", count);
  await p.screenshot({ path: "/tmp/CocoaSculpt-Quads.png" });
  await click("Undo");
  assert(await p.evaluate(() => !editor.d.q));
  await click("Redo");
  assert.equal(await p.evaluate(() => editor.d.q.length / 4), count);
  await p.locator("nav").getByText("Sculpt").click();
  let box = await p.locator("#stage").boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(
    await p.evaluate(() => editor.history.undo.at(-1).label),
    "Draw",
  );
  await click("File");
  await p.locator("#pop").getByText("Export Model").click();
  await p.locator("dialog select").first().selectOption("OBJ");
  let wait = p.waitForEvent("download");
  await click("Export");
  let lines = readFileSync(await (await wait).path(), "utf8")
    .split("\n")
    .filter((l) => l.startsWith("f "));
  assert.equal(lines.length, count);
  assert(lines.every((l) => l.trim().split(/\s+/).length === 5));
  await click("Topology");
  await click("Subdivide smooth");
  await p.waitForFunction((n) => editor.d.q.length === n * 16, count);
  assert.deepEqual(errors, []);
  console.log(
    "PASS worker quad remesh, wire overlay, undo/redo, sculpt, OBJ and subdivision",
  );
} finally {
  await browser.close();
}
