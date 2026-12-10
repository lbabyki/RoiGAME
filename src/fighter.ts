import type {
  AiDifficulty,
  FighterAnchors,
  TwoHandPuppetFrame,
  Vec2,
} from './types.js';

export interface MartialPalette {
  name: string;
  clothDark: string;
  clothMid: string;
  clothAccent: string;
  rimLight: string;
  metalDark: string;
  metalLight: string;
  trailOuter: string;
  trailInner: string;
  stringLeft: string;
  stringRight: string;
}

export const P1_PALETTE: MartialPalette = {
  name: 'BẠCH KIẾM',
  clothDark: '#161b26',
  clothMid: '#2a3342',
  clothAccent: '#8e2420',
  rimLight: '#e8c488',
  metalDark: '#5b6673',
  metalLight: '#edf3fa',
  trailOuter: 'rgba(222, 200, 162, 0.38)',
  trailInner: '#faf4e6',
  stringLeft: 'rgba(188, 208, 224, 0.62)',
  stringRight: 'rgba(240, 218, 174, 0.78)',
};

export const CPU_PALETTE: MartialPalette = {
  name: 'XÍCH TƯỚNG',
  clothDark: '#191214',
  clothMid: '#4f181a',
  clothAccent: '#a82b24',
  rimLight: '#d98a54',
  metalDark: '#383033',
  metalLight: '#d1c2b6',
  trailOuter: 'rgba(186, 46, 36, 0.42)',
  trailInner: '#f7c8a4',
  stringLeft: 'rgba(170, 72, 62, 0.25)',
  stringRight: 'rgba(185, 82, 68, 0.32)',
};

export interface DirectPuppetInput {
  moveAxis: number;          // -1..+1
  bodyElevation: number;     // 0 (crouch) .. 0.5 (neutral) .. 1 (tall)
  torsoLean: number;         // -0.45..+0.45
  jump: boolean;
  kick: boolean;
  /** Target sword hand offset in local facing space (normalized -1..+1), null = natural guard */
  swordTargetRel: Vec2 | null;
  /** Desired world/screen blade angle (radians), null = auto-follow arm */
  swordAngleWorld: number | null;
}

export interface BladeSegment {
  hilt: Vec2;
  tip: Vec2;
  tipSpeed: number; // world px/s
  isDangerous: boolean;
}

function solve2BoneIK(
  root: Vec2,
  target: Vec2,
  l1: number,
  l2: number,
  bendDir: number,
): Vec2 {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const dist = Math.max(0.001, Math.min(l1 + l2 - 0.5, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx);
  const cosAngle = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const angle = a + bendDir * Math.acos(cosAngle);
  return {
    x: root.x + Math.cos(angle) * l1,
    y: root.y + Math.sin(angle) * l1,
  };
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return current + diff * t;
}

export class PuppetDuelist {
  public readonly isPlayer: boolean;
  public readonly palette: MartialPalette;
  public readonly bladeLength: number;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1;
  public isGrounded = true;

  public hp = 100;
  public displayHp = 100;
  public comboCount = 0;
  public comboTimer = 0;
  public isKO = false;

  // Live physical joint state (smoothly driven by 2 hands or AI)
  public crouchAmount = 0;    // 0..1 (1 = deep crouch to dodge high slashes!)
  public leanAmount = 0;      // -0.45..+0.45
  public weaponHandLocal: Vec2 = { x: 26, y: -78 };
  public bladeAngleLocal = -0.85;
  public kickTimer = 0;
  public kickHasHit = false;

  // Combat timers
  public hitstunTimer = 0;
  public staggerTimer = 0;    // After getting parried/clashed
  public hitFlash = 0;
  public swordHitCd = 0;      // Cooldown between consecutive hits from one swing
  public clashCd = 0;
  public whooshCd = 0;

  // Live blade physics & calligraphic trail
  public tipWorld: Vec2 = { x: 0, y: 0 };
  public hiltWorld: Vec2 = { x: 0, y: 0 };
  public prevTipWorld: Vec2 = { x: 0, y: 0 };
  public tipSpeed = 0;
  private tipTrail: Array<{ tip: Vec2; hilt: Vec2; alpha: number }> = [];

  private animPhase = 0;
  private clothWave = 0;

  // AI physical puppeteering state
  private aiPhase: 'stalk' | 'windup' | 'strike' | 'recover' | 'guard' = 'stalk';
  private aiTimer = 0.5;
  private aiAttackStyle: 'high' | 'mid' | 'low' | 'thrust' = 'mid';
  private aiTargetSwordRel: Vec2 = { x: 0.35, y: -0.2 };
  private aiTargetBladeLocal = -0.85;

  private anchors: FighterAnchors = {
    headTop: { x: 0, y: 0 },
    leftShoulder: { x: 0, y: 0 },
    rightShoulder: { x: 0, y: 0 },
    offHand: { x: 0, y: 0 },
    weaponElbow: { x: 0, y: 0 },
    weaponHand: { x: 0, y: 0 },
    weaponTip: { x: 0, y: 0 },
    leadKnee: { x: 0, y: 0 },
    center: { x: 0, y: 0 },
  };

  constructor(isPlayer: boolean, startX: number, groundY: number) {
    this.isPlayer = isPlayer;
    this.palette = isPlayer ? P1_PALETTE : CPU_PALETTE;
    this.bladeLength = isPlayer ? 76 : 82;
    this.x = startX;
    this.y = groundY;
    this.facing = isPlayer ? 1 : -1;
    this.computeJoints(0);
    this.prevTipWorld = { ...this.tipWorld };
  }

  public reset(startX: number, groundY: number): void {
    this.x = startX;
    this.y = groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.isPlayer ? 1 : -1;
    this.isGrounded = true;
    this.hp = 100;
    this.displayHp = 100;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.isKO = false;
    this.crouchAmount = 0;
    this.leanAmount = 0;
    this.weaponHandLocal = { x: 26, y: -78 };
    this.bladeAngleLocal = -0.85;
    this.kickTimer = 0;
    this.hitstunTimer = 0;
    this.staggerTimer = 0;
    this.hitFlash = 0;
    this.swordHitCd = 0;
    this.clashCd = 0;
    this.tipTrail = [];
    this.aiPhase = 'stalk';
    this.aiTimer = 0.55;
    this.computeJoints(0);
    this.prevTipWorld = { ...this.tipWorld };
  }

  public getAnchors(): FighterAnchors {
    return this.anchors;
  }

  /** Dynamic hurtbox that actually shrinks when you crouch/duck! */
  public getHurtbox(): { x: number; y: number; w: number; h: number } {
    const h = 122 - this.crouchAmount * 36;
    return {
      x: this.x - 20 + this.facing * this.leanAmount * 22,
      y: this.y - h,
      w: 40,
      h: h - 2,
    };
  }

  public getBladeSegment(swingSensitivity: number): BladeSegment {
    const threshold = 290 / Math.max(0.5, swingSensitivity);
    return {
      hilt: this.hiltWorld,
      tip: this.tipWorld,
      tipSpeed: this.tipSpeed,
      isDangerous:
        !this.isKO &&
        this.hitstunTimer <= 0 &&
        this.staggerTimer <= 0 &&
        this.swordHitCd <= 0 &&
        this.tipSpeed > threshold,
    };
  }

  public getActiveKickPoint(): Vec2 | null {
    if (this.kickTimer > 0.08 && this.kickTimer < 0.22 && !this.kickHasHit) {
      return {
        x: this.x + this.facing * 64,
        y: this.y - 36,
      };
    }
    return null;
  }

  public applyHit(
    damage: number,
    knockbackX: number,
    knockbackY: number,
    attacker: PuppetDuelist,
  ): 'hit' | 'ko' {
    if (this.isKO) return 'hit';
    this.hp = Math.max(0, this.hp - damage);
    this.hitFlash = 0.14;
    this.vx = knockbackX;
    this.vy = knockbackY;
    if (knockbackY < -90) this.isGrounded = false;

    attacker.comboCount++;
    attacker.comboTimer = 1.65;

    if (this.hp <= 0) {
      this.isKO = true;
      this.vx = knockbackX * 1.15;
      this.vy = -310;
      this.isGrounded = false;
      return 'ko';
    }
    this.hitstunTimer = 0.24;
    return 'hit';
  }

  public applyClashRecoil(pushDir: number, staggered: boolean): void {
    this.clashCd = 0.26;
    this.swordHitCd = 0.24;
    this.vx = pushDir * 190;
    if (staggered) {
      this.staggerTimer = 0.42;
    }
  }

  /** Physical puppeteering AI that winds up & swings its sword organically */
  public computeAIInput(
    opponent: PuppetDuelist,
    dt: number,
    difficulty: AiDifficulty,
  ): DirectPuppetInput {
    const input: DirectPuppetInput = {
      moveAxis: 0,
      bodyElevation: 0.52,
      torsoLean: 0.04,
      jump: false,
      kick: false,
      swordTargetRel: { ...this.aiTargetSwordRel },
      swordAngleWorld: null,
    };

    if (this.isKO || opponent.isKO) return input;

    const dx = opponent.x - this.x;
    const dist = Math.abs(dx);
    const dir = Math.sign(dx) || -1;
    const pace = difficulty === 'hard' ? 1.35 : difficulty === 'easy' ? 0.65 : 0.98;

    this.aiTimer -= dt * pace;

    if (this.aiPhase === 'stalk') {
      // Natural guard stance
      this.aiTargetSwordRel = { x: 0.35, y: -0.15 };
      this.aiTargetBladeLocal = -1.05;

      if (dist > 142) input.moveAxis = dir * 0.72;
      else if (dist < 78) input.moveAxis = -dir * 0.55;

      if (this.aiTimer <= 0) {
        if (dist < 150) {
          const r = Math.random();
          if (r < 0.22) {
            this.aiPhase = 'guard';
            this.aiTimer = 0.45 + Math.random() * 0.3;
          } else {
            this.aiPhase = 'windup';
            this.aiTimer = difficulty === 'hard' ? 0.24 : difficulty === 'easy' ? 0.46 : 0.34;
            this.aiAttackStyle =
              r < 0.48 ? 'high' : r < 0.74 ? 'mid' : r < 0.9 ? 'low' : 'thrust';
          }
        } else {
          this.aiTimer = 0.28;
        }
      }
    } else if (this.aiPhase === 'guard') {
      // Hold blade vertically to clash/block player's slashes!
      this.aiTargetSwordRel = { x: 0.45, y: -0.25 };
      this.aiTargetBladeLocal = -1.52;
      input.torsoLean = -0.14;
      if (this.aiTimer <= 0) {
        this.aiPhase = 'stalk';
        this.aiTimer = 0.35;
      }
    } else if (this.aiPhase === 'windup') {
      // Clear readable telegraph pose so player can duck, jump, or clash!
      input.torsoLean = -0.24;
      if (this.aiAttackStyle === 'high') {
        this.aiTargetSwordRel = { x: -0.45, y: -0.95 };
        this.aiTargetBladeLocal = -2.45;
      } else if (this.aiAttackStyle === 'low') {
        this.aiTargetSwordRel = { x: -0.4, y: 0.4 };
        this.aiTargetBladeLocal = 1.9;
        input.bodyElevation = 0.25;
      } else if (this.aiAttackStyle === 'thrust') {
        this.aiTargetSwordRel = { x: -0.6, y: -0.1 };
        this.aiTargetBladeLocal = -0.05;
      } else {
        this.aiTargetSwordRel = { x: -0.5, y: -0.55 };
        this.aiTargetBladeLocal = -2.1;
      }

      if (this.aiTimer <= 0) {
        this.aiPhase = 'strike';
        this.aiTimer = 0.22;
        if (dist > 95) input.moveAxis = dir * 0.95;
      }
    } else if (this.aiPhase === 'strike') {
      // Fast physical sword sweep!
      input.torsoLean = 0.28;
      if (this.aiAttackStyle === 'high') {
        this.aiTargetSwordRel = { x: 1.05, y: 0.35 };
        this.aiTargetBladeLocal = 0.65;
      } else if (this.aiAttackStyle === 'low') {
        this.aiTargetSwordRel = { x: 1.0, y: -0.45 };
        this.aiTargetBladeLocal = -1.1;
        input.bodyElevation = 0.25;
      } else if (this.aiAttackStyle === 'thrust') {
        this.aiTargetSwordRel = { x: 1.15, y: -0.1 };
        this.aiTargetBladeLocal = 0.04;
      } else {
        this.aiTargetSwordRel = { x: 1.05, y: 0.1 };
        this.aiTargetBladeLocal = 0.32;
      }

      if (this.aiTimer <= 0) {
        this.aiPhase = 'recover';
        this.aiTimer = 0.35 + Math.random() * 0.25;
      }
    } else if (this.aiPhase === 'recover') {
      this.aiTargetSwordRel = { x: 0.45, y: 0.05 };
      this.aiTargetBladeLocal = -0.6;
      if (this.aiTimer <= 0) {
        this.aiPhase = 'stalk';
        this.aiTimer = 0.3 + Math.random() * 0.35;
      }
    }

    input.swordTargetRel = { ...this.aiTargetSwordRel };
    // Convert local desired blade angle into world angle
    input.swordAngleWorld =
      this.facing === 1 ? this.aiTargetBladeLocal : Math.PI - this.aiTargetBladeLocal;
    return input;
  }

  public update(
    dt: number,
    opponent: PuppetDuelist,
    groundY: number,
    arenaLeft: number,
    arenaRight: number,
    input: DirectPuppetInput,
    autoFace: boolean,
    callbacks: { onWhoosh: (pitch: number) => void; onJump: () => void },
  ): void {
    const safeDt = Math.min(dt, 0.05);
    this.animPhase += safeDt * 6.5;
    this.clothWave += safeDt * 9.5;

    this.hitFlash = Math.max(0, this.hitFlash - safeDt);
    this.hitstunTimer = Math.max(0, this.hitstunTimer - safeDt);
    this.staggerTimer = Math.max(0, this.staggerTimer - safeDt);
    this.swordHitCd = Math.max(0, this.swordHitCd - safeDt);
    this.clashCd = Math.max(0, this.clashCd - safeDt);
    this.whooshCd = Math.max(0, this.whooshCd - safeDt);

    if (this.kickTimer > 0) {
      this.kickTimer = Math.max(0, this.kickTimer - safeDt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= safeDt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    if (this.displayHp > this.hp) {
      this.displayHp = Math.max(this.hp, this.displayHp - safeDt * 34);
    } else {
      this.displayHp = this.hp;
    }

    // Auto-face opponent cleanly
    if (autoFace && !this.isKO && !opponent.isKO) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    const canAct = !this.isKO && this.hitstunTimer <= 0 && this.staggerTimer <= 0;

    if (canAct) {
      // Smooth agile footwork
      if (Math.abs(input.moveAxis) > 0.04) {
        const targetVx = input.moveAxis * 330;
        this.vx += (targetVx - this.vx) * Math.min(1, safeDt * 14);
      } else {
        this.vx *= Math.exp(-13 * safeDt);
      }

      // Direct crouch / stand height from Left Hand elevation
      const targetCrouch =
        input.bodyElevation < 0.4 ? Math.min(1, (0.4 - input.bodyElevation) / 0.35) : 0;
      this.crouchAmount += (targetCrouch - this.crouchAmount) * Math.min(1, safeDt * 14);

      // Direct torso lean
      this.leanAmount += (input.torsoLean - this.leanAmount) * Math.min(1, safeDt * 12);

      // Agile Jump
      if (input.jump && this.isGrounded) {
        this.vy = -560;
        this.isGrounded = false;
        callbacks.onJump();
      }

      // Quick off-hand martial kick
      if (input.kick && this.kickTimer <= 0 && this.isGrounded) {
        this.kickTimer = 0.28;
        this.kickHasHit = false;
        this.vx += this.facing * 150;
        callbacks.onWhoosh(0.88);
      }

      // Direct Sword Arm & Blade Joint Tracking!
      const shoulderY = -96 + this.crouchAmount * 30;
      const shoulderX = 4 + this.leanAmount * 22;
      let targetHandX = shoulderX + 24;
      let targetHandY = shoulderY + 18;
      let targetBladeLocal = -0.9;

      if (input.swordTargetRel) {
        // Map normalized relative input (-1..+1) into agile reach around shoulder
        const relX = this.isPlayer ? input.swordTargetRel.x * this.facing : input.swordTargetRel.x;
        targetHandX = shoulderX + 18 + relX * 44;
        targetHandY = shoulderY + 14 + input.swordTargetRel.y * 48;

        // Clamp hand to realistic 2-bone arm reach (46px)
        const dx = targetHandX - shoulderX;
        const dy = targetHandY - shoulderY;
        const d = Math.hypot(dx, dy);
        if (d > 46) {
          targetHandX = shoulderX + (dx / d) * 46;
          targetHandY = shoulderY + (dy / d) * 46;
        }

        if (input.swordAngleWorld !== null) {
          targetBladeLocal =
            this.facing === 1 ? input.swordAngleWorld : Math.PI - input.swordAngleWorld;
        } else {
          targetBladeLocal = Math.atan2(targetHandY - shoulderY, targetHandX - shoulderX);
        }
      }

      // Ultra-responsive joint follow speed (feels snappy like real marionette strings!)
      const armFollow = Math.min(1, safeDt * 28);
      this.weaponHandLocal.x += (targetHandX - this.weaponHandLocal.x) * armFollow;
      this.weaponHandLocal.y += (targetHandY - this.weaponHandLocal.y) * armFollow;
      this.bladeAngleLocal = lerpAngle(this.bladeAngleLocal, targetBladeLocal, Math.min(1, safeDt * 24));
    } else {
      // Staggered / hitstun / KO passive physics
      this.vx *= Math.exp(-6.5 * safeDt);
      this.crouchAmount *= Math.exp(-6 * safeDt);
      this.leanAmount += (-0.35 - this.leanAmount) * Math.min(1, safeDt * 10);
      this.bladeAngleLocal = lerpAngle(this.bladeAngleLocal, -2.35, Math.min(1, safeDt * 8));
    }

    // Gravity & ground
    this.vy += 1550 * safeDt;
    this.x += this.vx * safeDt;
    this.y += this.vy * safeDt;

    if (this.y >= groundY) {
      this.y = groundY;
      this.vy = 0;
      this.isGrounded = true;
    }

    this.x = Math.max(arenaLeft, Math.min(arenaRight, this.x));

    // Pushbox separation
    if (!this.isKO && !opponent.isKO) {
      const minSep = 54;
      const dx = this.x - opponent.x;
      if (Math.abs(dx) < minSep && Math.abs(this.y - opponent.y) < 78) {
        const push = (minSep - Math.abs(dx)) * 0.5;
        const sign = dx === 0 ? (this.isPlayer ? -1 : 1) : Math.sign(dx);
        this.x = Math.max(arenaLeft, Math.min(arenaRight, this.x + sign * push));
      }
    }

    // Update exact world joints & measure live sword tip speed!
    this.prevTipWorld = { ...this.tipWorld };
    this.computeJoints(safeDt);

    const tipDist = Math.hypot(
      this.tipWorld.x - this.prevTipWorld.x,
      this.tipWorld.y - this.prevTipWorld.y,
    );
    const instSpeed = tipDist / Math.max(0.008, safeDt);
    this.tipSpeed = this.tipSpeed * 0.35 + instSpeed * 0.65;

    // Play crisp katana air-whoosh when player swings fast!
    if (canAct && this.tipSpeed > 620 && this.whooshCd <= 0) {
      this.whooshCd = 0.24;
      callbacks.onWhoosh(0.9 + Math.min(0.5, (this.tipSpeed - 620) / 1400));
    }

    // Record live calligraphic sword trail when moving fast
    if (!this.isKO && this.tipSpeed > 240) {
      this.tipTrail.push({
        tip: { ...this.tipWorld },
        hilt: { ...this.hiltWorld },
        alpha: Math.min(1, (this.tipSpeed - 210) / 620),
      });
      if (this.tipTrail.length > 9) this.tipTrail.shift();
    } else if (this.tipTrail.length > 0) {
      this.tipTrail.shift();
    }
    for (const seg of this.tipTrail) {
      seg.alpha *= 0.84;
    }
  }

  private getPoseLocal() {
    const breathe = this.isGrounded ? Math.sin(this.animPhase) * 1.8 : 0;
    const walkStride =
      this.isGrounded && Math.abs(this.vx) > 25
        ? Math.sin(this.animPhase * 2.2) * Math.min(20, Math.abs(this.vx) * 0.08)
        : 0;

    const crouchDrop = this.crouchAmount * 30;
    const leanPx = this.leanAmount * 24;

    if (this.isKO) {
      const hip = { x: -10, y: -14 };
      const shoulder = { x: -48, y: -18 };
      const head = { x: -64, y: -20 };
      const backFoot = { x: 10, y: 0 };
      const frontFoot = { x: 28, y: -4 };
      const weaponHand = { x: -30, y: -6 };
      const offHand = { x: -18, y: -10 };
      return { hip, shoulder, head, backFoot, frontFoot, weaponHand, offHand };
    }

    const hip: Vec2 = { x: 0, y: -56 + crouchDrop + breathe };
    const shoulder: Vec2 = { x: 4 + leanPx, y: -96 + crouchDrop + breathe };
    const head: Vec2 = { x: 6 + leanPx * 1.15, y: -114 + crouchDrop + breathe };

    let backFoot: Vec2 = { x: -24 - crouchDrop * 0.35 - walkStride, y: 0 };
    let frontFoot: Vec2 = { x: 24 + crouchDrop * 0.35 + walkStride, y: 0 };

    if (!this.isGrounded) {
      backFoot = { x: -16, y: -14 };
      frontFoot = { x: 20, y: -22 };
    } else if (this.kickTimer > 0) {
      const k = Math.sin((this.kickTimer / 0.28) * Math.PI);
      frontFoot = { x: 24 + 44 * k, y: -38 * k };
      backFoot = { x: -20, y: 0 };
    }

    const offHand: Vec2 = {
      x: shoulder.x - 14 - leanPx * 0.3,
      y: shoulder.y + 24 + Math.sin(this.animPhase) * 2,
    };

    return {
      hip,
      shoulder,
      head,
      backFoot,
      frontFoot,
      weaponHand: this.weaponHandLocal,
      offHand,
    };
  }

  private computeJoints(_dt: number): void {
    const f = this.facing;
    const p = this.getPoseLocal();
    const weaponElbowLocal = solve2BoneIK(p.shoulder, p.weaponHand, 24, 24, 1);
    const frontKneeLocal = solve2BoneIK(p.hip, p.frontFoot, 30, 30, -1);

    const tipLocalX = p.weaponHand.x + Math.cos(this.bladeAngleLocal) * this.bladeLength;
    const tipLocalY = p.weaponHand.y + Math.sin(this.bladeAngleLocal) * this.bladeLength;

    this.hiltWorld = { x: this.x + f * p.weaponHand.x, y: this.y + p.weaponHand.y };
    this.tipWorld = { x: this.x + f * tipLocalX, y: this.y + tipLocalY };

    this.anchors = {
      headTop: { x: this.x + f * p.head.x, y: this.y + p.head.y - 16 },
      leftShoulder: { x: this.x + f * (p.shoulder.x - 8), y: this.y + p.shoulder.y },
      rightShoulder: { x: this.x + f * (p.shoulder.x + 8), y: this.y + p.shoulder.y },
      offHand: { x: this.x + f * p.offHand.x, y: this.y + p.offHand.y },
      weaponElbow: { x: this.x + f * weaponElbowLocal.x, y: this.y + weaponElbowLocal.y },
      weaponHand: { ...this.hiltWorld },
      weaponTip: { ...this.tipWorld },
      leadKnee: { x: this.x + f * frontKneeLocal.x, y: this.y + frontKneeLocal.y },
      center: { x: this.x + f * p.hip.x, y: this.y + p.hip.y - 20 },
    };
  }

  /** Draws live calligraphic sword ribbon + athletic backlit martial artist */
  public draw(ctx: CanvasRenderingContext2D, groundY: number, timeSec: number): void {
    const f = this.facing;
    const pal = this.palette;
    const p = this.getPoseLocal();

    // 1. Live Calligraphic Sword Trail (world space, behind/around fighter)
    if (this.tipTrail.length >= 2) {
      ctx.save();
      for (let i = 1; i < this.tipTrail.length; i++) {
        const a = this.tipTrail[i - 1];
        const b = this.tipTrail[i];
        const frac = i / this.tipTrail.length;
        ctx.globalAlpha = b.alpha * frac * 0.75;
        ctx.fillStyle = pal.trailOuter;
        ctx.beginPath();
        ctx.moveTo(a.hilt.x, a.hilt.y);
        ctx.lineTo(a.tip.x, a.tip.y);
        ctx.lineTo(b.tip.x, b.tip.y);
        ctx.lineTo(b.hilt.x, b.hilt.y);
        ctx.closePath();
        ctx.fill();

        // Razor-sharp bright steel outer edge
        ctx.strokeStyle = pal.trailInner;
        ctx.lineWidth = 2.6 * frac;
        ctx.beginPath();
        ctx.moveTo(a.tip.x, a.tip.y);
        ctx.lineTo(b.tip.x, b.tip.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Ground shadow
    const hAbove = Math.max(0, groundY - this.y);
    const sScale = Math.max(0.35, 1 - hAbove / 260);
    ctx.fillStyle = `rgba(10, 6, 8, ${0.46 * sScale})`;
    ctx.beginPath();
    ctx.ellipse(this.x, groundY + 3, 36 * sScale, 7 * sScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(f, 1);

    const backKnee = solve2BoneIK(p.hip, p.backFoot, 30, 30, -1);
    const frontKnee = solve2BoneIK(p.hip, p.frontFoot, 30, 30, -1);
    const offElbow = solve2BoneIK(p.shoulder, p.offHand, 22, 22, 1);
    const weaponElbow = solve2BoneIK(p.shoulder, p.weaponHand, 24, 24, 1);

    // Scarf / Mantle
    this.drawMantle(ctx, p.shoulder, pal);

    // Back leg & arm
    this.drawLeg(ctx, p.hip, backKnee, p.backFoot, pal.clothDark, pal.metalDark);
    this.drawArm(ctx, p.shoulder, offElbow, p.offHand, pal.clothDark, pal.clothAccent);

    // Athletic tapered torso
    this.drawTorso(ctx, p.hip, p.shoulder, pal);

    // Front leg
    this.drawLeg(ctx, p.hip, frontKnee, p.frontFoot, pal.clothMid, pal.rimLight);

    // Head
    this.drawHead(ctx, p.head, pal);

    // Curved Steel Blade + Sword Arm
    this.drawSword(ctx, p.weaponHand, this.bladeAngleLocal, pal);
    this.drawArm(ctx, p.shoulder, weaponElbow, p.weaponHand, pal.clothMid, pal.rimLight);

    // Hit flash
    if (this.hitFlash > 0) {
      ctx.globalAlpha = this.hitFlash * 3.5;
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.ellipse(p.shoulder.x, p.shoulder.y + 18, 22, 40, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stagger indicator after clash
    if (this.staggerTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const a = timeSec * 9 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#e8c488';
        ctx.beginPath();
        ctx.arc(p.head.x + Math.cos(a) * 18, p.head.y - 18 + Math.sin(a) * 5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawMantle(ctx: CanvasRenderingContext2D, sh: Vec2, pal: MartialPalette): void {
    const w1 = Math.sin(this.clothWave) * 9;
    const w2 = Math.cos(this.clothWave * 0.85) * 6;
    ctx.fillStyle = pal.clothAccent;
    ctx.beginPath();
    ctx.moveTo(sh.x - 6, sh.y + 2);
    if (this.isPlayer) {
      ctx.quadraticCurveTo(sh.x - 28, sh.y + 4 + w1 * 0.5, sh.x - 56, sh.y + 16 + w1);
      ctx.lineTo(sh.x - 50, sh.y + 23 + w1 * 0.85);
      ctx.quadraticCurveTo(sh.x - 24, sh.y + 13 + w2 * 0.4, sh.x - 6, sh.y + 10);
    } else {
      ctx.quadraticCurveTo(sh.x - 30, sh.y + 22 + w1 * 0.4, sh.x - 48, sh.y + 62 + w1);
      ctx.lineTo(sh.x - 26, sh.y + 52 + w2);
      ctx.lineTo(sh.x - 8, sh.y + 40);
    }
    ctx.closePath();
    ctx.fill();
  }

  private drawTorso(ctx: CanvasRenderingContext2D, hip: Vec2, sh: Vec2, pal: MartialPalette): void {
    ctx.fillStyle = pal.clothMid;
    ctx.beginPath();
    ctx.moveTo(sh.x - 13, sh.y - 2);
    ctx.lineTo(sh.x + 14, sh.y);
    ctx.lineTo(hip.x + 11, hip.y + 2);
    ctx.lineTo(hip.x - 11, hip.y + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.clothDark;
    ctx.beginPath();
    ctx.moveTo(sh.x - 13, sh.y - 2);
    ctx.lineTo(sh.x + 1, sh.y);
    ctx.lineTo(hip.x - 1, hip.y + 2);
    ctx.lineTo(hip.x - 11, hip.y + 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = pal.rimLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sh.x + 14, sh.y);
    ctx.lineTo(hip.x + 11, hip.y + 2);
    ctx.stroke();

    ctx.fillStyle = pal.clothAccent;
    ctx.fillRect(hip.x - 12, hip.y - 8, 24, 9);

    ctx.fillStyle = this.isPlayer ? pal.clothDark : pal.metalDark;
    ctx.beginPath();
    ctx.moveTo(sh.x - 6, sh.y - 4);
    ctx.lineTo(sh.x + 14, sh.y - 2);
    ctx.lineTo(sh.x + 12, sh.y + 10);
    ctx.lineTo(sh.x - 4, sh.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.rimLight;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  private drawLeg(
    ctx: CanvasRenderingContext2D,
    hip: Vec2,
    knee: Vec2,
    foot: Vec2,
    thighColor: string,
    rimColor: string,
  ): void {
    ctx.strokeStyle = thighColor;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(knee.x, knee.y);
    ctx.stroke();

    ctx.strokeStyle = '#141318';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(knee.x, knee.y);
    ctx.lineTo(foot.x, foot.y - 3);
    ctx.stroke();

    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(knee.x + 3, knee.y);
    ctx.lineTo(foot.x + 3, foot.y - 4);
    ctx.stroke();

    ctx.fillStyle = '#110f12';
    ctx.beginPath();
    ctx.ellipse(foot.x + 4, foot.y - 2, 9, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawArm(
    ctx: CanvasRenderingContext2D,
    sh: Vec2,
    elbow: Vec2,
    hand: Vec2,
    sleeveColor: string,
    cuffColor: string,
  ): void {
    ctx.lineCap = 'round';
    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.stroke();

    ctx.strokeStyle = '#1b191f';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();

    ctx.fillStyle = cuffColor;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHead(ctx: CanvasRenderingContext2D, h: Vec2, pal: MartialPalette): void {
    ctx.save();
    ctx.translate(h.x, h.y);

    ctx.fillStyle = '#1b181d';
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.lineTo(9, 2);
    ctx.lineTo(4, 9);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.rimLight;
    ctx.fillRect(3, -3, 5, 1.8);

    if (this.isPlayer) {
      ctx.fillStyle = '#261e19';
      ctx.beginPath();
      ctx.moveTo(-29, -4);
      ctx.quadraticCurveTo(0, -24, 29, -4);
      ctx.quadraticCurveTo(0, -8, -29, -4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.rimLight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-27, -5);
      ctx.quadraticCurveTo(0, -23, 27, -5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1f1719';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-10, -14);
      ctx.lineTo(10, -14);
      ctx.lineTo(14, -4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.rimLight;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(2, -13);
      ctx.quadraticCurveTo(14, -24, 18, -32);
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(-8, -23, -10, -29);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSword(
    ctx: CanvasRenderingContext2D,
    hand: Vec2,
    angle: number,
    pal: MartialPalette,
  ): void {
    const len = this.bladeLength;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(angle);

    ctx.fillStyle = '#1a1516';
    ctx.fillRect(-16, -2, 16, 4);
    ctx.fillStyle = pal.rimLight;
    ctx.fillRect(-1.5, -5.5, 3, 11);

    ctx.fillStyle = pal.metalDark;
    ctx.beginPath();
    ctx.moveTo(1.5, -2.4);
    ctx.quadraticCurveTo(len * 0.6, -4, len, -1.2);
    ctx.lineTo(len - 5, 2.2);
    ctx.quadraticCurveTo(len * 0.5, 0.8, 1.5, 1.6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = pal.metalLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2, -2.2);
    ctx.quadraticCurveTo(len * 0.6, -3.8, len, -1.2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Real 2-Hand Marionette Strings:
   * - Left Hand -> Head, Left Shoulder, Lead Knee/Off-Hand
   * - Right Hand -> Sword Wrist, Sword Elbow, Blade Guard
   */
  public drawMarionetteStrings(
    ctx: CanvasRenderingContext2D,
    frame: TwoHandPuppetFrame | null,
    camHeight: number,
    timeSec: number,
  ): void {
    const a = this.anchors;
    ctx.save();
    ctx.lineWidth = 1.05;

    if (this.isPlayer && frame && (frame.left || frame.right)) {
      if (frame.left) {
        const lh = frame.left;
        ctx.strokeStyle = this.palette.stringLeft;
        this.drawThread(ctx, lh.screenPoints[12], a.headTop, lh.alpha * 0.85, 6);
        this.drawThread(ctx, lh.screenPoints[8], a.leftShoulder, lh.alpha * 0.72, 8);
        this.drawThread(ctx, lh.screenPoints[4], a.leadKnee, lh.alpha * 0.52, 10);
      }
      if (frame.right) {
        const rh = frame.right;
        const fast = rh.speedNorm > 0.45;
        ctx.strokeStyle = fast ? '#f0cf84' : this.palette.stringRight;
        ctx.lineWidth = fast ? 1.4 : 1.05;
        this.drawThread(ctx, rh.screenPoints[8], a.weaponHand, rh.alpha * 0.92, fast ? 1 : 5);
        this.drawThread(ctx, rh.screenPoints[12], a.weaponElbow, rh.alpha * 0.72, fast ? 2 : 7);
        this.drawThread(ctx, rh.screenPoints[4], a.rightShoulder, rh.alpha * 0.55, 8);
      }
    } else {
      const topY = this.isPlayer ? Math.max(32, camHeight * 0.5) : camHeight + 2;
      const sway = Math.sin(timeSec * 2 + (this.isPlayer ? 0 : 2)) * 5;
      const baseA = this.isPlayer ? 0.45 : 0.25;
      ctx.strokeStyle = this.palette.stringRight;
      this.drawThread(ctx, { x: this.x - 24 + sway, y: topY }, a.leftShoulder, baseA, 7);
      this.drawThread(ctx, { x: this.x + sway * 0.4, y: topY - (this.isPlayer ? 8 : 0) }, a.headTop, baseA + 0.12, 5);
      this.drawThread(ctx, { x: this.x + 28 + sway, y: topY }, a.weaponHand, baseA + 0.08, 6);
    }

    ctx.restore();
  }

  private drawThread(
    ctx: CanvasRenderingContext2D,
    from: Vec2,
    to: Vec2,
    alpha: number,
    sag: number,
  ): void {
    ctx.globalAlpha = alpha;
    const mx = (from.x + to.x) * 0.5;
    const my = (from.y + to.y) * 0.5 + sag;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(mx, my, to.x, to.y);
    ctx.stroke();

    ctx.fillStyle = '#efe0c0';
    ctx.beginPath();
    ctx.arc(to.x, to.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}
