const { BrowserWindow } = require('electron')

let win = null

const HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:system-ui,sans-serif;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;padding:28px;gap:14px;-webkit-app-region:drag}
.logo{width:44px;height:44px;background:#4f46e5;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:22px;flex-shrink:0}
.title{font-size:13px;font-weight:600;color:#111827}
.sub{font-size:11px;color:#6b7280;text-align:center}
.bar-wrap{width:100%;height:5px;background:#e5e7eb;border-radius:3px;overflow:hidden}
.bar{height:100%;background:#4f46e5;border-radius:3px;animation:ind 1.4s ease-in-out infinite}
@keyframes ind{0%{transform:translateX(-100%) scaleX(.4)}50%{transform:translateX(60%) scaleX(.8)}100%{transform:translateX(200%) scaleX(.4)}}
.log{font-size:9px;color:#9ca3af;font-family:monospace;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style></head>
<body>
<div class="logo">T</div>
<div class="title">Gestione Turni</div>
<div class="sub">Installazione dipendenze in corso...</div>
<div class="bar-wrap"><div class="bar"></div></div>
<div class="log" id="log">Avvio npm install...</div>
</body></html>`

function createProgressWindow() {
  win = new BrowserWindow({
    width: 400, height: 220,
    frame: false, resizable: false, center: true, alwaysOnTop: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  })
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(HTML))
  return win
}

function updateLog(line) {
  if (!win || win.isDestroyed()) return
  const safe = String(line).replace(/'/g, "\\'").slice(0, 90)
  win.webContents.executeJavaScript(
    `document.getElementById('log') && (document.getElementById('log').textContent='${safe}')`
  ).catch(() => {})
}

function closeProgressWindow() {
  if (win && !win.isDestroyed()) win.close()
  win = null
}

module.exports = { createProgressWindow, updateLog, closeProgressWindow }
