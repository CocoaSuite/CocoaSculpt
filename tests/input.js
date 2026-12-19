import { launch } from "./browser.js";
import assert from "node:assert/strict";
let { page: p, browser } = await launch();
try {
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.getByText("Start from Sphere").click();
  let c = await p.context().newCDPSession(p);
  let box = await p.locator("#stage").boundingBox(),
    x = Math.round(box.x + box.width / 2),
    y = Math.round(box.y + box.height / 2);
  let run = (fn) => p.evaluate(fn);
  async function pen(type, u, force) {
    await c.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      x: u,
      y,
      force,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  }
  let tool = await p
    .locator("#left")
    .getByText("Clay", { exact: true })
    .boundingBox();
  let old = y;
  y = Math.round(tool.y + tool.height / 2);
  for (let type of ["mousePressed", "mouseReleased"])
    await pen(type, Math.round(tool.x + tool.width / 2), 0.5);
  assert.equal(await run(() => editor.tool), "Clay");
  y = old;
  await pen("mousePressed", x, 0.3);
  await pen("mouseMoved", x + 170, 0.7);
  await run(() => {
    window.dispatchEvent(new Event("blur"));
  });
  await pen("mouseReleased", x + 170, 0);
  assert(
    await run(
      () =>
        !editor.busy &&
        editor.history.undo.length === 1 &&
        editor.v.controls.enabled,
    ),
  );
  console.log("PASS synthetic pen tool selection, rapid stroke, interruption");
  await c.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  let start = await run(() => editor.v.camera.position.toArray());
  for (let [type, u] of [
    ["touchStart", x],
    ["touchMove", x + 80],
    ["touchEnd", x + 80],
  ])
    await c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: u, y }],
    });
  assert.notDeepEqual(
    await run(() => editor.v.camera.position.toArray()),
    start,
  );
  assert.equal(await run(() => editor.history.undo.length), 1);
  console.log("PASS touch orbit without deformation");
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, 220);
  let hash = () =>
    run(() => editor.d.p.reduce((s, v, i) => s + v * (i % 33), 0));
  let before = await hash();
  await p.mouse.click(x, y);
  assert.notEqual(await hash(), before);
  console.log("PASS sculpt after zoom");
  await p.locator("nav").getByText("Build").click();
  let pos = await run(() => editor.d.pos);
  await run(() => {
    editor.v.orient([0, 0, 1]);
    editor.v.frame();
  });
  await p.waitForTimeout(300);
  await p.mouse.move(x + 64, y);
  await p.mouse.down();
  await p.mouse.move(x + 128, y, { steps: 3 });
  await p.mouse.up();
  assert.notDeepEqual(await run(() => editor.d.pos), pos);
  console.log("PASS actual translate gizmo");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
