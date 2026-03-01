// Bird rendering and animation
class Bird {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;       // rotation angle (radians)
    this.wingPhase = 0;   // wing flap animation
    this.diving = false;  // pressed state
    this.onGround = false;
    this.radius = 18;

    // Particle trail
    this.trail = [];
    this.maxTrail = 24;

    // Visual state
    this.squish = 1;      // y scale for bounce squish
    this.fever = false;
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 3;
    this.vy = 0;
    this.angle = 0;
    this.wingPhase = 0;
    this.onGround = false;
    this.diving = false;
    this.trail = [];
    this.squish = 1;
    this.fever = false;
  }

  update(dt) {
    // Wing animation
    if (this.diving) {
      this.wingPhase = Math.min(this.wingPhase + dt * 8, 1);
    } else {
      this.wingPhase = Math.max(this.wingPhase - dt * 6, 0);
      if (!this.onGround) {
        // Flap animation while flying
        this.wingPhase = 0.5 + 0.5 * Math.sin(Date.now() * 0.008);
      }
    }

    // Squish recovery
    this.squish += (1 - this.squish) * dt * 10;

    // Smooth angle toward velocity direction
    if (Math.abs(this.vx) > 0.1 || Math.abs(this.vy) > 0.1) {
      const targetAngle = Math.atan2(this.vy, this.vx);
      let diff = targetAngle - this.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.angle += diff * Math.min(dt * 12, 1);
    }

    // Trail particles
    if (this.fever) {
      this.trail.push({ x: this.x, y: this.y, life: 1 });
    }
    if (this.trail.length > this.maxTrail) this.trail.shift();
    for (const p of this.trail) p.life -= dt * 3;
    this.trail = this.trail.filter(p => p.life > 0);
  }

  draw(ctx) {
    // Draw fever trail
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      const alpha = p.life * 0.5;
      const r = this.radius * p.life * 0.7;
      const hue = (i / this.trail.length) * 60 + 20;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 100%, 60%)`;
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(1, this.squish);

    const r = this.radius;
    const diveFraction = this.wingPhase; // 0=open, 1=tucked

    // Body
    const bodyGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
    if (this.fever) {
      bodyGrad.addColorStop(0, '#FFE082');
      bodyGrad.addColorStop(1, '#FF6F00');
    } else {
      bodyGrad.addColorStop(0, '#FFB347');
      bodyGrad.addColorStop(1, '#E8590C');
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Wing (left side, folded when diving)
    ctx.save();
    const wingOpen = 1 - diveFraction;
    const wingAngle = -Math.PI * 0.5 * wingOpen - 0.2;
    ctx.rotate(wingAngle);
    ctx.beginPath();
    ctx.ellipse(-r * 0.1, r * 0.1, r * 0.65 * (0.4 + wingOpen * 0.6), r * 0.22, Math.PI * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = this.fever ? '#FF8F00' : '#c0440a';
    ctx.fill();
    ctx.restore();

    // Belly highlight
    ctx.beginPath();
    ctx.ellipse(r * 0.1, r * 0.25, r * 0.45, r * 0.3, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,200,0.5)';
    ctx.fill();

    // Eye
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 0.18, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.48, -r * 0.18, r * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#222';
    ctx.fill();
    // Eye shine
    ctx.beginPath();
    ctx.arc(r * 0.52, -r * 0.24, r * 0.05, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();

    // Beak
    ctx.beginPath();
    ctx.moveTo(r * 0.65, -r * 0.05);
    ctx.lineTo(r * 1.05, r * 0.1);
    ctx.lineTo(r * 0.65, r * 0.2);
    ctx.closePath();
    ctx.fillStyle = '#f4a623';
    ctx.fill();

    // Cheek blush
    ctx.beginPath();
    ctx.arc(r * 0.3, r * 0.08, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 100, 100, 0.3)';
    ctx.fill();

    ctx.restore();
  }

  // Landing squish effect
  squishOnLand(factor) {
    this.squish = factor;
  }
}
