const { dialog, app } = require('electron')
const { execFile } = require('child_process')
const fs = require('fs')
const path = require('path')
const { createProgressWindow, updateLog, closeProgressWindow } = require('./progressWindow')

const isDev = !app.isPackaged
const ROOT = path.join(__dirname, '..')

async function checkAndInstallDependencies() {
  if (!isDev) {
    const distHtml = path.join(ROOT, 'dist', 'index.html')
    if (!fs.existsSync(distHtml)) {
      dialog.showErrorBox('File mancanti', 'Applicazione corrotta. Reinstalla il programma.')
      app.quit()
      return false
    }
    return true
  }

  // Dev: ensure node_modules exists and is not empty
  const nmPath = path.join(ROOT, 'node_modules')
  const hasNm = fs.existsSync(nmPath) && fs.readdirSync(nmPath).length > 10
  if (hasNm) return true

  createProgressWindow()
  try {
    await runNpmInstall(ROOT)
    closeProgressWindow()
    return true
  } catch (err) {
    closeProgressWindow()
    dialog.showErrorBox(
      'Installazione dipendenze fallita',
      `npm install ha restituito un errore:\n${err.message}\n\nSuggerimento: reinstalla l'applicazione.`
    )
    app.quit()
    return false
  }
}

function runNpmInstall(cwd) {
  return new Promise((resolve, reject) => {
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    const child = execFile(npmCmd, ['install'], { cwd })
    child.stdout.on('data', d => updateLog(d.trim()))
    child.stderr.on('data', d => updateLog(d.trim()))
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`exit code ${code}`)))
  })
}

module.exports = { checkAndInstallDependencies }
