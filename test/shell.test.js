import test from "node:test";
import assert from "node:assert/strict";
import { tokenOk, createShellServer } from "../src/shell-server.js";

test("token auth is exact", () => {
  assert.equal(tokenOk("secret", "secret"), true);
  assert.equal(tokenOk("wrong", "secret"), false);
  assert.equal(tokenOk("", "secret"), false);
});
test("refuses unauthenticated shell", async () => {
  await assert.rejects(() => createShellServer({ token: "" }), /ROWDYX_TOKEN/);
});
test("local pty pwd/echo over WebSocket", async (t) => {
  let app;
  try { app = await createShellServer({ token: "test-token", workspace: process.cwd() }); }
  catch (e) { t.skip("node-pty/ws unavailable: " + e.message); return; }
  const addr = await app.listen(0, "127.0.0.1");
  const { default: WebSocket } = await import("ws");
  const out = await new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + addr.port + "/shell?token=test-token");
    let buf = ""; const timer = setTimeout(() => reject(new Error("timeout: " + buf)), 8000);
    ws.on("open", () => { ws.send(JSON.stringify({ type: "resize", cols: 100, rows: 30 }));
      ws.send(JSON.stringify({ type: "input", data: "pwd; echo rowdyx-pty-ok\r" })); });
    ws.on("message", (m) => { try { buf += JSON.parse(String(m)).data || ""; } catch { buf += String(m); }
      if (buf.includes("rowdyx-pty-ok")) { clearTimeout(timer); ws.close(); resolve(buf); } });
    ws.on("error", reject);
  });
  assert.match(out, /rowdyx-pty-ok/);
  await app.close();
});
test("wrong token is rejected", async (t) => {
  let app;
  try { app = await createShellServer({ token: "test-token" }); }
  catch (e) { t.skip("node-pty/ws unavailable: " + e.message); return; }
  const addr = await app.listen(0, "127.0.0.1");
  const { default: WebSocket } = await import("ws");
  const status = await new Promise((resolve) => {
    const ws = new WebSocket("ws://127.0.0.1:" + addr.port + "/shell?token=wrong");
    ws.on("error", (e) => resolve(String(e.message)));
    ws.on("open", () => resolve("open"));
  });
  assert.match(status, /401|Unexpected/);
  await app.close();
});
