import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { resolve } from "node:path";

// Real remote Linux shell for RowdyX: node-pty bash -l over WebSocket.
// SECURITY: refuses to start without ROWDYX_TOKEN. Never expose a public
// unauthenticated shell. Run behind your own Cloudflare Tunnel / HTTPS.
export function tokenOk(given, expected) {
  if (!given || !expected) return false;
  const a = Buffer.from(String(given)), b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function createShellServer(options = {}) {
  const token = options.token ?? process.env.ROWDYX_TOKEN;
  if (!token) throw new Error("ROWDYX_TOKEN is required: refusing to start an unauthenticated shell");
  const workspace = resolve(options.workspace || process.env.ROWDYX_WORKSPACE || process.cwd());
  const shell = options.shell || process.env.ROWDYX_SHELL || "bash";
  let pty, WebSocketServer;
  try { pty = await import("node-pty"); } catch { throw new Error("node-pty is not installed: run npm install (optional dependency) on the Linux server"); }
  try { ({ WebSocketServer } = await import("ws")); } catch { throw new Error("ws is not installed: run npm install"); }
  const server = http.createServer((req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "content-type,x-rowdyx-token");
    if (req.url === "/health") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ ok: true, service: "rowdyx-shell", runtime: "htch-runtime", shell, workspace, auth: "token", demo: false })); }
    res.statusCode = 404; res.end("not found");
  });
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    const given = url.searchParams.get("token") || req.headers["x-rowdyx-token"];
    if (url.pathname !== "/shell" || !tokenOk(given, token)) { socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n"); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });
  wss.on("connection", (ws) => {
    const term = pty.spawn(shell, ["-l"], { name: "xterm-256color", cols: 100, rows: 30, cwd: workspace,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, USER: process.env.USER, LANG: process.env.LANG || "C.UTF-8", TERM: "xterm-256color", ROWDYX_SANDBOX: workspace } });
    const send = (data) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: "output", data })); };
    term.onData(send);
    term.onExit(({ exitCode }) => { send("\r\n[shell exited " + exitCode + "]\r\n"); try { ws.close(); } catch {} });
    ws.on("message", (raw) => {
      try { const m = JSON.parse(String(raw));
        if (m.type === "input" && typeof m.data === "string") term.write(m.data);
        else if (m.type === "resize") term.resize(Math.max(20, Math.min(400, m.cols | 0 || 100)), Math.max(5, Math.min(200, m.rows | 0 || 30)));
        else if (m.type === "ping") send("");
      } catch { term.write(String(raw)); }
    });
    const ping = setInterval(() => { try { ws.ping(); } catch {} }, 30000);
    ws.on("close", () => { clearInterval(ping); try { term.kill(); } catch {} });
  });
  return { server, wss, workspace,
    listen(port = 8787, host = "127.0.0.1") { return new Promise((done) => server.listen(port, host, () => done(server.address()))); },
    close() { return new Promise((done) => { wss.close(); server.close(() => done()); }); } };
}
if (import.meta.url === "file://" + process.argv[1]) {
  const port = Number(process.env.PORT || 8787);
  const app = await createShellServer();
  await app.listen(port, process.env.HOST || "127.0.0.1");
  console.log("RowdyX shell (node-pty bash -l) listening on http://127.0.0.1:" + port + "  WS /shell?token=…  workspace=" + app.workspace);
  console.log("Expose only through your own Cloudflare Tunnel with the token kept secret.");
}
