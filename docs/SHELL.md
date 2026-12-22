# RowdyX real remote Linux shell

Real shell, Replit-style: xterm.js in the website/app Shell tab, WebSocket to
RowdyX on your Linux server, node-pty running `bash -l` in a sandbox workspace.

## Safety first

- The server **refuses to start without `ROWDYX_TOKEN`**.
- Never expose a public unauthenticated shell. Anyone with the token gets a
  real shell as the server user — treat it like an SSH key.
- Bind localhost and expose only through a Cloudflare Tunnel you control.
- Sandbox: shell starts in `ROWDYX_WORKSPACE` (default: current directory)
  with a reduced environment. It is not a container; run it as a limited user
  or in a VM/container for stronger isolation.

## Run it

```bash
npm install            # installs ws; node-pty is an optional dependency
ROWDYX_TOKEN=choose-a-long-secret ROWDYX_WORKSPACE=$HOME/projects \
  rowdyx shell-serve --port 8787
# or directly:
ROWDYX_TOKEN=choose-a-long-secret node src/shell-server.js
```

Health: `GET /health` → `{ok:true, runtime:"htch-runtime", auth:"token"}`
Shell: `WS /shell?token=…` messages `{type:"input",data}`,
`{type:"resize",cols,rows}`; server sends `{type:"output",data}`.
Resize, ping keepalive and reconnect (Connect again) are supported.

## Cloudflare Tunnel

```bash
cloudflared tunnel login
cloudflared tunnel create rowdyx
cloudflared tunnel route dns rowdyx shell.example.com
cloudflared tunnel --url http://127.0.0.1:8787 run rowdyx
```

Then in Rowdy-Website / palmAi Remote → Shell tab, enter
`https://shell.example.com` and your token, Connect shell, type `pwd`.
WebSocket upgrades pass through the tunnel as WSS.

## Test

```bash
npm test   # test/shell.test.js: token auth, refusal without token,
           # local pty pwd/echo over WebSocket, wrong-token 401
```
