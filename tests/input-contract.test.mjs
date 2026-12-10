import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { assignControlRoles, fromDirectInput, toDirectInput, TrackingGate } from '../dist/inputContract.js';
import { TwoHandPuppetTracker } from '../dist/handTracker.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/tracking-sequences.json', import.meta.url), 'utf8'));
assert.equal(fixture.schemaVersion, 1);

const candidate = (index, palmX, handedness = null, handednessScore = 0) =>
  ({ index, palmX, handedness, handednessScore });
const observation = (timestampMs, bodySeen, swordSeen, ambiguous = false) =>
  ({ timestampMs, bodySeen, swordSeen, ambiguous });

test('input contract keeps source/timestamp and legacy intent fields', () => {
  const direct = {
    moveAxis: -0.5, bodyElevation: 0.2, torsoLean: 0.1, jump: true, kick: false,
    swordTargetRel: { x: 0.4, y: -0.2 }, swordAngleWorld: -1.1,
  };
  const intent = fromDirectInput('webcam', 1234, direct);
  assert.equal(intent.source, 'webcam');
  assert.equal(intent.timestampMs, 1234);
  assert.deepEqual(toDirectInput(intent), direct);
});

test('roles initialize in mirrored screen lanes, then follow reliable handedness through crossing', () => {
  const empty = { bodyX: null, swordX: null, bodyLabel: null, swordLabel: null };
  assert.deepEqual(assignControlRoles([
    candidate(0, 0.8), candidate(1, 0.2),
  ], empty), { bodyIndex: 1, swordIndex: 0, ambiguous: false });

  const history = { bodyX: 0.2, swordX: 0.8, bodyLabel: 'identity-A', swordLabel: 'identity-B' };
  assert.deepEqual(assignControlRoles([
    candidate(0, 0.72, 'identity-A', 0.94), candidate(1, 0.28, 'identity-B', 0.95),
  ], history), { bodyIndex: 0, swordIndex: 1, ambiguous: false });
  assert.deepEqual(assignControlRoles([
    candidate(0, 0.7, 'identity-A', 0.94),
  ], history), { bodyIndex: 0, swordIndex: null, ambiguous: false });
});

test('ambiguous center/crossing does not invent a control role', () => {
  const empty = { bodyX: null, swordX: null, bodyLabel: null, swordLabel: null };
  assert.equal(assignControlRoles([candidate(0, 0.5)], empty).ambiguous, true);
  assert.equal(assignControlRoles([candidate(0, 0.48), candidate(1, 0.52)], empty).ambiguous, true);
  const history = { bodyX: 0.3, swordX: 0.7, bodyLabel: null, swordLabel: null };
  assert.equal(assignControlRoles([candidate(0, 0.5), candidate(1, 0.5)], history).ambiguous, true);
});

test('tracker adapter applies mirror before role assignment and exposes inference observation', () => {
  const points = (x) => Array.from({ length: 21 }, (_, index) => ({
    x: x + (index % 3) * 0.001, y: 0.5 + (index % 4) * 0.001, z: 0,
  }));
  const tracker = new TwoHandPuppetTracker();
  tracker.landmarker = {
    detectForVideo: () => ({
      landmarks: [points(0.2), points(0.8)],
      handedness: [
        [{ categoryName: 'identity-A', score: 0.95 }],
        [{ categoryName: 'identity-B', score: 0.95 }],
      ],
    }),
  };
  const video = { readyState: 2, videoWidth: 640, videoHeight: 360, currentTime: 1 };
  const config = { smoothing: 0.34, mirrorCamera: false };
  const rect = { x: 0, y: 0, w: 640, h: 360 };
  const normal = tracker.update(video, rect, 1 / 60, 1000, config);
  assert.ok(normal.left.palmNorm.x < normal.right.palmNorm.x);
  assert.deepEqual(tracker.getObservation(), {
    timestampMs: 1000, bodySeen: true, swordSeen: true, ambiguous: false,
  });

  tracker.reset();
  video.currentTime = 2;
  const mirrored = tracker.update(video, rect, 1 / 60, 1100, { ...config, mirrorCamera: true });
  assert.ok(mirrored.left.palmNorm.x < mirrored.right.palmNorm.x);
  assert.ok(mirrored.left.palmNorm.x < 0.25);
});

test('incomplete landmark set is rejected before it can drive a role', () => {
  const tracker = new TwoHandPuppetTracker();
  const valid = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.5, z: 0 }));
  tracker.landmarker = {
    detectForVideo: () => ({ landmarks: [valid, valid.slice(0, 8)], handedness: [] }),
  };
  tracker.update(
    { readyState: 2, videoWidth: 640, videoHeight: 360, currentTime: 1 },
    { x: 0, y: 0, w: 640, h: 360 },
    1 / 60, 1000, { smoothing: 0.34, mirrorCamera: false },
  );
  assert.deepEqual(tracker.getObservation(), {
    timestampMs: 1000, bodySeen: true, swordSeen: false, ambiguous: false,
  });
});

test('worker frame result drives roles; stale result after reset is ignored', async () => {
  const tracker = new TwoHandPuppetTracker();
  const sent = [];
  tracker.worker = { postMessage: (message, transfer) => sent.push({ message, transfer }) };
  const previousCreateImageBitmap = globalThis.createImageBitmap;
  const bitmap = { close: () => {} };
  globalThis.createImageBitmap = async () => bitmap;
  try {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 360, currentTime: 1 };
    const rect = { x: 0, y: 0, w: 640, h: 360 };
    const config = { smoothing: 0.34, mirrorCamera: false };
    tracker.update(video, rect, 1 / 60, 1000, config);
    await Promise.resolve();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].transfer[0], bitmap);
    const points = (x) => Array.from({ length: 21 }, () => ({ x, y: 0.5 }));
    const result = { type: 'RESULT', generation: 0, timestampMs: 1000, durationMs: 20,
      landmarks: [points(0.2), points(0.8)], handedness: [] };
    tracker.handleWorkerMessage(result);
    assert.deepEqual(tracker.getObservation(), {
      timestampMs: 1000, bodySeen: true, swordSeen: true, ambiguous: false,
    });
    tracker.reset();
    tracker.handleWorkerMessage(result);
    assert.equal(tracker.getObservation(), null);
  } finally {
    if (previousCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = previousCreateImageBitmap;
  }
});

test('webcam starts paused, resumes after stable inference frames, and suppresses immediate combat', () => {
  const gate = new TrackingGate();
  gate.reset('webcam');
  assert.equal(gate.update(0, null).phase, 'LOST');
  let status;
  for (let time = 100; time <= 100 + fixture.reacquireDurationMs; time += fixture.reacquireStepMs) {
    status = gate.update(time, observation(time, true, true));
  }
  assert.equal(status.phase, 'VALID');
  assert.equal(status.paused, false);
  assert.equal(status.combatSuppressed, true);
  assert.equal(gate.update(1050, observation(1050, true, true)).combatSuppressed, true);
  assert.equal(gate.update(1350, observation(1350, true, true)).combatSuppressed, false);
});

test('one or both missing/stale hands neutralize input and pause after their grace', () => {
  const gate = new TrackingGate();
  gate.reset('webcam');
  for (let time = 0; time <= 900; time += fixture.reacquireStepMs) {
    gate.update(time, observation(time, true, true));
  }
  assert.equal(gate.isPaused(), false);
  const oneMissingAt = 950;
  gate.update(oneMissingAt, observation(oneMissingAt, true, false));
  const degraded = gate.update(oneMissingAt + fixture.staleInputMs + 1, null);
  assert.equal(degraded.phase, 'DEGRADED');
  assert.equal(degraded.swordFresh, false);
  assert.equal(gate.update(oneMissingAt + fixture.oneMissingPauseMs, null).paused, true);

  gate.reset('webcam');
  for (let time = 0; time <= 900; time += fixture.reacquireStepMs) {
    gate.update(time, observation(time, true, true));
  }
  const lastSeen = 900;
  assert.equal(gate.update(lastSeen + fixture.bothMissingPauseMs, null).paused, true);
});

test('reacquire resets after interruption, and keyboard switch discards stale webcam pause', () => {
  const gate = new TrackingGate();
  gate.reset('webcam');
  gate.update(0, observation(0, true, true));
  gate.update(33, observation(33, true, true));
  assert.equal(gate.update(66, observation(66, false, true)).phase, 'LOST');
  assert.equal(gate.update(99, observation(99, true, true)).phase, 'REACQUIRING');
  gate.reset('keyboard');
  const keyboard = gate.update(5000, null);
  assert.equal(keyboard.phase, 'VALID');
  assert.equal(keyboard.paused, false);
  assert.equal(keyboard.combatSuppressed, false);
});
