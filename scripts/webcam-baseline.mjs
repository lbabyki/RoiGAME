import { spawn, spawnSync } from 'node:child_process';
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kiem-roi-webcam-baseline-'));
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
    '--headless=new', '--no-first-run', '--disable-extensions',
    '--use-fake-ui-for-media-stream',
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
  const cameraErrors = [];
  const workerIssues = [];
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'warning' &&
      String(message.params.args?.[0]?.value ?? '').startsWith('Hand worker')) {
      workerIssues.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error' &&
      message.params.args?.[0]?.value === 'Camera start failed:') {
      cameraErrors.push(message.params.args?.[1]?.description ?? 'Unknown camera error');
    }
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
  await send('Runtime.enable');
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate("document.getElementById('stage-wrapper')?.style.getPropertyValue('--camera-height') || ''")) break;
    if (attempt === 99) throw new Error('Game script did not initialize.');
    await sleep(100);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.getElementById('btn-guide-camera').click()");
  let cameraReady = false;
  let cameraMessage = '';
  for (let attempt = 0; attempt < 80; attempt++) {
    const state = JSON.parse(await evaluate(`JSON.stringify({
      active: document.getElementById('webcam').classList.contains('active'),
      message: document.getElementById('camera-status-msg').textContent
    })`));
    cameraMessage = state.message;
    if (state.active) { cameraReady = true; break; }
    if (state.message.includes('Không mở được Webcam')) break;
    await sleep(500);
  }
  const samples = [];
  if (cameraReady) {
    for (let i = 0; i < 5; i++) {
      await sleep(3000);
      samples.push(JSON.parse(await evaluate(`JSON.stringify((() => {
        const video = document.getElementById('webcam');
        const settings = video.srcObject?.getVideoTracks()?.[0]?.getSettings() ?? {};
        return {
          viewport: [innerWidth, innerHeight],
          cameraResolution: [settings.width ?? null, settings.height ?? null],
          cameraFrameRate: settings.frameRate ?? null,
          videoReadyState: video.readyState,
          renderFps: document.getElementById('dbg-fps').textContent,
          p95Frame: document.getElementById('dbg-frame-p95').textContent,
          trackingFps: document.getElementById('dbg-tracking-fps').textContent,
          trackingBackend: document.getElementById('dbg-tracking-fps').dataset.backend ?? null,
          inferenceMs: document.getElementById('dbg-inference-ms').textContent,
          hands: document.getElementById('dbg-hands').textContent,
          browser: navigator.userAgent
        };
      })())`)));
    }
  }
  const status = cameraReady ? 'CAMERA_OPENED' : 'CAMERA_NOT_OPENED';
  console.log(JSON.stringify({ kind: 'HEADLESS_REAL_WEBCAM_METADATA_ONLY', status, cameraMessage, cameraErrors, workerIssues, samples }, null, 2));
  const steady = samples.slice(-2);
  if (!cameraReady || steady.length < 2 || steady.some((sample) =>
    sample.videoReadyState < 2 || sample.renderFps === '--' || Number(sample.trackingFps) <= 0 ||
    (process.argv.includes('--expect-worker') && sample.trackingBackend !== 'worker'))) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  ws?.close();
  if (browser?.pid && process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  } else browser?.kill();
  server.kill();
  const tempRoot = path.resolve(os.tmpdir()) + path.sep;
  const resolvedProfile = path.resolve(profile);
  if (resolvedProfile.startsWith(tempRoot)) {
    try { fs.rmSync(resolvedProfile, { recursive: true, force: true }); } catch { /* Browser may still be exiting. */ }
  }
  process.exit(process.exitCode ?? 0);
}
