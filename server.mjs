import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { handleApiRequest } from "./server/api-server.mjs";

const port = Number(process.env.SITE_PORT || 5173);
const root = resolve("dist");

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function getFilePath(url) {
  const requestedPath = decodeURIComponent(new URL(url, `http://127.0.0.1:${port}`).pathname);
  const safePath = normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(root, safePath);

  if (!filePath.startsWith(root)) {
    return join(root, "index.html");
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    return filePath;
  }

  return join(root, "index.html");
}

createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${port}`);

  if (url.pathname.startsWith("/api/")) {
    await handleApiRequest(request, response);
    return;
  }

  const filePath = getFilePath(request.url || "/");
  const extension = extname(filePath);

  response.writeHead(200, {
    "Content-Type": contentTypes[extension] || "application/octet-stream",
  });

  createReadStream(filePath).pipe(response);
}).listen(port, "0.0.0.0", () => {
  console.log(`CAOS loja + API: http://127.0.0.1:${port}/`);
  console.log(`No celular, use o IPv4 do seu Wi-Fi: http://SEU-IP:${port}/shop`);
});

process.on("uncaughtException", (error) => {
  console.error("Erro nao tratado no servidor:", error);
});

process.on("unhandledRejection", (error) => {
  console.error("Promise rejeitada no servidor:", error);
});
