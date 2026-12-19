import { launch } from "./browser.js";
import assert from "node:assert/strict";
const { page: p, browser } = await launch();
try {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.getByText("Start from Sphere").click();
  const c = await p.context().newCDPSession(p);
  await c.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  await p.setViewportSize({ width: 1024, height: 768 });
  const box = await p.locator("#stage").boundingBox();
  const x = Math.round(box.x + box.width / 2),
    y = Math.round(box.y + box.height / 2);
  const touch = (type, ...touchPoints) =>
    c.send("Input.dispatchTouchEvent", { type, touchPoints });
  async function taps(n, u = x, v = y) {
    for (let i = 0; i < n; i++) {
      await touch("touchStart", { x: u, y: v });
      await touch("touchEnd");
    }
  }
  const state = () =>
    p.evaluate(() => [editor.history.undo.length, editor.history.redo.length]);
  await p.mouse.click(x, y);
  await p.mouse.click(x + 40, y);
  assert.deepEqual(await state(), [2, 0]);
  for (let finger of [false, true]) {
    await p.evaluate((f) => (editor.pref.finger = f), finger);
    await taps(2);
    await p.waitForTimeout(420);
    assert.deepEqual(await state(), [1, 1]);
    await taps(3);
    await p.waitForTimeout(400);
    assert.deepEqual(await state(), [2, 0]);
    console.log("PASS double and triple tap, finger sculpting " + finger);
  }
  await taps(1);
  await p.waitForTimeout(410);
  assert.deepEqual(await state(), [3, 0]);
  await touch("touchStart", { x, y });
  await touch("touchMove", { x: x + 65, y });
  await touch("touchEnd");
  assert.deepEqual(await state(), [4, 0]);
  console.log("PASS single dab and drag");
  await p.evaluate(() => (editor.pref.finger = false));
  await taps(1);
  await touch("touchStart", { x, y });
  await touch("touchCancel");
  await taps(1);
  await touch("touchStart", { x, y }, { x: x + 100, y });
  await touch("touchMove", { x: x - 30, y }, { x: x + 140, y });
  await touch("touchEnd");
  await p.waitForTimeout(410);
  assert.deepEqual(await state(), [4, 0]);
  console.log("PASS cancellation and two-finger gesture");
  for (let width of [1024, 390]) {
    await p.setViewportSize({ width, height: 768 });
    const slider = p.locator("#quick input[type=range]").first();
    let r = await slider.boundingBox();
    assert(r.height >= 30);
    const old = await slider.inputValue();
    await taps(1, Math.round(r.x + 0.75 * r.width), r.y + 4);
    assert.notEqual(await slider.inputValue(), old);
    await taps(2, Math.round(r.x + 0.3 * r.width), r.y + 25);
    await p.waitForTimeout(380);
    assert.deepEqual(await state(), [4, 0]);
    console.log("PASS slider target", width, r.height);
  }
  await p.setViewportSize({ width: 1024, height: 768 });
  await p.getByRole("button", { name: "Properties", exact: true }).click();
  const panelSlider = p.locator("#right input[type=range]:visible").first();
  await panelSlider.scrollIntoViewIfNeeded();
  const rect = await panelSlider.boundingBox();
  assert.equal(rect.height, 30);
  await touch("touchStart", { x: rect.x + 4, y: rect.y + 10 });
  await touch("touchMove", { x: rect.x + 110, y: rect.y + 10 });
  await touch("touchEnd");
  assert(await panelSlider.isVisible());
  console.log("PASS properties slider stays open after dragging");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
