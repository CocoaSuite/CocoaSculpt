import { readFileSync, writeFileSync } from "node:fs";
let read = (f) => readFileSync("dist/" + f, "utf8");
let html = read("index.html")
  .replace(/<link rel="manifest"[^>]+>/, "")
  .replace(
    /<link rel="stylesheet"[^>]+href="([^"]+)">/,
    (_, file) => "<style>" + read(file) + "</style>",
  )
  .replace(/<script type="module"[^>]+src="([^"]+)"><\/script>/, (_, file) => {
    let js = read(file)
      .replaceAll('type:"module"', 'type:"classic"')
      .replace(
        /new URL\("(worker-[^"]+\.js)",import.meta.url\).href/g,
        (_, name) =>
          'URL.createObjectURL(new Blob([atob("' +
          Buffer.from(read("assets/" + name)).toString("base64") +
          '")],{type:"application/javascript"}))',
      );
    return (
      '<script type="module">' +
      js.replaceAll("</script", "<\\/script") +
      "</script>"
    );
  })
  .replaceAll(
    "./icon.svg",
    "data:image/svg+xml;base64," +
      Buffer.from(read("icon.svg")).toString("base64"),
  );
writeFileSync(
  "CocoaSculpt.html",
  html + "\n<!-- " + read("THIRD_PARTY.txt").replaceAll("--", "–") + " -->",
);
