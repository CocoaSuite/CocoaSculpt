import { launch } from "./browser.js";
const { page: p, browser } = await launch(5193);
try {
  await p.getByText("Start from Base Mesh").click();
  await p.evaluate(() => navigator.serviceWorker.ready);
  for (let [width, height, name] of [
    [1920, 1080, "Desktop"],
    [1366, 768, "Laptop"],
    [1024, 768, "Tablet"],
  ]) {
    await p.setViewportSize({ width, height });
    if (name === "Tablet")
      await p.getByRole("button", { name: "Tools", exact: true }).click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: "screenshots/CocoaSculpt-" + name + ".png" });
  }
  p.on("requestfailed",r=>console.log("failed",r.url(),r.failure()));await p.waitForFunction(()=>navigator.serviceWorker.controller!==null)
  await p.context().setOffline(true);
  await p.reload();
  await p.getByText("Find brush").count();
  await p.waitForFunction(() =>
    document.querySelector("footer").textContent.includes("25,920"),
  );
  console.log("PASS offline production reload");
  await p.context().setOffline(false);
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.goto("file://" + process.cwd() + "/CocoaSculpt.html");
  await p.getByText("Start from Sphere").click();
  await p.locator("nav").getByText("Topology").click();
  await p.locator("#left").getByText("Subdivide simple").click();
  await p.waitForFunction(() =>
    document.querySelector("footer").textContent.includes("103,680"),
  );
  console.log("PASS local HTML worker");
} finally {
  await browser.close();
}
