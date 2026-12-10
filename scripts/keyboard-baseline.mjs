import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const chromePath = [
  path.join(process.env.PROGRAMFILES || '', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
].find((candidate) => fs.existsSync(candidate));

if (!chromePath) {
  console.error('NOT RUN: Chrome/Edge executable was not found.');
  process.exit(2);
}

const port = await new Promise((resolve, reject) => {
  const socket = net.createServer();
  socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => {
    const selected = socket.address().port;
    socket.close(() => resolve(selected));
  });
});
const server = spawn(process.execPath, ['dev-server.mjs'], {
  cwd: path.resolve(import.meta.dirname, '..'),
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore',
});
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kiem-roi-baseline-'));
let browser;
let ws;

try {
  for (let attempt = 0; attempt < 60; attempt++) {
    const ready = await new Promise((resolve) => {
      http.get(`http://127.0.0.1:${port}/`, (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      }).on('error', () => resolve(false));
    });
    if (ready) break;
    if (attempt === 59) throw new Error('Development server did not start.');
    await sleep(100);
  }

  browser = spawn(chromePath, [
    '--headless=new', '--no-first-run', '--disable-extensions', '--disable-gpu',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    `http://127.0.0.1:${port}/`,
  ], { stdio: 'ignore' });

  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let attempt = 0; attempt < 100 && !fs.existsSync(portFile); attempt++) await sleep(100);
  if (!fs.existsSync(portFile)) throw new Error('Browser debugging endpoint did not start.');
  const browserPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
  let page;
  for (let attempt = 0; attempt < 60 && !page; attempt++) {
    const targets = await fetch(`http://127.0.0.1:${browserPort}/json`).then((response) => response.json());
    page = targets.find((target) => target.type === 'page' && target.url.includes(`:${port}/`));
    if (!page) await sleep(100);
  }
  if (!page) throw new Error('Game page was not found in browser.');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
  let callId = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++callId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };

  await send('Page.enable');
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate("document.getElementById('stage-wrapper')?.style.getPropertyValue('--camera-height') || ''")) break;
    if (attempt === 99) throw new Error('Game script did not initialize.');
    await sleep(100);
  }
  await evaluate("document.getElementById('btn-guide-keyboard').click()");

  const samples = [];
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(3000);
    const sample = JSON.parse(await evaluate(`JSON.stringify({
      viewport: [innerWidth, innerHeight],
      scrollWidth: document.documentElement.scrollWidth,
      renderFps: document.getElementById('dbg-fps').textContent,
      p95Frame: document.getElementById('dbg-frame-p95').textContent,
      trackingFps: document.getElementById('dbg-tracking-fps').textContent,
      inferenceMs: document.getElementById('dbg-inference-ms').textContent,
      hands: document.getElementById('dbg-hands').textContent,
      cameraHeight: document.getElementById('webcam').getBoundingClientRect().height,
      modeSelected: document.getElementById('camera-overlay').classList.contains('hidden'),
      browser: navigator.userAgent
    })`));
    samples.push(sample);
  }
  console.log(JSON.stringify({ kind: 'HEADLESS_KEYBOARD_ONLY', samples }, null, 2));
  if (samples.some((sample) =>
    !sample.modeSelected || sample.scrollWidth > sample.viewport[0] ||
    sample.renderFps === '--' || sample.p95Frame === '--' || sample.trackingFps !== '--'
  )) process.exitCode = 1;
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  ws?.close();
  browser?.kill();
  server.kill();
  const tempRoot = path.resolve(os.tmpdir()) + path.sep;
  const resolvedProfile = path.resolve(profile);
  if (resolvedProfile.startsWith(tempRoot)) {
    try { fs.rmSync(resolvedProfile, { recursive: true, force: true }); } catch { /* Browser may still be exiting. */ }
  }
  process.exit(process.exitCode ?? 0);
}
