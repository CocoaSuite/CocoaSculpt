import { launch } from "./browser.js";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
let { page: p, browser } = await launch();
try {
  let messages = [];
  p.on("dialog", async (d) => {
    messages.push(d.message());
    await d.accept();
  });
  await p.getByText("Start from Sphere").click();
  for (let [name, buffer] of [
    ["bad.obj", Buffer.from("o Empty\n")],
    [
      "future.cocoasculpt",
      Buffer.from(zipSync({ "manifest.json": strToU8('{"version":27}') })),
    ],
  ]) {
    let promise = p.waitForEvent("filechooser");
    await p.evaluate(
      (project) => (project ? editor.open() : editor.import()),
      name.endsWith("cocoasculpt"),
    );
    await (
      await promise
    ).setFiles({ name, mimeType: "application/octet-stream", buffer });
    await p.waitForTimeout(350);
  }
  assert.ok(
    messages.some((x) => x.includes("No triangle meshes")) &&
      messages.some((x) => x.includes("Unsupported CocoaSculpt")),
  );
  assert.equal(await p.evaluate(() => editor.d.i.length), 77760);
  await p.evaluate(() => {
    for (let i = 0; i < 4; i++) editor.start("Sphere");
  });
  assert.equal(await p.evaluate(() => editor.doc.objects.length), 1);
  console.log("PASS invalid OBJ, future project version, repeated new project");
  let download = p.waitForEvent("download");
  await p.evaluate(() => {
    editor.output.width = 512;
    editor.output.height = 512;
    editor.render("png");
  });
  let f = await download;
  assert.ok(f.suggestedFilename().endsWith(".png"));
  console.log("PASS PNG download");
} finally {
  await browser.close();
}
