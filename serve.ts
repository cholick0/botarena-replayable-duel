// Tiny static server for local viewing: node serve.ts -> http://localhost:8080 (serves game/)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "game");
const types: Record<string, string> = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
};
createServer((req, res) => {
  const path = normalize(join(root, decodeURIComponent((req.url || "/").split("?")[0])));
  const file = path === root || (existsSync(path) && statSync(path).isDirectory()) ? join(root, "index.html") : path;
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(8080, () => console.log("BotArena at http://localhost:8080"));
