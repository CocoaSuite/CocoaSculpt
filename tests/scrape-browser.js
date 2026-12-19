import { launch } from "./browser.js";
import assert from "node:assert/strict";
const { page: p, browser } = await launch();
try {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.getByText("Start from Sphere").click();
  const box = await p.locator("#stage").boundingBox();
  await p.evaluate(() => {
    editor.start("Cube");
    editor.brush.X = false;
    editor.brush.size = 150;
    editor.v.orient([1, 0, 1]);
    editor.v.frame();
    window.initial = editor.d.p.slice();
  });
  await p.waitForTimeout(300);
  for (const tool of ["Scrape", "Trim", "Flatten", "Polish"]) {
    await p.getByRole("button", { name: tool, exact: true }).first().click();
    const x = box.x + box.width / 2 + 6,
      y = box.y + box.height / 2;
    await p.mouse.move(x, y - 142);
    await p.mouse.down();
    await p.mouse.move(x, y + 142, { steps: 10 });
    await p.mouse.up();
    const metrics = await p.evaluate(() => {
      const p = editor.d.p,
        points = [];
      let raised = 0,
        count = 0;
      for (let k = 0; k < p.length; k += 3) {
        let dx = p[k] - initial[k],
          dz = p[k + 2] - initial[k + 2];
        if (dx > 1e-6 || dz > 1e-6) raised++;
        if (dx < -0.00001 || dz < -0.00001) {
          count++;
          if (Math.abs(p[k + 1]) < 0.001) points.push([p[k], p[k + 2]]);
        }
      }
      return { raised, count, points, history: editor.history.undo.length };
    });
    console.log(tool, metrics.count, "moved,", metrics.raised, "raised");
    assert.equal(metrics.raised, 0);
    assert.equal(metrics.history, 1);
    assert(metrics.count > 0);
    assert(metrics.points.length >= 3);
    const height = metrics.points[0][0] + metrics.points[0][1];
    for (const [x, z] of metrics.points)
      assert(Math.abs(x + z - height) < 1e-5);
    if (tool === "Scrape") {
      await p.mouse.move(15, 35);
      await p.evaluate(() => editor.v.orient([1.25, 0.25, 1]));
      await p.waitForTimeout(300);
      await p.screenshot({ path: "/tmp/scraped.png" });
      await p.evaluate(() => editor.v.orient([1, 0, 1]));
    }
    await p.keyboard.press("Control+z");
    assert(
      await p.evaluate(() => editor.d.p.every((x, i) => x === initial[i])),
    );
  }
  await p.evaluate(() => {
    editor.brush.size = 58;
    editor.ui();
  });
  await p.getByRole("button", { name: "Scrape", exact: true }).click();
  await p.mouse.click(box.x + box.width / 2 + 3, box.y + box.height / 2);
  const profile = await p.evaluate(() => {
    const p = editor.d.p,
      points = [];
    for (let k = 0; k < p.length; k += 3)
      if (
        Math.abs(initial[k + 1]) < 0.001 &&
        Math.min(initial[k], initial[k + 2]) > 0.94
      )
        points.push(p[k] + p[k + 2]);
    return points;
  });
  console.log("Default-size cross section", profile);
  assert(
    profile.length === 3 && Math.max(...profile) - Math.min(...profile) < 1e-5,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
