import type { DirectPuppetInput } from './fighter.js';
import type { Vec2 } from './types.js';

export type InputSource = 'webcam' | 'keyboard' | 'ai';
export type TrackingPhase = 'VALID' | 'DEGRADED' | 'LOST' | 'REACQUIRING';

export interface TimestampedInput {
  source: InputSource;
  timestampMs: number;
  tracking: TrackingStatus | null;
  body: {
    moveAxis: number;
    elevation: number;
    lean: number;
  };
  weapon: {
    targetRel: Vec2 | null;
    angleWorld: number | null;
  };
  actions: { jump: boolean; kick: boolean };
}

export function fromDirectInput(
  source: InputSource,
  timestampMs: number,
  input: DirectPuppetInput,
  tracking: TrackingStatus | null = null,
): TimestampedInput {
  return {
    source,
    timestampMs,
    tracking,
    body: { moveAxis: input.moveAxis, elevation: input.bodyElevation, lean: input.torsoLean },
    weapon: { targetRel: input.swordTargetRel, angleWorld: input.swordAngleWorld },
    actions: { jump: input.jump, kick: input.kick },
  };
}

export function toDirectInput(intent: TimestampedInput): DirectPuppetInput {
  return {
    moveAxis: intent.body.moveAxis,
    bodyElevation: intent.body.elevation,
    torsoLean: intent.body.lean,
    jump: intent.actions.jump,
    kick: intent.actions.kick,
    swordTargetRel: intent.weapon.targetRel,
    swordAngleWorld: intent.weapon.angleWorld,
  };
}

export interface HandCandidate {
  index: number;
  /** Palm x after the configured mirror transform. */
  palmX: number;
  /** Opaque MediaPipe identity label. It does not decide the initial control role. */
  handedness: string | null;
  handednessScore: number;
}

export interface RoleHistory {
  bodyX: number | null;
  swordX: number | null;
  bodyLabel: string | null;
  swordLabel: string | null;
}

export interface RoleAssignment {
  bodyIndex: number | null;
  swordIndex: number | null;
  ambiguous: boolean;
}

const reliableLabel = (candidate: HandCandidate): string | null =>
  candidate.handednessScore >= 0.75 ? candidate.handedness : null;

export function assignControlRoles(
  candidates: HandCandidate[],
  history: RoleHistory,
): RoleAssignment {
  if (candidates.length === 0) return { bodyIndex: null, swordIndex: null, ambiguous: false };

  if (candidates.length === 1) {
    const candidate = candidates[0];
    const label = reliableLabel(candidate);
    if (label && history.bodyLabel === label && history.swordLabel !== label) {
      return { bodyIndex: candidate.index, swordIndex: null, ambiguous: false };
    }
    if (label && history.swordLabel === label && history.bodyLabel !== label) {
      return { bodyIndex: null, swordIndex: candidate.index, ambiguous: false };
    }
    if (history.bodyX !== null && history.swordX !== null) {
      const bodyDistance = Math.abs(candidate.palmX - history.bodyX);
      const swordDistance = Math.abs(candidate.palmX - history.swordX);
      if (Math.abs(bodyDistance - swordDistance) >= 0.08) {
        return bodyDistance < swordDistance
          ? { bodyIndex: candidate.index, swordIndex: null, ambiguous: false }
          : { bodyIndex: null, swordIndex: candidate.index, ambiguous: false };
      }
    }
    if (candidate.palmX <= 0.42) return { bodyIndex: candidate.index, swordIndex: null, ambiguous: false };
    if (candidate.palmX >= 0.58) return { bodyIndex: null, swordIndex: candidate.index, ambiguous: false };
    return { bodyIndex: null, swordIndex: null, ambiguous: true };
  }

  const [a, b] = candidates;
  const aLabel = reliableLabel(a);
  const bLabel = reliableLabel(b);
  if (history.bodyLabel && history.swordLabel && history.bodyLabel !== history.swordLabel &&
      aLabel && bLabel && aLabel !== bLabel) {
    if (aLabel === history.bodyLabel && bLabel === history.swordLabel) {
      return { bodyIndex: a.index, swordIndex: b.index, ambiguous: false };
    }
    if (bLabel === history.bodyLabel && aLabel === history.swordLabel) {
      return { bodyIndex: b.index, swordIndex: a.index, ambiguous: false };
    }
  }

  if (history.bodyX !== null && history.swordX !== null) {
    const same = Math.abs(a.palmX - history.bodyX) + Math.abs(b.palmX - history.swordX);
    const swapped = Math.abs(b.palmX - history.bodyX) + Math.abs(a.palmX - history.swordX);
    if (Math.abs(same - swapped) < 0.06) {
      return { bodyIndex: null, swordIndex: null, ambiguous: true };
    }
    return same < swapped
      ? { bodyIndex: a.index, swordIndex: b.index, ambiguous: false }
      : { bodyIndex: b.index, swordIndex: a.index, ambiguous: false };
  }

  if (Math.abs(a.palmX - b.palmX) < 0.08) {
    return { bodyIndex: null, swordIndex: null, ambiguous: true };
  }
  return a.palmX < b.palmX
    ? { bodyIndex: a.index, swordIndex: b.index, ambiguous: false }
    : { bodyIndex: b.index, swordIndex: a.index, ambiguous: false };
}

export interface HandObservation {
  timestampMs: number;
  bodySeen: boolean;
  swordSeen: boolean;
  ambiguous: boolean;
}

export interface TrackingStatus {
  phase: TrackingPhase;
  paused: boolean;
  bodyFresh: boolean;
  swordFresh: boolean;
  justResumed: boolean;
  combatSuppressed: boolean;
  resumeRemainingMs: number;
}

/** Pure-time state machine: call once per render frame, with new observations only after inference. */
export class TrackingGate {
  private source: InputSource = 'keyboard';
  private lastObservationMs = -Infinity;
  private bodySeenMs = -Infinity;
  private swordSeenMs = -Infinity;
  private reacquireStartMs = -Infinity;
  private reacquireFrames = 0;
  private resumeMs = -Infinity;
  private paused = false;

  public reset(source: InputSource): void {
    this.source = source;
    this.lastObservationMs = -Infinity;
    this.bodySeenMs = -Infinity;
    this.swordSeenMs = -Infinity;
    this.reacquireStartMs = -Infinity;
    this.reacquireFrames = 0;
    this.resumeMs = -Infinity;
    this.paused = source === 'webcam';
  }

  public isPaused(): boolean { return this.paused; }

  public update(nowMs: number, observation: HandObservation | null): TrackingStatus {
    if (this.source !== 'webcam') {
      return {
        phase: 'VALID', paused: false, bodyFresh: true, swordFresh: true,
        justResumed: false, combatSuppressed: false, resumeRemainingMs: 0,
      };
    }

    const newObservation = observation !== null && observation.timestampMs > this.lastObservationMs;
    if (newObservation && observation) {
      this.lastObservationMs = observation.timestampMs;
      if (!observation.ambiguous && observation.bodySeen) this.bodySeenMs = observation.timestampMs;
      if (!observation.ambiguous && observation.swordSeen) this.swordSeenMs = observation.timestampMs;
    }
    const ambiguousNow = observation?.ambiguous === true && nowMs - observation.timestampMs <= 150;
    const bodyFresh = !ambiguousNow && nowMs - this.bodySeenMs <= 150;
    const swordFresh = !ambiguousNow && nowMs - this.swordSeenMs <= 150;
    const bothFresh = bodyFresh && swordFresh;
    let justResumed = false;

    if (!this.paused) {
      if (nowMs - this.bodySeenMs >= 600 || nowMs - this.swordSeenMs >= 600 ||
          (nowMs - this.bodySeenMs >= 250 && nowMs - this.swordSeenMs >= 250)) {
        this.paused = true;
        this.reacquireFrames = 0;
        this.reacquireStartMs = -Infinity;
      }
    }

    if (this.paused) {
      if (bothFresh && newObservation && observation?.bodySeen && observation.swordSeen && !observation.ambiguous) {
        if (this.reacquireFrames === 0) this.reacquireStartMs = nowMs;
        this.reacquireFrames++;
      } else if (!bothFresh || (newObservation && (!observation?.bodySeen || !observation.swordSeen || observation.ambiguous))) {
        this.reacquireFrames = 0;
        this.reacquireStartMs = -Infinity;
      }
      if (bothFresh && this.reacquireFrames >= 8 && nowMs - this.reacquireStartMs >= 800) {
        this.paused = false;
        this.resumeMs = nowMs;
        justResumed = true;
      }
    }

    const phase: TrackingPhase = this.paused
      ? this.reacquireFrames > 0 && bothFresh ? 'REACQUIRING' : 'LOST'
      : bothFresh ? 'VALID' : 'DEGRADED';
    return {
      phase,
      paused: this.paused,
      bodyFresh,
      swordFresh,
      justResumed,
      combatSuppressed: !this.paused && nowMs - this.resumeMs < 300,
      resumeRemainingMs: this.paused && this.reacquireFrames > 0
        ? Math.max(0, 800 - (nowMs - this.reacquireStartMs)) : 0,
    };
  }
}
