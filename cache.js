import { readdirSync, writeFileSync } from "node:fs";
let paths = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && x.name !== "sw.js")
  .map(
    (x) =>
      "./" +
      x.parentPath.slice(5).replaceAll("\\", "/") +
      (x.parentPath === "dist" ? "" : "/") +
      x.name,
  );
writeFileSync(
  "dist/sw.js",
  `
const prefix='cocoasculpt-'+self.registration.scope+'-',key=prefix+'${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(${JSON.stringify(paths)})))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(x=>x.startsWith(prefix)&&x!==key).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(async c=>await c.match(e.request.mode==='navigate'?'./index.html':e.request.url,{ignoreVary:true})||fetch(e.request)))}
`,
);
