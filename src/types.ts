export interface Vec2 {
  x: number;
  y: number;
}

export type AiDifficulty = 'easy' | 'normal' | 'hard';

export interface TuningConfig {
  smoothing: number;       // 0.14 - 0.65 (spring/EMA response)
  swingSensitivity: number;// 0.60 - 1.80 (how easily fast swings deal damage)
  autoFace: boolean;       // Automatically face opponent
  aiDifficulty: AiDifficulty;
  showSkeleton: boolean;
  showStrings: boolean;
  mirrorCamera: boolean;
  audioEnabled: boolean;
}

export interface TrackedPuppetHand {
  screenPoints: Vec2[];
  normPoints: Vec2[];
  palmScreen: Vec2;
  /** Palm center in normalized [0..1] camera space */
  palmNorm: Vec2;
  vxNorm: number;
  vyNorm: number;
  speedNorm: number;
  /** Angle (radians) from wrist(0) to middle fingertip(12) for direct blade/body tilt */
  tiltAngle: number;
  /** 0 = bottom, 1 = top */
  elevation: number;
  alpha: number;
}

export interface TwoHandPuppetFrame {
  left: TrackedPuppetHand | null;
  right: TrackedPuppetHand | null;
  /** Direct body control from Left Hand */
  bodyMoveAxis: number;     // -1..+1 horizontal movement
  bodyElevation: number;    // 0 (crouch) .. 0.5 (neutral) .. 1 (jump/tall)
  torsoLean: number;        // -0.45..+0.45
  leftKickTriggered: boolean;
  jumpTriggered: boolean;
  /** Direct weapon-arm target in fighter-relative normalized offsets (-1..+1) from Right Hand */
  swordTargetRel: Vec2 | null;
  swordAngle: number | null;
  swordSwingSpeed: number;
  statusLabel: string;
}

export interface FighterAnchors {
  headTop: Vec2;
  leftShoulder: Vec2;
  rightShoulder: Vec2;
  offHand: Vec2;
  weaponElbow: Vec2;
  weaponHand: Vec2;
  weaponTip: Vec2;
  leadKnee: Vec2;
  center: Vec2;
}

export interface ArenaParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'spark' | 'slash' | 'ink' | 'petal';
  rotation: number;
  vRot: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}
