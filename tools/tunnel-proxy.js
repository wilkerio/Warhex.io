// Single-port entry for tunnels (ngrok, cloudflared...): serves the client and forwards the
// game websocket to the local game server, so one public URL is enough for testers.
//   node tools/tunnel-proxy.js            -> listens on :8088
// Env: PROXY_PORT (8088), CLIENT_PORT (3000), GAME_PORT (9090)
const http = require("http");
const net = require("net");

const PORT = Number(process.env.PROXY_PORT || 8088);
const CLIENT_PORT = Number(process.env.CLIENT_PORT || 3000);
const GAME_PORT = Number(process.env.GAME_PORT || 9090);
const isGame = (url) => url === "/ws" || url.startsWith("/ws?") || url === "/ping" || url === "/playercount";

function inject(host, proto) {
  const wsScheme = proto === "https" ? "wss" : "ws";
  return `<script>window.__WARHEX_WS_URL__=${JSON.stringify(`${wsScheme}://${host}/ws`)};</script>`;
}

const server = http.createServer((req, res) => {
  const game = isGame(req.url);
  const headers = { ...req.headers };
  headers.host = `127.0.0.1:${game ? GAME_PORT : CLIENT_PORT}`;
  if (game) headers.origin = `http://127.0.0.1:${CLIENT_PORT}`;
  delete headers["accept-encoding"];
  const path = game ? req.url.replace(/^\/ws/, "") || "/" : req.url;
  const up = http.request({ host: "127.0.0.1", port: game ? GAME_PORT : CLIENT_PORT, path, method: req.method, headers }, (r) => {
    const isHtml = !game && /text\/html/.test(r.headers["content-type"] || "");
    if (!isHtml) {
      res.writeHead(r.statusCode, r.headers);
      return r.pipe(res);
    }
    const chunks = [];
    r.on("data", (c) => chunks.push(c));
    r.on("end", () => {
      const proto = req.headers["x-forwarded-proto"] || "http";
      const tag = inject(req.headers.host, proto);
      let body = Buffer.concat(chunks).toString("utf8");
      body = /<head[^>]*>/i.test(body) ? body.replace(/<head[^>]*>/i, (m) => m + tag) : tag + body;
      const h = { ...r.headers, "content-length": Buffer.byteLength(body) };
      res.writeHead(r.statusCode, h);
      res.end(body);
    });
  });
  up.on("error", () => { res.writeHead(502); res.end("bad gateway"); });
  req.pipe(up);
});

server.on("upgrade", (req, socket, head) => {
  const target = net.connect(GAME_PORT, "127.0.0.1", () => {
    const path = req.url.replace(/^\/ws/, "") || "/";
    const headers = { ...req.headers, host: `127.0.0.1:${GAME_PORT}`, origin: `http://127.0.0.1:${CLIENT_PORT}` };
    let raw = `${req.method} ${path} HTTP/1.1\r\n`;
    for (const [k, v] of Object.entries(headers)) raw += `${k}: ${v}\r\n`;
    target.write(raw + "\r\n");
    if (head && head.length) target.write(head);
    socket.pipe(target).pipe(socket);
  });
  target.on("error", () => socket.destroy());
  socket.on("error", () => target.destroy());
});

server.listen(PORT, "127.0.0.1", () => console.log(`tunnel proxy on http://127.0.0.1:${PORT} (client :${CLIENT_PORT}, game :${GAME_PORT})`));
