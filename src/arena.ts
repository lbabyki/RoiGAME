import type { PuppetDuelist } from './fighter.js';
import type { ArenaParticle, FloatingCallout } from './types.js';

export class CombatArena {
  private particles: ArenaParticle[] = [];
  private callouts: FloatingCallout[] = [];
  private screenFlashAlpha = 0;
  private screenFlashColor = '#ffffff';

  private bgCanvas: HTMLCanvasElement | null = null;
  private bgW = 0;
  private bgH = 0;
  private bgGroundY = 0;

  public spawnHitSparks(
    x: number,
    y: number,
    color: string,
    count = 12,
    heavy = false,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = (heavy ? 185 : 110) + Math.random() * (heavy ? 260 : 160);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        size: (heavy ? 5.5 : 3.2) + Math.random() * 4,
        life: 0.24 + Math.random() * 0.24,
        maxLife: 0.48,
        color,
        shape: i % 3 === 0 ? 'ink' : i % 2 === 0 ? 'spark' : 'slash',
        rotation: a,
        vRot: (Math.random() - 0.5) * 10,
      });
    }
  }

  public triggerFlash(color: string, alpha = 0.25): void {
    this.screenFlashColor = color;
    this.screenFlashAlpha = Math.max(this.screenFlashAlpha, alpha);
  }

  public addCallout(
    x: number,
    y: number,
    text: string,
    color = '#e8c488',
    scale = 1,
  ): void {
    this.callouts.push({
      x,
      y,
      vy: -56,
      text,
      color,
      life: 0.8,
      maxLife: 0.8,
      scale,
    });
  }

  public update(dt: number, w: number, stageTopY: number, groundY: number): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - safeDt * 2.2);
    }

    if (this.particles.length < 44 && Math.random() < safeDt * 2.4) {
      this.particles.push({
        x: Math.random() * w,
        y: stageTopY + 10,
        vx: -24 - Math.random() * 30,
        vy: 18 + Math.random() * 20,
        size: 3.4 + Math.random() * 2.4,
        life: 3.6,
        maxLife: 3.6,
        color: '#b84237',
        shape: 'petal',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 3,
      });
    }

    for (const p of this.particles) {
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      if (p.shape !== 'petal') {
        p.vy += 420 * safeDt;
        p.vx *= Math.exp(-3.4 * safeDt);
      } else {
        p.vx += Math.sin(p.life * 4) * 18 * safeDt;
      }
      p.rotation += p.vRot * safeDt;
      p.life -= safeDt;
      if (p.shape === 'petal' && p.y > groundY + 10) p.life = 0;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const c of this.callouts) {
      c.y += c.vy * safeDt;
      c.vy *= Math.exp(-2.8 * safeDt);
      c.life -= safeDt;
    }
    this.callouts = this.callouts.filter((c) => c.life > 0);
  }

  private ensureBackdropCache(w: number, stageH: number, localGroundY: number): void {
    if (
      this.bgCanvas &&
      this.bgW === w &&
      this.bgH === stageH &&
      this.bgGroundY === localGroundY
    ) {
      return;
    }
    this.bgW = w;
    this.bgH = stageH;
    this.bgGroundY = localGroundY;

    const off = document.createElement('canvas');
    off.width = Math.max(1, w);
    off.height = Math.max(1, stageH);
    const c = off.getContext('2d')!;

    const sky = c.createLinearGradient(0, 0, 0, localGroundY);
    sky.addColorStop(0, '#2c1e22');
    sky.addColorStop(0.35, '#6b3a34');
    sky.addColorStop(0.72, '#b8764b');
    sky.addColorStop(1, '#dfc08b');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, stageH);

    const sunX = w * 0.5;
    const sunY = localGroundY * 0.52;
    const sunR = Math.min(92, stageH * 0.28);
    const halo = c.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.2);
    halo.addColorStop(0, 'rgba(255, 240, 205, 0.55)');
    halo.addColorStop(0.6, 'rgba(218, 150, 92, 0.16)');
    halo.addColorStop(1, 'rgba(218, 150, 92, 0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(247, 232, 198, 0.88)';
    c.beginPath();
    c.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(56, 36, 38, 0.45)';
    c.beginPath();
    c.moveTo(0, localGroundY);
    c.lineTo(w * 0.15, localGroundY - 90);
    c.lineTo(w * 0.34, localGroundY - 42);
    c.lineTo(w * 0.54, localGroundY - 72);
    c.lineTo(w * 0.74, localGroundY - 38);
    c.lineTo(w * 0.9, localGroundY - 96);
    c.lineTo(w, localGroundY - 52);
    c.lineTo(w, localGroundY);
    c.closePath();
    c.fill();

    c.fillStyle = 'rgba(26, 17, 20, 0.78)';
    const stalks = [w * 0.05, w * 0.08, w * 0.92, w * 0.95];
    for (let i = 0; i < stalks.length; i++) {
      c.fillRect(stalks[i] - 3, 0, i % 2 === 0 ? 7 : 4, localGroundY);
    }

    const mist = c.createLinearGradient(0, localGroundY - 46, 0, localGroundY);
    mist.addColorStop(0, 'rgba(223, 192, 139, 0)');
    mist.addColorStop(1, 'rgba(223, 192, 139, 0.25)');
    c.fillStyle = mist;
    c.fillRect(0, localGroundY - 46, w, 46);

    const floor = c.createLinearGradient(0, localGroundY - 4, 0, stageH);
    floor.addColorStop(0, '#2b1b18');
    floor.addColorStop(0.3, '#1a1010');
    floor.addColorStop(1, '#0d0809');
    c.fillStyle = floor;
    c.fillRect(0, localGroundY - 4, w, stageH - (localGroundY - 4));

    c.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    c.lineWidth = 1.2;
    for (let i = -8; i <= 8; i++) {
      c.beginPath();
      c.moveTo(w * 0.5 + i * (w * 0.08), localGroundY - 4);
      c.lineTo(w * 0.5 + i * (w * 0.145), stageH);
      c.stroke();
    }

    c.fillStyle = 'rgba(232, 196, 136, 0.22)';
    c.fillRect(0, localGroundY - 4, w, 2);

    this.bgCanvas = off;
  }

  public drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    stageTopY: number,
    groundY: number,
  ): void {
    const stageH = Math.max(1, h - stageTopY);
    this.ensureBackdropCache(w, stageH, groundY - stageTopY);
    if (this.bgCanvas) ctx.drawImage(this.bgCanvas, 0, stageTopY);
  }

  public drawEffectsAndHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    stageTopY: number,
    p1: PuppetDuelist,
    cpu: PuppetDuelist,
    roundTimer: number,
    p1Wins: number,
    cpuWins: number,
    bannerText: string,
    bannerAlpha: number,
    slowMoActive: boolean,
    isCameraActive: boolean,
  ): void {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.shape === 'ink' ? '#120a0c' : p.color;
      if (p.shape === 'slash') {
        ctx.fillRect(-p.size * 1.5, -1.3, p.size * 3, 2.6);
      } else if (p.shape === 'spark') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.35, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.35, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const c of this.callouts) {
      const a = Math.max(0, c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `800 ${Math.round(16 * c.scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(12, 6, 8, 0.85)';
      ctx.fillText(c.text, c.x + 1.5, c.y + 1.5);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    if (slowMoActive) {
      ctx.fillStyle = 'rgba(72, 12, 16, 0.28)';
      ctx.fillRect(0, stageTopY, w, h - stageTopY);
    }

    if (this.screenFlashAlpha > 0) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillRect(0, stageTopY, w, h - stageTopY);
      ctx.globalAlpha = 1;
    }

    // Thin Bronze Divider
    ctx.fillStyle = '#120b0c';
    ctx.fillRect(0, stageTopY - 2, w, 4);
    ctx.fillStyle = 'rgba(209, 173, 114, 0.65)';
    ctx.fillRect(0, stageTopY - 0.5, w, 1);

    this.drawPureDuelHud(ctx, w, h, stageTopY, p1, cpu, roundTimer, p1Wins, cpuWins, isCameraActive);

    if (p1.comboCount >= 2) {
      this.drawCombo(ctx, 28, stageTopY + 86, p1.comboCount, '#e8c488', 'left');
    }
    if (cpu.comboCount >= 2) {
      this.drawCombo(ctx, w - 28, stageTopY + 86, cpu.comboCount, '#d96b59', 'right');
    }

    if (bannerText && bannerAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = bannerAlpha;
      const cy = stageTopY + (h - stageTopY) * 0.42;
      ctx.font = '800 38px "Playfair Display", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10, 5, 6, 0.88)';
      ctx.fillText(bannerText, w * 0.5 + 2, cy + 2);
      ctx.fillStyle = '#efe0c0';
      ctx.fillText(bannerText, w * 0.5, cy);
      ctx.restore();
    }
  }

  private drawPureDuelHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    stageTopY: number,
    p1: PuppetDuelist,
    cpu: PuppetDuelist,
    roundTimer: number,
    p1Wins: number,
    cpuWins: number,
    isCameraActive: boolean,
  ): void {
    const padX = Math.max(18, w * 0.04);
    const timerW = 56;
    const barW = Math.max(110, (w - padX * 2 - timerW - 24) * 0.5);
    const barH = 14;
    const barY = stageTopY + 18;

    ctx.save();

    // P1 Sharp HP Bar
    this.drawAngledBar(ctx, padX, barY, barW, barH, p1.hp / 100, p1.displayHp / 100, true, '#9e2a2b', '#c94c38');
    ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8dcc6';
    ctx.fillText(p1.palette.name, padX, barY + barH + 16);

    for (let i = 0; i < 2; i++) {
      this.drawDiamondSeal(ctx, padX + barW - 10 - i * 16, barY + barH + 14, i < p1Wins, '#e8c488');
    }

    // Center Timer
    const cx = w * 0.5;
    const cy = barY + barH * 0.5 + 1;
    ctx.fillStyle = '#140c0e';
    ctx.strokeStyle = 'rgba(209, 173, 114, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - 24, cy - 14, 48, 28);
    ctx.strokeRect(cx - 24, cy - 14, 48, 28);

    ctx.font = '800 19px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = roundTimer <= 10 ? '#d9534f' : '#efe0c0';
    ctx.fillText(String(Math.ceil(roundTimer)).padStart(2, '0'), cx, cy + 1);

    // CPU Sharp HP Bar
    const cpuX = w - padX - barW;
    this.drawAngledBar(ctx, cpuX, barY, barW, barH, cpu.hp / 100, cpu.displayHp / 100, false, '#7a1c1c', '#b3302a');
    ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e8dcc6';
    ctx.fillText(cpu.palette.name, cpuX + barW, barY + barH + 16);

    for (let i = 0; i < 2; i++) {
      this.drawDiamondSeal(ctx, cpuX + 10 + i * 16, barY + barH + 14, i < cpuWins, '#c94c38');
    }

    // Clean single-line puppetry guide at bottom
    if (w >= 560) {
      const hint = isCameraActive
        ? 'VÒNG TRÁI (THÂN): Trái/Phải tiến lùi · Lên nhảy · Xuống cúi · Nắm tay đá   |   VÒNG PHẢI (KIẾM): Vung để chém · Giữ giữa để chắn kiếm'
        : 'WASD: Tiến/Lùi · Nhảy · Cúi né   |   DI CHUỘT: Điều khiển cánh tay & vung kiếm trực tiếp   |   SPACE: Đá phá thế';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(232, 220, 198, 0.56)';
      ctx.fillText(hint, w * 0.5, h - 14);
    }

    ctx.restore();
  }

  private drawAngledBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    hpRatio: number,
    dispRatio: number,
    alignRight: boolean,
    colDark: string,
    colBright: string,
  ): void {
    const skew = 6;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(14, 8, 9, 0.85)';
    ctx.fill();

    ctx.save();
    ctx.clip();
    const dw = Math.max(0, Math.min(1, dispRatio)) * w;
    ctx.fillStyle = '#c99b4a';
    ctx.fillRect(alignRight ? x + w - dw : x, y, dw, h);

    const hw = Math.max(0, Math.min(1, hpRatio)) * w;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, colBright);
    grad.addColorStop(1, colDark);
    ctx.fillStyle = grad;
    ctx.fillRect(alignRight ? x + w - hw : x, y, hw, h);
    ctx.restore();

    ctx.strokeStyle = 'rgba(209, 173, 114, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  private drawDiamondSeal(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    won: boolean,
    color: string,
  ): void {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx + 5, cy);
    ctx.lineTo(cx, cy + 5);
    ctx.lineTo(cx - 5, cy);
    ctx.closePath();
    ctx.fillStyle = won ? color : 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(209, 173, 114, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  private drawCombo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    count: number,
    color: string,
    align: 'left' | 'right',
  ): void {
    ctx.save();
    ctx.textAlign = align;
    ctx.font = '800 24px "Playfair Display", Georgia, serif';
    ctx.fillStyle = 'rgba(10, 5, 6, 0.82)';
    ctx.fillText(`${count} HITS`, x + 1.5, y + 1.5);
    ctx.fillStyle = color;
    ctx.fillText(`${count} HITS`, x, y);
    ctx.restore();
  }
}
