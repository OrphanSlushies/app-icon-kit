// App Icon Kit — running PowerShell from the app.
const { spawn } = require('child_process');

const psStr = (s) => "'" + String(s).replace(/'/g, "''") + "'";
// Run a PowerShell script; the last "@@R json" line is the result.
function runPs(script) {
  const prelude = "$ProgressPreference='SilentlyContinue';$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8;\n";
  const encoded = Buffer.from(prelude + script, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    let out = '', err = '';
    ps.stdout.setEncoding('utf8');
    ps.stdout.on('data', (d) => (out += d));
    ps.stderr.on('data', (d) => (err += d));
    ps.on('error', reject);
    ps.on('close', (code) => {
      const line = out.split(/\r?\n/).reverse().find((l) => l.startsWith('@@R '));
      if (line) { try { return resolve(JSON.parse(line.slice(4))); } catch (e) { return reject(new Error('Bad result from PowerShell: ' + e.message)); } }
      reject(new Error((err || out || 'PowerShell exited with code ' + code).trim().split(/\r?\n/).slice(0, 6).join('\n')));
    });
  });
}

module.exports = { runPs, psStr };
