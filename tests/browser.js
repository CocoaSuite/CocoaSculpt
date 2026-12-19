import serverChrome from "@sparticuz/chromium";
import { chromium } from "playwright-core";
export async function launch(port = 5192) {
  let browser = await chromium.launch({
    executablePath: process.env.CHROME || (await serverChrome.executablePath()),
    args: [
      "--no-sandbox",
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
    ],
  });
  let page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on("pageerror", (e) => console.log("ERROR", e.stack));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text());
  });
  page.setDefaultTimeout(18000);
  await page.goto("http://127.0.0.1:" + port);
  return { page, browser };
}
