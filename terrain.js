// Terrain generation using layered sine waves
class Terrain {
  constructor() {
    this.points = [];       // {x, y} screen-space vertices
    this.segmentWidth = 6; // pixels between vertices
    this.worldOffset = 0;  // how far we've scrolled

    // Island color palettes
    this.palettes = [
      { sky: ['#87CEEB', '#FDB97D'], hill: ['#7EC850', '#5A9E32'], ground: '#4a7c24' },
      { sky: ['#FF9A9E', '#FECFEF'], hill: ['#F4A261', '#E76F51'], ground: '#c1440e' },
      { sky: ['#a18cd1', '#fbc2eb'], hill: ['#48CAE4', '#0096C7'], ground: '#0077b6' },
      { sky: ['#fddb92', '#d1fdff'], hill: ['#95D5B2', '#52B788'], ground: '#2D6A4F' },
      { sky: ['#f5f7fa', '#c3cfe2'], hill: ['#e2b96f', '#c9843a'], ground: '#8B5E3C' },
    ];
    this.currentPalette = 0;
    this.nextPalette = 1;
    this.paletteBlend = 0;

    // Wave parameters for terrain shape
    this.waves = this._randomWaves();
    this.nextWaves = this._randomWaves();
    this.waveBlend = 0;
    this.islandWidth = 2400; // px before next island

    this.canvasWidth = 0;
    this.canvasHeight = 0;
    this.baseY = 0; // ground baseline
  }

  _randomWaves() {
    return [
      { amp: 60 + Math.random() * 80, freq: 0.004 + Math.random() * 0.003, phase: Math.random() * Math.PI * 2 },
      { amp: 30 + Math.random() * 40, freq: 0.009 + Math.random() * 0.005, phase: Math.random() * Math.PI * 2 },
      { amp: 15 + Math.random() * 20, freq: 0.018 + Math.random() * 0.01,  phase: Math.random() * Math.PI * 2 },
    ];
  }

  _heightAt(worldX) {
    let h = 0;
    const blend = Math.min(this.waveBlend, 1);
    for (let i = 0; i < 3; i++) {
      const wa = this.waves[i];
      const wb = this.nextWaves[i];
      const amp   = wa.amp   * (1 - blend) + wb.amp   * blend;
      const freq  = wa.freq  * (1 - blend) + wb.freq  * blend;
      const phase = wa.phase * (1 - blend) + wb.phase * blend;
      h += amp * Math.sin(worldX * freq + phase);
    }
    return this.baseY + h;
  }

  // Returns terrain Y for a given world X (used by physics)
  getY(worldX) {
    return this._heightAt(worldX);
  }

  // Returns terrain slope (dy/dx) at worldX
  getSlopeAt(worldX) {
    const dx = 2;
    return (this._heightAt(worldX + dx) - this._heightAt(worldX - dx)) / (2 * dx);
  }

  resize(width, height) {
    this.canvasWidth = width;
    this.canvasHeight = height;
    this.baseY = height * 0.62;
    this.rebuild();
  }

  rebuild() {
    this.points = [];
    const count = Math.ceil(this.canvasWidth / this.segmentWidth) + 4;
    for (let i = 0; i < count; i++) {
      const screenX = i * this.segmentWidth;
      const worldX = screenX + this.worldOffset;
      this.points.push({ x: screenX, y: this._heightAt(worldX) });
    }
  }

  scroll(dx) {
    this.worldOffset += dx;

    // Advance island blend
    this.waveBlend = (this.worldOffset % this.islandWidth) / this.islandWidth;
    this.paletteBlend = this.waveBlend;
    const islandIndex = Math.floor(this.worldOffset / this.islandWidth);
    this.currentPalette = islandIndex % this.palettes.length;
    this.nextPalette = (islandIndex + 1) % this.palettes.length;

    // At island boundary, swap waves
    if (this.waveBlend < 0.01 && this._lastBlend >= 0.99) {
      this.waves = this.nextWaves;
      this.nextWaves = this._randomWaves();
    }
    this._lastBlend = this.waveBlend;

    // Shift points left and append new ones on the right
    const shift = Math.floor(dx / this.segmentWidth);
    if (shift > 0) {
      this.points.splice(0, shift);
      const last = this.points[this.points.length - 1];
      for (let i = 1; i <= shift; i++) {
        const screenX = last.x + i * this.segmentWidth;
        const worldX = screenX + this.worldOffset;
        this.points.push({ x: screenX, y: this._heightAt(worldX) });
      }
      // Recalibrate x positions
      const offset = this.points[0].x;
      for (const p of this.points) p.x -= offset;
    }
  }

  _lerpColor(c1, c2, t) {
    const parse = c => {
      const r = parseInt(c.slice(1, 3), 16);
      const g = parseInt(c.slice(3, 5), 16);
      const b = parseInt(c.slice(5, 7), 16);
      return [r, g, b];
    };
    const [r1, g1, b1] = parse(c1);
    const [r2, g2, b2] = parse(c2);
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return `rgb(${r},${g},${b})`;
  }

  draw(ctx) {
    const t = Math.min(this.paletteBlend, 1);
    const cp = this.palettes[this.currentPalette];
    const np = this.palettes[this.nextPalette];

    // Sky gradient
    const skyTop    = this._lerpColor(cp.sky[0], np.sky[0], t);
    const skyBottom = this._lerpColor(cp.sky[1], np.sky[1], t);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.canvasHeight);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(1, skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    if (this.points.length < 2) return;

    // Draw hills (layered: shadow hill + main hill)
    const hillTop1  = this._lerpColor(cp.hill[0], np.hill[0], t);
    const hillTop2  = this._lerpColor(cp.hill[1], np.hill[1], t);
    const groundCol = this._lerpColor(cp.ground, np.ground, t);

    // Shadow layer (slightly offset hills)
    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y + 20);
    for (let i = 1; i < this.points.length; i++) {
      ctx.lineTo(this.points[i].x, this.points[i].y + 20);
    }
    ctx.lineTo(this.canvasWidth, this.canvasHeight);
    ctx.lineTo(0, this.canvasHeight);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fill();

    // Main hill gradient
    const hillGrad = ctx.createLinearGradient(0, this.baseY - 120, 0, this.canvasHeight);
    hillGrad.addColorStop(0, hillTop1);
    hillGrad.addColorStop(0.4, hillTop2);
    hillGrad.addColorStop(1, groundCol);

    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) {
      ctx.lineTo(this.points[i].x, this.points[i].y);
    }
    ctx.lineTo(this.canvasWidth, this.canvasHeight);
    ctx.lineTo(0, this.canvasHeight);
    ctx.closePath();
    ctx.fillStyle = hillGrad;
    ctx.fill();

    // Hill outline
    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) {
      ctx.lineTo(this.points[i].x, this.points[i].y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
