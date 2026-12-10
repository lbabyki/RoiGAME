import { CombatArena } from './arena.js';
import { CombatAudio } from './audio.js';
import { PuppetDuelist, type DirectPuppetInput } from './fighter.js';
import { TwoHandPuppetTracker } from './handTracker.js';
import { fromDirectInput, toDirectInput, TrackingGate } from './inputContract.js';
import type { AiDifficulty, TuningConfig, TwoHandPuppetFrame, Vec2 } from './types.js';

// --- DOM ---
const video = document.getElementById('webcam') as HTMLVideoElement;
const canvas = document.getElementById('main-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: true })!;
const stageWrapper = document.getElementById('stage-wrapper') as HTMLDivElement;

const cameraOverlay = document.getElementById('camera-overlay') as HTMLDivElement;
const cameraStatusMsg = document.getElementById('camera-status-msg') as HTMLDivElement;
const cameraDot = document.getElementById('camera-dot') as HTMLSpanElement;
const trackingPause = document.getElementById('tracking-pause') as HTMLDivElement;

const btnRematch = document.getElementById('btn-rematch') as HTMLButtonElement;
const btnCamera = document.getElementById('btn-camera') as HTMLButtonElement;
const btnStartCamera = document.getElementById('btn-start-camera') as HTMLButtonElement;
const btnKeyboardMode = document.getElementById('btn-keyboard-mode') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
const btnTuning = document.getElementById('btn-tuning') as HTMLButtonElement;
const btnCloseTuning = document.getElementById('btn-close-tuning') as HTMLButtonElement;
const tuningPanel = document.getElementById('tuning-panel') as HTMLElement;
const controlsDialog = document.getElementById('controls-dialog') as HTMLDialogElement;
const btnHelp = document.getElementById('btn-help') as HTMLButtonElement;
const btnCloseHelp = document.getElementById('btn-close-help') as HTMLButtonElement;
const btnGuideCamera = document.getElementById('btn-guide-camera') as HTMLButtonElement;
const btnGuideKeyboard = document.getElementById('btn-guide-keyboard') as HTMLButtonElement;

const selAi = document.getElementById('sel-ai') as HTMLSelectElement;
const valAi = document.getElementById('val-ai') as HTMLElement;
const inpSwing = document.getElementById('inp-swing') as HTMLInputElement;
const valSwing = document.getElementById('val-swing') as HTMLElement;
const inpSmoothing = document.getElementById('inp-smoothing') as HTMLInputElement;
const valSmoothing = document.getElementById('val-smoothing') as HTMLElement;
const chkSkeleton = document.getElementById('chk-skeleton') as HTMLInputElement;
const chkStrings = document.getElementById('chk-strings') as HTMLInputElement;
const chkMirror = document.getElementById('chk-mirror') as HTMLInputElement;

const dbgFps = document.getElementById('dbg-fps') as HTMLElement;
const dbgFrameP95 = document.getElementById('dbg-frame-p95') as HTMLElement;
const dbgTrackingFps = document.getElementById('dbg-tracking-fps') as HTMLElement;
const dbgInferenceMs = document.getElementById('dbg-inference-ms') as HTMLElement;
const dbgHands = document.getElementById('dbg-hands') as HTMLElement;
const dbgSpeed = document.getElementById('dbg-speed') as HTMLElement;

// --- Config ---
const config: TuningConfig = {
  smoothing: 0.34,
  swingSensitivity: 1.15,
  autoFace: true,
  aiDifficulty: 'normal',
  showSkeleton: true,
  showStrings: true,
  mirrorCamera: true,
  audioEnabled: true,
};

const audio = new CombatAudio();
const handTracker = new TwoHandPuppetTracker();
const trackingGate = new TrackingGate();
const arena = new CombatArena();

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
let keyboardModeActive = false;

const getLayout = () => {
  const compact = viewW <= 700;
  const camTop = compact ? 88 : keyboardModeActive ? 44 : 0;
  const camH = keyboardModeActive ? 0 : compact
    ? Math.round(Math.min(240, Math.max(180, viewH * 0.28)))
    : Math.round(viewH * 0.36);
  const stageTopY = camTop + camH;
  const stageH = viewH - stageTopY;
  const groundY = stageTopY + stageH * 0.80;
  const arenaLeft = Math.max(60, viewW * 0.09);
  const arenaRight = Math.min(viewW - 60, viewW * 0.91);
  return { camTop, camH, stageTopY, stageH, groundY, arenaLeft, arenaRight };
};

const initLayout = getLayout();
const p1 = new PuppetDuelist(true, viewW * 0.34, initLayout.groundY);
const cpu = new PuppetDuelist(false, viewW * 0.66, initLayout.groundY);

// Match State
let roundNumber = 1;
let p1Wins = 0;
let cpuWins = 0;
let roundTimer = 60;
let roundPhase: 'intro' | 'fight' | 'ko' | 'match_over' = 'intro';
let phaseTimer = 1.2;
let bannerText = 'HIỆP 1';
let hitStopTimer = 0;
let slowMoTimer = 0;
let shakeIntensity = 0;

let isCameraRunning = false;
let mediaStream: MediaStream | null = null;

// Keyboard + Mouse fallback for direct sword puppetry
const keysDown = new Set<string>();
let kbJump = false;
let kbKick = false;
let mousePos: Vec2 | null = null;

function resizeCanvas(): void {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { camTop, camH } = getLayout();
  stageWrapper.style.setProperty('--camera-top', `${camTop}px`);
  stageWrapper.style.setProperty('--camera-height', `${camH}px`);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function startRound(num: number): void {
  const { groundY } = getLayout();
  roundNumber = num;
  roundTimer = 60;
  roundPhase = 'intro';
  phaseTimer = 1.2;
  slowMoTimer = 0;
  hitStopTimer = 0;
  bannerText = `HIỆP ${roundNumber}`;
  p1.reset(viewW * 0.34, groundY);
  cpu.reset(viewW * 0.66, groundY);
}

function resetMatch(): void {
  p1Wins = 0;
  cpuWins = 0;
  startRound(1);
}

// --- Camera (640x360 @ 30fps for fast 2-hand puppet tracking) ---
async function startCamera(): Promise<void> {
  if (isCameraRunning) return;
  trackingGate.reset('webcam');
  keyboardModeActive = false;
  cameraOverlay.classList.remove('hidden');
  resizeCanvas();
  try {
    cameraStatusMsg.textContent = 'Đang mở Webcam (640x360)...';
    btnStartCamera.disabled = true;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 }, facingMode: 'user' },
      audio: false,
    });

    mediaStream = stream;
    video.srcObject = stream;
    video.classList.toggle('mirrored', config.mirrorCamera);
    await video.play();

    await handTracker.init((msg) => {
      cameraStatusMsg.textContent = msg;
    });

    isCameraRunning = true;
    video.classList.add('active');
    cameraOverlay.classList.add('hidden');
    cameraDot.classList.add('live');
    btnCamera.textContent = 'TẮT CAMERA';
    btnCamera.classList.remove('primary');
    btnCamera.classList.add('active');
    cameraStatusMsg.textContent = '';
  } catch (err) {
    console.error('Camera start failed:', err);
    if (mediaStream) {
      for (const track of mediaStream.getTracks()) track.stop();
      mediaStream = null;
    }
    video.srcObject = null;
    trackingGate.reset('keyboard');
    cameraStatusMsg.textContent = 'Không mở được Webcam. Bạn có thể chơi bằng Chuột + WASD.';
    cameraOverlay.classList.remove('hidden');
  } finally {
    btnStartCamera.disabled = false;
  }
}

function stopCamera(): void {
  if (mediaStream) {
    for (const track of mediaStream.getTracks()) track.stop();
    mediaStream = null;
  }
  video.srcObject = null;
  video.classList.remove('active');
  isCameraRunning = false;
  handTracker.reset();
  trackingGate.reset('keyboard');
  cameraDot.classList.remove('live');
  btnCamera.textContent = 'BẬT CAMERA';
  btnCamera.classList.remove('active');
  btnCamera.classList.add('primary');
  cameraOverlay.classList.remove('hidden');
  resizeCanvas();
}

// --- UI Events ---
btnRematch.addEventListener('click', resetMatch);
btnStartCamera.addEventListener('click', () => void startCamera());
btnCamera.addEventListener('click', () => {
  if (isCameraRunning) stopCamera();
  else void startCamera();
});
function enterKeyboardMode(): void {
  if (isCameraRunning) stopCamera();
  trackingGate.reset('keyboard');
  keyboardModeActive = true;
  cameraOverlay.classList.add('hidden');
  resizeCanvas();
}
btnKeyboardMode.addEventListener('click', enterKeyboardMode);

const guideStorageKey = 'kiem-roi-controls-seen-v1';
function closeGuide(): void {
  controlsDialog.close();
}

btnHelp.addEventListener('click', () => controlsDialog.showModal());
btnCloseHelp.addEventListener('click', closeGuide);
btnGuideCamera.addEventListener('click', () => {
  closeGuide();
  if (!isCameraRunning) void startCamera();
});
btnGuideKeyboard.addEventListener('click', () => {
  closeGuide();
  enterKeyboardMode();
});
controlsDialog.addEventListener('close', () => {
  try { localStorage.setItem(guideStorageKey, '1'); } catch { /* Storage may be unavailable. */ }
});
try {
  if (!localStorage.getItem(guideStorageKey)) controlsDialog.showModal();
} catch {
  controlsDialog.showModal();
}

btnAudio.addEventListener('click', () => {
  config.audioEnabled = !config.audioEnabled;
  audio.setEnabled(config.audioEnabled);
  btnAudio.textContent = config.audioEnabled ? 'ÂM THANH' : 'TẮT TIẾNG';
  btnAudio.classList.toggle('active', !config.audioEnabled);
});

const toggleTuning = (): void => {
  tuningPanel.classList.toggle('hidden');
  btnTuning.classList.toggle('active', !tuningPanel.classList.contains('hidden'));
};
btnTuning.addEventListener('click', toggleTuning);
btnCloseTuning.addEventListener('click', toggleTuning);

selAi.addEventListener('change', () => {
  config.aiDifficulty = selAi.value as AiDifficulty;
  valAi.textContent =
    config.aiDifficulty === 'easy' ? 'Dễ' : config.aiDifficulty === 'hard' ? 'Khó' : 'Vừa';
});
inpSwing.addEventListener('input', () => {
  config.swingSensitivity = parseFloat(inpSwing.value);
  valSwing.textContent = config.swingSensitivity.toFixed(2);
});
inpSmoothing.addEventListener('input', () => {
  config.smoothing = parseFloat(inpSmoothing.value);
  valSmoothing.textContent = config.smoothing.toFixed(2);
});
chkSkeleton.addEventListener('change', () => {
  config.showSkeleton = chkSkeleton.checked;
});
chkStrings.addEventListener('change', () => {
  config.showStrings = chkStrings.checked;
});
chkMirror.addEventListener('change', () => {
  config.mirrorCamera = chkMirror.checked;
  video.classList.toggle('mirrored', config.mirrorCamera);
  handTracker.reset();
  if (isCameraRunning) trackingGate.reset('webcam');
});

window.addEventListener('keydown', (e) => {
  if (controlsDialog.open) return;
  if (e.repeat) return;
  keysDown.add(e.code);
  if (e.code === 'KeyW' || e.code === 'ArrowUp') kbJump = true;
  else if (e.code === 'Space' || e.code === 'KeyJ') {
    e.preventDefault();
    kbKick = true;
  } else if (e.code === 'KeyR') resetMatch();
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});

window.addEventListener('mousemove', (e) => {
  mousePos = { x: e.clientX, y: e.clientY };
});

// --- Physical Segment Collision Math (Blade-vs-Blade & Blade-vs-Body) ---
function segmentIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((c.x - a.x) * sY - (c.y - a.y) * sX) / denom;
  const u = ((c.x - a.x) * rY - (c.y - a.y) * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: a.x + t * rX, y: a.y + t * rY };
  }
  return null;
}

function segmentHitsRect(
  a: Vec2,
  b: Vec2,
  rect: { x: number; y: number; w: number; h: number },
): Vec2 | null {
  // Sample 5 points along blade segment (fast & exact enough for 80px katana)
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
      return { x: px, y: py };
    }
  }
  return null;
}

function resolvePhysicalDuel(): void {
  if (roundPhase !== 'fight') return;

  const b1 = p1.getBladeSegment(config.swingSensitivity);
  const b2 = cpu.getBladeSegment(config.swingSensitivity);

  // 1. PHYSICAL BLADE-VS-BLADE CLASH / PARRY!
  if (p1.clashCd <= 0 && cpu.clashCd <= 0 && (b1.isDangerous || b2.isDangerous)) {
    const cross = segmentIntersection(b1.hilt, b1.tip, b2.hilt, b2.tip);
    if (cross) {
      const p1Faster = b1.tipSpeed > b2.tipSpeed * 1.15;
      const cpuFaster = b2.tipSpeed > b1.tipSpeed * 1.15;
      p1.applyClashRecoil(-p1.facing, p1Faster && !cpuFaster);
      cpu.applyClashRecoil(-cpu.facing, cpuFaster && !p1Faster);

      hitStopTimer = 0.085;
      shakeIntensity = 7;
      audio.playParry();
      arena.triggerFlash('#e8f4fa', 0.22);
      arena.spawnHitSparks(cross.x, cross.y, '#e8f4fa', 16, true);
      arena.addCallout(cross.x, cross.y - 24, 'GẠT KIẾM!', '#d8eef8', 1.05);
      return;
    }
  }

  // 2. LIVE BLADE SLASHES AGAINST BODY
  const checkBladeHit = (attacker: PuppetDuelist, defender: PuppetDuelist, blade: typeof b1) => {
    if (!blade.isDangerous) return;
    const hitPt = segmentHitsRect(blade.hilt, blade.tip, defender.getHurtbox());
    if (!hitPt) return;

    attacker.swordHitCd = 0.24;
    const powerRatio = Math.max(0, Math.min(1, (blade.tipSpeed - 380) / 950));
    const dmg = Math.round(7 + powerRatio * 11);
    const heavy = dmg >= 13;
    const outcome = defender.applyHit(
      dmg,
      attacker.facing * (150 + powerRatio * 220),
      heavy ? -160 : -50,
      attacker,
    );

    if (outcome === 'ko') {
      hitStopTimer = 0.14;
      slowMoTimer = 0.9;
      shakeIntensity = 15;
      audio.playHitHeavy();
      audio.playKO();
      arena.triggerFlash('#efe0c0', 0.4);
      arena.spawnHitSparks(hitPt.x, hitPt.y, '#e8c488', 24, true);
      arena.addCallout(hitPt.x, hitPt.y - 24, 'K.O.', '#f2e1be', 1.5);
      triggerRoundEnd(attacker.isPlayer ? 'p1' : 'cpu');
    } else {
      hitStopTimer = heavy ? 0.075 : 0.04;
      shakeIntensity = heavy ? 9 : 4;
      if (heavy) audio.playHitHeavy();
      else audio.playHitLight();
      arena.spawnHitSparks(hitPt.x, hitPt.y, heavy ? '#e8b36b' : '#f2e6cf', heavy ? 14 : 8, heavy);
      if (heavy) arena.addCallout(hitPt.x, hitPt.y - 18, 'CHÉM MẠNH', '#e8c488', 0.95);
    }
  };

  checkBladeHit(p1, cpu, b1);
  if (roundPhase === 'fight') checkBladeHit(cpu, p1, b2);

  // 3. OFF-HAND MARTIAL KICK
  const kickPt = p1.getActiveKickPoint();
  if (kickPt && roundPhase === 'fight') {
    const hurt = cpu.getHurtbox();
    if (
      kickPt.x >= hurt.x - 16 &&
      kickPt.x <= hurt.x + hurt.w + 16 &&
      kickPt.y >= hurt.y &&
      kickPt.y <= hurt.y + hurt.h
    ) {
      p1.kickHasHit = true;
      const outcome = cpu.applyHit(8, p1.facing * 290, -110, p1);
      hitStopTimer = 0.055;
      shakeIntensity = 6;
      audio.playHitLight();
      arena.spawnHitSparks(kickPt.x, kickPt.y, '#e8c488', 10, false);
      arena.addCallout(kickPt.x, kickPt.y - 20, 'ĐÁ PHÁ THẾ', '#e8c488', 0.95);
      if (outcome === 'ko') {
        slowMoTimer = 0.9;
        audio.playKO();
        triggerRoundEnd('p1');
      }
    }
  }
}

function triggerRoundEnd(winner: 'p1' | 'cpu'): void {
  if (roundPhase !== 'fight') return;
  if (winner === 'p1') p1Wins++;
  else cpuWins++;

  if (p1Wins >= 2 || cpuWins >= 2) {
    roundPhase = 'match_over';
    phaseTimer = 999;
    bannerText = p1Wins >= 2 ? 'CHIẾN THẮNG · NHẤN R ĐẤU LẠI' : 'THẤT BẠI · NHẤN R ĐẤU LẠI';
  } else {
    roundPhase = 'ko';
    phaseTimer = 2.1;
    bannerText = winner === 'p1' ? 'BẠCH KIẾM THẮNG HIỆP' : 'XÍCH TƯỚNG THẮNG HIỆP';
  }
}

// --- Main 60 FPS Loop ---
let lastTime = performance.now();
let lastMetricsUpdate = 0;
const renderSamples: Array<{ time: number; ms: number }> = [];

function frame(now: number): void {
  const waitingForPlayer = controlsDialog.open || !cameraOverlay.classList.contains('hidden');
  const frameMs = now - lastTime;
  const frameDt = Math.max(0, Math.min(frameMs / 1000, 0.05));
  lastTime = now;
  const timeSec = now / 1000;

  if (waitingForPlayer || document.visibilityState !== 'visible' || frameMs > 250) {
    renderSamples.length = 0;
  } else if (frameMs > 0) {
    renderSamples.push({ time: now, ms: frameMs });
    while (renderSamples.length && now - renderSamples[0].time > 2000) renderSamples.shift();
  }
  if (now - lastMetricsUpdate >= 500) {
    lastMetricsUpdate = now;
    if (renderSamples.length >= 2) {
      const intervals = renderSamples.map((sample) => sample.ms);
      const totalMs = intervals.reduce((sum, interval) => sum + interval, 0);
      const sorted = [...intervals].sort((a, b) => a - b);
      dbgFps.textContent = `${Math.round((intervals.length * 1000) / totalMs)}`;
      dbgFrameP95.textContent = `${sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(1)} ms`;
    } else {
      dbgFps.textContent = '--';
      dbgFrameP95.textContent = '--';
    }
    const tracking = handTracker.getDiagnostics(now);
    dbgTrackingFps.dataset.backend = tracking.backend;
    dbgTrackingFps.textContent = isCameraRunning ? tracking.inferenceFps.toFixed(1) : '--';
    dbgInferenceMs.textContent = isCameraRunning && tracking.inferenceDurationMs !== null
      ? `${tracking.inferenceDurationMs.toFixed(1)} ms` : '--';
    dbgHands.textContent = isCameraRunning ? `${tracking.detectedHands}/2` : '--';
  }

  const { camTop, camH, stageTopY, groundY, arenaLeft, arenaRight } = getLayout();

  // 1. 2-Hand Marionette Tracking
  const emptyFrame: TwoHandPuppetFrame = {
    left: null,
    right: null,
    bodyMoveAxis: 0,
    bodyElevation: 0.52,
    torsoLean: 0,
    leftKickTriggered: false,
    jumpTriggered: false,
    swordTargetRel: null,
    swordAngle: null,
    swordSwingSpeed: 0,
    statusLabel: 'CHẾ ĐỘ CHUỘT + WASD',
  };

  const handFrame = isCameraRunning
    ? handTracker.update(video, { x: 0, y: camTop, w: viewW, h: camH },
      waitingForPlayer || trackingGate.isPaused() ? 0 : frameDt, now, config)
    : emptyFrame;
  const trackingStatus = trackingGate.update(now, isCameraRunning ? handTracker.getObservation() : null);
  const showTrackingPause = isCameraRunning && trackingStatus.paused && !waitingForPlayer &&
    roundPhase !== 'match_over';
  trackingPause.classList.toggle('hidden', !showTrackingPause);
  if (showTrackingPause) {
    const message = trackingStatus.phase === 'REACQUIRING'
      ? 'Đã thấy hai tay. Giữ ổn định để tiếp tục trận.'
      : 'Tạm dừng: đưa cả hai tay vào khung camera.';
    if (trackingPause.textContent !== message) trackingPause.textContent = message;
  }
  const rawDt = waitingForPlayer || trackingStatus.paused ? 0 : frameDt;
  let timeScale = 1;
  if (slowMoTimer > 0) {
    slowMoTimer = Math.max(0, slowMoTimer - rawDt);
    timeScale = 0.25;
  }
  const simDt = rawDt * timeScale;

  if (!tuningPanel.classList.contains('hidden')) {
    dbgSpeed.textContent = `${Math.round(p1.tipSpeed)} px/s`;
  }

  // 2. Round Phase
  if (roundPhase === 'intro') {
    phaseTimer -= rawDt;
    if (phaseTimer <= 0) {
      roundPhase = 'fight';
      bannerText = '';
    }
  } else if (roundPhase === 'fight') {
    roundTimer = Math.max(0, roundTimer - simDt);
    if (roundTimer <= 0) triggerRoundEnd(p1.hp >= cpu.hp ? 'p1' : 'cpu');
  } else if (roundPhase === 'ko') {
    phaseTimer -= rawDt;
    if (phaseTimer <= 0) startRound(roundNumber + 1);
  }

  if (shakeIntensity > 0) shakeIntensity = Math.max(0, shakeIntensity - rawDt * 42);
  const inHitStop = hitStopTimer > 0;
  if (inHitStop) hitStopTimer = Math.max(0, hitStopTimer - rawDt);

  // 3. Build P1 Direct Joint Input (2-Hand Webcam OR Mouse + WASD)
  const kbMove =
    (keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0) -
    (keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0);
  const kbCrouch = keysDown.has('KeyS') || keysDown.has('ArrowDown');

  let mouseSwordRel: Vec2 | null = null;
  let mouseBladeAngle: number | null = null;
  if (!isCameraRunning && mousePos) {
    const shX = p1.x;
    const shY = p1.y - 92;
    const dx = mousePos.x - shX;
    const dy = mousePos.y - shY;
    mouseSwordRel = {
      x: Math.max(-1.1, Math.min(1.2, dx / 130)),
      y: Math.max(-1.1, Math.min(1.1, dy / 130)),
    };
    mouseBladeAngle = Math.atan2(dy, dx);
  }

  const canControl = roundPhase === 'fight' && !trackingStatus.paused;
  const p1Direct: DirectPuppetInput = canControl
    ? {
        moveAxis: Math.abs(kbMove) > 0 ? kbMove
          : trackingStatus.bodyFresh ? handFrame.bodyMoveAxis : 0,
        bodyElevation: kbCrouch ? 0.1
          : trackingStatus.bodyFresh ? handFrame.bodyElevation : 0.52,
        torsoLean: trackingStatus.bodyFresh ? handFrame.torsoLean : 0,
        jump: !trackingStatus.justResumed && (kbJump ||
          (trackingStatus.bodyFresh && handFrame.jumpTriggered)),
        kick: !trackingStatus.justResumed && (kbKick ||
          (trackingStatus.bodyFresh && handFrame.leftKickTriggered)),
        swordTargetRel: trackingStatus.swordFresh ? handFrame.swordTargetRel ?? mouseSwordRel : null,
        swordAngleWorld: trackingStatus.swordFresh ? handFrame.swordAngle ?? mouseBladeAngle : null,
      }
    : {
        moveAxis: 0,
        bodyElevation: 0.52,
        torsoLean: 0,
        jump: false,
        kick: false,
        swordTargetRel: null,
        swordAngleWorld: null,
      };
  const p1Input = toDirectInput(fromDirectInput(
    isCameraRunning ? 'webcam' : 'keyboard', now, p1Direct, isCameraRunning ? trackingStatus : null,
  ));

  kbJump = false;
  kbKick = false;

  // 4. Simulation
  if (!inHitStop && !trackingStatus.paused) {
    const cpuDirect: DirectPuppetInput = canControl
      ? cpu.computeAIInput(p1, simDt, config.aiDifficulty)
      : {
          moveAxis: 0,
          bodyElevation: 0.52,
          torsoLean: 0,
          jump: false,
          kick: false,
          swordTargetRel: null,
          swordAngleWorld: null,
        };
    const cpuInput = toDirectInput(fromDirectInput('ai', now, cpuDirect));

    const cbs = {
      onWhoosh: (pitch: number) => audio.playKatanaWhoosh(pitch),
      onJump: () => audio.playJump(),
    };

    p1.update(simDt, cpu, groundY, arenaLeft, arenaRight, p1Input, config.autoFace, cbs);
    cpu.update(simDt, p1, groundY, arenaLeft, arenaRight, cpuInput, true, cbs);

    if (!trackingStatus.combatSuppressed) resolvePhysicalDuel();
  }

  arena.update(simDt, viewW, stageTopY, groundY);

  // 5. Render
  ctx.clearRect(0, 0, viewW, viewH);

  if (!isCameraRunning) {
    ctx.fillStyle = '#120c0d';
    ctx.fillRect(0, 0, viewW, stageTopY);
  } else {
    ctx.fillStyle = 'rgba(16, 10, 11, 0.55)';
    ctx.fillRect(0, stageTopY - 22, viewW, 22);
    ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d6c3a5';
    ctx.fillText(handFrame.statusLabel, viewW * 0.5, stageTopY - 11);
  }

  ctx.save();
  if (shakeIntensity > 0.2) {
    ctx.translate(
      (Math.random() - 0.5) * shakeIntensity,
      (Math.random() - 0.5) * shakeIntensity * 0.6,
    );
  }

  arena.drawBackdrop(ctx, viewW, viewH, stageTopY, groundY);
  cpu.draw(ctx, groundY, timeSec);
  p1.draw(ctx, groundY, timeSec);

  const bannerAlpha =
    roundPhase === 'intro'
      ? Math.min(1, phaseTimer * 1.4)
      : roundPhase === 'ko' || roundPhase === 'match_over'
        ? 1
        : 0;

  arena.drawEffectsAndHud(
    ctx,
    viewW,
    viewH,
    stageTopY,
    p1,
    cpu,
    roundTimer,
    p1Wins,
    cpuWins,
    bannerText,
    bannerAlpha,
    slowMoTimer > 0,
    isCameraRunning,
  );
  ctx.restore();

  if (isCameraRunning) {
    const camClip = { x: 0, y: camTop, w: viewW, h: camH };
    handTracker.drawControlZones(ctx, video, camClip, handFrame);
    if (config.showSkeleton) {
      if (handFrame.left) handTracker.drawSkeleton(ctx, handFrame.left, 'body', camClip);
      if (handFrame.right) handTracker.drawSkeleton(ctx, handFrame.right, 'sword', camClip);
    }
  }

  if (config.showStrings) {
    cpu.drawMarionetteStrings(ctx, null, stageTopY, timeSec);
    p1.drawMarionetteStrings(ctx, isCameraRunning ? handFrame : null, stageTopY, timeSec);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
