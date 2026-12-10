import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { assignControlRoles, type HandObservation, type RoleHistory } from './inputContract.js';
import type { TrackedPuppetHand, TuningConfig, TwoHandPuppetFrame, Vec2 } from './types.js';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const FINGERTIPS = [4, 8, 12, 16, 20];

// Clear, visible neutral anchor centers in normalized camera space
export const LEFT_ANCHOR: Vec2 = { x: 0.25, y: 0.56 };
export const RIGHT_ANCHOR: Vec2 = { x: 0.75, y: 0.56 };
export const LEFT_DEADZONE = 0.055;

interface SmoothedSlot {
  rawTarget: Vec2[];
  normPoints: Vec2[];
  prevPalmNorm: Vec2;
  vxNorm: number;
  vyNorm: number;
  lastSeenMs: number;
  alpha: number;
}

/**
 * Crystal-clear, intuitive 2-Hand Marionette Tracker:
 * - Left Hand (left half of webcam): Simple 2D joystick for Body (Left/Right = Walk, Down = Crouch, High Up = Jump, Fist = Kick)
 * - Right Hand (right half of webcam): Direct 1-to-1 Sword Arm position & natural swing direction!
 */
export class TwoHandPuppetTracker {
  private landmarker: HandLandmarker | null = null;
  private worker: Worker | null = null;
  private workerBusy = false;
  private workerDisabled = false;
  private workerErrors = 0;
  private generation = 0;
  private pendingMirror = true;
  private isInitializing = false;
  private isReady = false;
  private lastDetectMs = 0;
  private lastVideoTime = -1;
  private inferenceTimes: number[] = [];
  private lastInferenceDurationMs = 0;
  private lastDetectedHands = 0;
  private latestObservation: HandObservation | null = null;
  private roleHistory: RoleHistory = {
    bodyX: null, swordX: null, bodyLabel: null, swordLabel: null,
  };

  private leftSlot: SmoothedSlot | null = null;
  private rightSlot: SmoothedSlot | null = null;

  private jumpCd = 0;
  private kickCd = 0;
  private wasLeftHigh = false;
  private wasLeftFist = false;

  public async init(onStatus?: (msg: string) => void): Promise<void> {
    if (this.isReady || this.isInitializing) return;
    this.isInitializing = true;
    try {
      onStatus?.('Đang tải bộ nhận diện 2 tay rối dây...');
      if (!this.workerDisabled && await this.initWorker()) {
        this.isReady = true;
        onStatus?.('Đã sẵn sàng!');
        return;
      }
      const vision = await FilesetResolver.forVisionTasks(
        '/node_modules/@mediapipe/tasks-vision/wasm',
      );
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      } catch {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      }
      this.isReady = true;
      onStatus?.('Đã sẵn sàng!');
    } finally {
      this.isInitializing = false;
    }
  }

  public reset(): void {
    this.generation++;
    this.leftSlot = null;
    this.rightSlot = null;
    this.lastVideoTime = -1;
    this.lastDetectMs = 0;
    this.wasLeftHigh = false;
    this.wasLeftFist = false;
    this.inferenceTimes = [];
    this.lastInferenceDurationMs = 0;
    this.lastDetectedHands = 0;
    this.latestObservation = null;
    this.roleHistory = { bodyX: null, swordX: null, bodyLabel: null, swordLabel: null };
  }

  public getObservation(): HandObservation | null { return this.latestObservation; }

  private async initWorker(): Promise<boolean> {
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return false;
    let worker: Worker;
    try {
      worker = new Worker('/src/handLandmarker.worker.mjs', { type: 'classic' });
    } catch { return false; }
    this.worker = worker;
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ready: boolean): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (!ready) { worker.terminate(); if (this.worker === worker) this.worker = null; }
        resolve(ready);
      };
      const timeout = setTimeout(() => finish(false), 30000);
      worker.onerror = (event) => {
        console.warn('Hand worker init/runtime error:', event.message);
        if (!settled) finish(false);
        else this.disableWorker();
      };
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data;
        if (data.type === 'READY') { finish(true); return; }
        if (data.type === 'INIT_ERROR') {
          console.warn('Hand worker init failed:', data.message);
          finish(false);
          return;
        }
        if (settled) this.handleWorkerMessage(data);
      };
      worker.postMessage({ type: 'INIT' });
    });
  }

  private disableWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    this.workerBusy = false;
    this.workerDisabled = true;
    this.isReady = false;
    this.reset();
    void this.init().catch((error) => console.error('Main-thread tracker fallback failed:', error));
  }

  private handleWorkerMessage(data: {
    type: string; generation: number; timestampMs: number; durationMs: number;
    landmarks: NormalizedLandmark[][];
    handedness: Array<Array<{ categoryName: string; score: number }>>;
  }): void {
    if (data.type !== 'RESULT' && data.type !== 'FRAME_ERROR') return;
    this.workerBusy = false;
    if (data.generation !== this.generation) return;
    if (data.type === 'FRAME_ERROR') {
      if (++this.workerErrors >= 3) this.disableWorker();
      return;
    }
    this.workerErrors = 0;
    this.lastInferenceDurationMs = data.durationMs;
    this.recordInference(performance.now());
    this.consumeResult(data.landmarks, data.handedness, data.timestampMs, this.pendingMirror);
  }

  private recordInference(nowMs: number): void {
    this.inferenceTimes.push(nowMs);
    while (this.inferenceTimes.length && nowMs - this.inferenceTimes[0] > 2000) this.inferenceTimes.shift();
  }

  public getDiagnostics(nowMs: number): {
    inferenceFps: number;
    inferenceDurationMs: number | null;
    detectedHands: number;
    backend: 'worker' | 'main' | 'none';
  } {
    const recent = this.inferenceTimes.filter((time) => nowMs - time <= 2000);
    const inferenceFps = recent.length >= 2
      ? ((recent.length - 1) * 1000) / (recent[recent.length - 1] - recent[0])
      : 0;
    const fresh = recent.length > 0 && nowMs - recent[recent.length - 1] <= 1000;
    return {
      inferenceFps: fresh ? inferenceFps : 0,
      inferenceDurationMs: fresh ? this.lastInferenceDurationMs : null,
      detectedHands: fresh ? this.lastDetectedHands : 0,
      backend: this.worker ? 'worker' : this.landmarker ? 'main' : 'none',
    };
  }

  public update(
    video: HTMLVideoElement,
    camRect: { x: number; y: number; w: number; h: number },
    dt: number,
    nowMs: number,
    config: TuningConfig,
  ): TwoHandPuppetFrame {
    const dtMs = dt * 1000;
    this.jumpCd = Math.max(0, this.jumpCd - dtMs);
    this.kickCd = Math.max(0, this.kickCd - dtMs);

    // At most one frame in flight; the worker keeps synchronous inference off the render thread.
    if (
      (this.worker || this.landmarker) &&
      nowMs - this.lastDetectMs >= 32 &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.currentTime !== this.lastVideoTime &&
      !this.workerBusy
    ) {
      this.lastDetectMs = nowMs;
      this.lastVideoTime = video.currentTime;
      if (this.worker) {
        this.workerBusy = true;
        this.pendingMirror = config.mirrorCamera;
        const generation = this.generation;
        void createImageBitmap(video).then((bitmap) => {
          if (!this.worker || generation !== this.generation) {
            bitmap.close();
            this.workerBusy = false;
            return;
          }
          this.worker.postMessage({ type: 'FRAME', bitmap, timestampMs: nowMs, generation }, [bitmap]);
        }).catch(() => this.disableWorker());
      } else if (this.landmarker) {
        const inferenceStart = performance.now();
        const result = this.landmarker.detectForVideo(video, nowMs);
        this.lastInferenceDurationMs = performance.now() - inferenceStart;
        this.recordInference(performance.now());
        this.consumeResult(result.landmarks ?? [], result.handedness ?? result.handednesses ?? [], nowMs, config.mirrorCamera);
      }
    }

    this.leftSlot = this.stepSlot(this.leftSlot, dt, nowMs, config.smoothing);
    this.rightSlot = this.stepSlot(this.rightSlot, dt, nowMs, config.smoothing);

    const left = this.leftSlot ? this.buildHand(this.leftSlot, video, camRect) : null;
    const right = this.rightSlot ? this.buildHand(this.rightSlot, video, camRect) : null;

    // --- LEFT HAND: Clean, Predictable Body Joystick ---
    let bodyMoveAxis = 0;
    let bodyElevation = 0.52;
    let torsoLean = 0;
    let jumpTriggered = false;
    let leftKickTriggered = false;
    let leftStateText = 'CHƯA THẤY';

    if (left && left.alpha > 0.5) {
      const dx = left.palmNorm.x - LEFT_ANCHOR.x;
      const dy = left.palmNorm.y - LEFT_ANCHOR.y; // negative = up, positive = down

      if (Math.abs(dx) > LEFT_DEADZONE) {
        bodyMoveAxis = Math.max(
          -1,
          Math.min(1, (dx - Math.sign(dx) * LEFT_DEADZONE) / 0.14),
        );
      }

      // Smooth crouch when lowering hand below neutral ring
      if (dy > 0.12) {
        bodyElevation = Math.max(0.05, 0.42 - (dy - 0.12) * 1.9);
      } else {
        bodyElevation = 0.55;
      }

      // Gentle torso lean matching horizontal movement (feels athletic, never jittery!)
      torsoLean = bodyMoveAxis * 0.18;

      // Jump when lifting hand cleanly into the upper zone (edge-triggered so it doesn't spam)
      const isHigh = dy < -0.18;
      if (isHigh && !this.wasLeftHigh && this.jumpCd <= 0) {
        jumpTriggered = true;
        this.jumpCd = 480;
      }
      this.wasLeftHigh = isHigh;

      // Deliberate Fist Clench on Left Hand -> Kick! (edge-triggered, zero accidental kicks!)
      const isFist = this.detectFist(left.normPoints);
      if (isFist && !this.wasLeftFist && this.kickCd <= 0) {
        leftKickTriggered = true;
        this.kickCd = 420;
      }
      this.wasLeftFist = isFist;

      leftStateText = isFist
        ? 'ĐÁ PHÁ THẾ'
        : isHigh
          ? 'NHẢY'
          : dy > 0.12
            ? 'CÚI NÉ'
            : bodyMoveAxis > 0.15
              ? 'TIẾN'
              : bodyMoveAxis < -0.15
                ? 'LÙI'
                : 'ĐỨNG YÊN';
    } else {
      this.wasLeftHigh = false;
      this.wasLeftFist = false;
    }

    // --- RIGHT HAND: Direct 1-to-1 Sword Arm & Natural Swing Direction ---
    let swordTargetRel: Vec2 | null = null;
    let swordAngle: number | null = null;
    let swordSwingSpeed = 0;
    let rightStateText = 'CHƯA THẤY';

    if (right && right.alpha > 0.5) {
      const rx = (right.palmNorm.x - RIGHT_ANCHOR.x) / 0.18; // -1.2 .. +1.2
      const ry = (right.palmNorm.y - RIGHT_ANCHOR.y) / 0.24; // -1.2 .. +1.2
      swordTargetRel = {
        x: Math.max(-1.15, Math.min(1.25, rx)),
        y: Math.max(-1.15, Math.min(1.15, ry)),
      };
      swordSwingSpeed = right.speedNorm;

      // Natural sword angle:
      // - When moving fast -> blade aligns smoothly with your swing velocity + reach!
      // - When held steady -> blade points cleanly upright for reliable blocking/clashing!
      if (right.speedNorm > 0.35) {
        swordAngle = Math.atan2(right.vyNorm * 0.65 + ry * 0.5, right.vxNorm * 0.65 + (rx + 0.55));
        rightStateText = 'ĐANG CHÉM';
      } else if (Math.abs(rx) < 0.35 && Math.abs(ry) < 0.35) {
        swordAngle = -1.48; // Crisp vertical guard stance
        rightStateText = 'CHẮN KIẾM';
      } else {
        // Point naturally outward from shoulder through hand
        swordAngle = Math.atan2(ry, rx + 0.65);
        rightStateText = 'VƯƠN KIẾM';
      }
    }

    const statusLabel = `TAY TRÁI: ${leftStateText}   |   TAY PHẢI: ${rightStateText}`;

    return {
      left,
      right,
      bodyMoveAxis,
      bodyElevation,
      torsoLean,
      leftKickTriggered,
      jumpTriggered,
      swordTargetRel,
      swordAngle,
      swordSwingSpeed,
      statusLabel,
    };
  }

  private consumeResult(
    hands: NormalizedLandmark[][],
    categories: Array<Array<{ categoryName: string; score: number }>>,
    nowMs: number,
    mirrorCamera: boolean,
  ): void {
    this.lastDetectedHands = hands.length;
    const candidates = hands.flatMap((lms: NormalizedLandmark[], index: number) => {
      if (lms.length < 21 || lms.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return [];
      const pts: Vec2[] = lms.map((lm) => ({ x: mirrorCamera ? 1 - lm.x : lm.x, y: lm.y }));
      const palmX = (pts[0].x + pts[9].x) * 0.5;
      const category = categories[index]?.[0];
      return [{ index, pts, palmX, handedness: category?.categoryName ?? null,
        handednessScore: category?.score ?? 0 }];
    });
    const assignment = assignControlRoles(candidates, this.roleHistory);
    const body = candidates.find((candidate) => candidate.index === assignment.bodyIndex);
    const sword = candidates.find((candidate) => candidate.index === assignment.swordIndex);
    this.latestObservation = {
      timestampMs: nowMs, bodySeen: !!body, swordSeen: !!sword, ambiguous: assignment.ambiguous,
    };
    if (body) {
      this.leftSlot = this.feedRaw(this.leftSlot, body.pts, nowMs);
      this.roleHistory.bodyX = body.palmX;
      if (body.handednessScore >= 0.75) this.roleHistory.bodyLabel = body.handedness;
    }
    if (sword) {
      this.rightSlot = this.feedRaw(this.rightSlot, sword.pts, nowMs);
      this.roleHistory.swordX = sword.palmX;
      if (sword.handednessScore >= 0.75) this.roleHistory.swordLabel = sword.handedness;
    }
  }

  private detectFist(pts: Vec2[]): boolean {
    const wrist = pts[0];
    const mcp9 = pts[9];
    const palmSize = Math.max(0.04, Math.hypot(mcp9.x - wrist.x, mcp9.y - wrist.y));
    const tips = [8, 12, 16, 20];
    let avg = 0;
    for (const idx of tips) {
      avg += Math.hypot(pts[idx].x - wrist.x, pts[idx].y - wrist.y) / palmSize;
    }
    return avg / tips.length < 1.32;
  }

  private feedRaw(slot: SmoothedSlot | null, pts: Vec2[], nowMs: number): SmoothedSlot {
    if (!slot) {
      const copy = pts.map((p) => ({ ...p }));
      const palm = { x: (copy[0].x + copy[9].x) * 0.5, y: (copy[0].y + copy[9].y) * 0.5 };
      return {
        rawTarget: pts,
        normPoints: copy,
        prevPalmNorm: palm,
        vxNorm: 0,
        vyNorm: 0,
        lastSeenMs: nowMs,
        alpha: 1,
      };
    }
    slot.rawTarget = pts;
    slot.lastSeenMs = nowMs;
    return slot;
  }

  private stepSlot(
    slot: SmoothedSlot | null,
    dt: number,
    nowMs: number,
    baseSmooth: number,
  ): SmoothedSlot | null {
    if (!slot) return null;
    const age = nowMs - slot.lastSeenMs;
    if (age > 420) return null;

    const safeDt = Math.max(dt, 1 / 120);
    const raw = slot.rawTarget;
    const cur = slot.normPoints;

    const targetPalmX = (raw[0].x + raw[9].x) * 0.5;
    const targetPalmY = (raw[0].y + raw[9].y) * 0.5;
    const curPalmX = (cur[0].x + cur[9].x) * 0.5;
    const curPalmY = (cur[0].y + cur[9].y) * 0.5;
    const dist = Math.hypot(targetPalmX - curPalmX, targetPalmY - curPalmY);

    const factor = Math.min(0.92, baseSmooth + dist * 4.5);
    for (let i = 0; i < 21; i++) {
      cur[i].x += (raw[i].x - cur[i].x) * factor;
      cur[i].y += (raw[i].y - cur[i].y) * factor;
    }

    const newPalmX = (cur[0].x + cur[9].x) * 0.5;
    const newPalmY = (cur[0].y + cur[9].y) * 0.5;
    const instVx = (newPalmX - slot.prevPalmNorm.x) / safeDt;
    const instVy = (newPalmY - slot.prevPalmNorm.y) / safeDt;

    slot.vxNorm = slot.vxNorm * 0.35 + instVx * 0.65;
    slot.vyNorm = slot.vyNorm * 0.35 + instVy * 0.65;
    slot.prevPalmNorm.x = newPalmX;
    slot.prevPalmNorm.y = newPalmY;
    slot.alpha = age > 160 ? Math.max(0, 1 - (age - 160) / 260) : 1;
    return slot;
  }

  private mapNormToScreen(
    pt: Vec2,
    video: HTMLVideoElement,
    camRect: { x: number; y: number; w: number; h: number },
  ): Vec2 {
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const videoAspect = vw / vh;
    const rectAspect = camRect.w / Math.max(1, camRect.h);

    let drawW = camRect.w;
    let drawH = camRect.h;
    let offsetX = camRect.x;
    let offsetY = camRect.y;

    if (videoAspect > rectAspect) {
      drawH = camRect.h;
      drawW = drawH * videoAspect;
      offsetX = camRect.x - (drawW - camRect.w) * 0.5;
    } else {
      drawW = camRect.w;
      drawH = drawW / videoAspect;
      offsetY = camRect.y - (drawH - camRect.h) * 0.5;
    }
    return { x: offsetX + pt.x * drawW, y: offsetY + pt.y * drawH };
  }

  private buildHand(
    slot: SmoothedSlot,
    video: HTMLVideoElement,
    camRect: { x: number; y: number; w: number; h: number },
  ): TrackedPuppetHand {
    const screenPoints = slot.normPoints.map((p) => this.mapNormToScreen(p, video, camRect));
    const palmNorm = {
      x: (slot.normPoints[0].x + slot.normPoints[9].x) * 0.5,
      y: (slot.normPoints[0].y + slot.normPoints[9].y) * 0.5,
    };
    const palmScreen = {
      x: (screenPoints[0].x + screenPoints[9].x) * 0.5,
      y: (screenPoints[0].y + screenPoints[9].y) * 0.5,
    };
    const wrist = slot.normPoints[0];
    const tip = slot.normPoints[12];

    return {
      screenPoints,
      normPoints: slot.normPoints,
      palmScreen,
      palmNorm,
      vxNorm: slot.vxNorm,
      vyNorm: slot.vyNorm,
      speedNorm: Math.hypot(slot.vxNorm, slot.vyNorm),
      tiltAngle: Math.atan2(tip.y - wrist.y, tip.x - wrist.x),
      elevation: Math.max(0, Math.min(1, (0.86 - palmNorm.y) / 0.68)),
      alpha: slot.alpha,
    };
  }

  /**
   * Draws crystal-clear, minimalist Left (Body) & Right (Sword) control reticles
   * directly on the top webcam panel so the player sees exact zones immediately!
   */
  public drawControlZones(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    camRect: { x: number; y: number; w: number; h: number },
    frame: TwoHandPuppetFrame,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(camRect.x, camRect.y, camRect.w, camRect.h);
    ctx.clip();

    // Subtle center vertical split line
    ctx.strokeStyle = 'rgba(209, 173, 114, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(camRect.x + camRect.w * 0.5, camRect.y + 36);
    ctx.lineTo(camRect.x + camRect.w * 0.5, camRect.y + camRect.h - 24);
    ctx.stroke();
    ctx.setLineDash([]);

    const leftCenter = this.mapNormToScreen(LEFT_ANCHOR, video, camRect);
    const rightCenter = this.mapNormToScreen(RIGHT_ANCHOR, video, camRect);
    const ringR = Math.min(48, camRect.h * 0.24);

    // --- LEFT ZONE RETICLE (Body & Footwork) ---
    ctx.strokeStyle = frame.left ? 'rgba(184, 204, 220, 0.5)' : 'rgba(184, 204, 220, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(leftCenter.x, leftCenter.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Neutral deadzone inner circle
    ctx.strokeStyle = 'rgba(184, 204, 220, 0.25)';
    ctx.beginPath();
    ctx.arc(leftCenter.x, leftCenter.y, ringR * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // Directional micro labels around Left Ring
    ctx.font = '700 9.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(215, 228, 238, 0.72)';
    ctx.fillText('NHẢY', leftCenter.x, leftCenter.y - ringR - 10);
    ctx.fillText('CÚI', leftCenter.x, leftCenter.y + ringR + 10);
    ctx.textAlign = 'right';
    ctx.fillText('LÙI', leftCenter.x - ringR - 8, leftCenter.y);
    ctx.textAlign = 'left';
    ctx.fillText('TIẾN', leftCenter.x + ringR + 8, leftCenter.y);

    // Vector line from left neutral center to current left palm
    if (frame.left) {
      ctx.strokeStyle = 'rgba(184, 214, 236, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(leftCenter.x, leftCenter.y);
      ctx.lineTo(frame.left.palmScreen.x, frame.left.palmScreen.y);
      ctx.stroke();
    }

    // --- RIGHT ZONE RETICLE (Direct Sword Control) ---
    const isSlashing = frame.swordSwingSpeed > 0.38;
    ctx.strokeStyle = isSlashing
      ? 'rgba(240, 200, 120, 0.85)'
      : frame.right
        ? 'rgba(224, 204, 168, 0.5)'
        : 'rgba(224, 204, 168, 0.25)';
    ctx.lineWidth = isSlashing ? 2 : 1.4;
    ctx.beginPath();
    ctx.arc(rightCenter.x, rightCenter.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '700 9.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isSlashing ? '#f0cf84' : 'rgba(236, 222, 194, 0.72)';
    ctx.fillText('CHÉM CAO', rightCenter.x, rightCenter.y - ringR - 10);
    ctx.fillText('CHÉM THẤP', rightCenter.x, rightCenter.y + ringR + 10);
    ctx.fillText(isSlashing ? 'CHÉM!' : 'CHẮN', rightCenter.x, rightCenter.y);

    if (frame.right) {
      ctx.strokeStyle = isSlashing ? '#f0cf84' : 'rgba(224, 204, 168, 0.65)';
      ctx.lineWidth = isSlashing ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(rightCenter.x, rightCenter.y);
      ctx.lineTo(frame.right.palmScreen.x, frame.right.palmScreen.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  public drawSkeleton(
    ctx: CanvasRenderingContext2D,
    hand: TrackedPuppetHand,
    role: 'body' | 'sword',
    clipRect: { x: number; y: number; w: number; h: number },
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();

    ctx.globalAlpha = hand.alpha;
    const isHot = role === 'sword' && hand.speedNorm > 0.38;
    const col = isHot ? '#f0c878' : role === 'sword' ? '#e0cca8' : '#b8c9d6';

    ctx.lineWidth = isHot ? 4.5 : 3;
    ctx.strokeStyle = isHot
      ? 'rgba(240, 200, 120, 0.28)'
      : role === 'sword'
        ? 'rgba(224, 204, 168, 0.2)'
        : 'rgba(184, 201, 214, 0.2)';
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(hand.screenPoints[a].x, hand.screenPoints[a].y);
      ctx.lineTo(hand.screenPoints[b].x, hand.screenPoints[b].y);
    }
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = col;
    ctx.stroke();

    for (let i = 0; i < hand.screenPoints.length; i++) {
      const p = hand.screenPoints[i];
      const isTip = FINGERTIPS.includes(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, isTip ? 3.8 : 1.9, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#f7ecd6' : col;
      ctx.fill();
    }

    ctx.restore();
  }
}
