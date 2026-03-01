// Main game loop and physics
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreDisplay = document.getElementById('score-display');
const bestDisplay  = document.getElementById('best-score');
const feverBar     = document.getElementById('fever-bar');
const overlay      = document.getElementById('overlay');

const terrain = new Terrain();
const bird    = new Bird();

const GRAVITY       = 900;   // px/s²
const MAX_SPEED     = 520;
const DIVE_BOOST    = 260;   // extra downward acceleration when diving
const FRICTION      = 0.992; // ground friction per frame
const BOUNCE_DAMP   = 0.35;  // vertical restitution
const BIRD_SCREEN_X = 180;   // bird fixed screen x position

let score       = 0;
let bestScore   = 0;
let fever       = 0;         // 0..1
let feverActive = false;
let distance    = 0;
let started     = false;
let lastTime    = null;
let scrollSpeed = 0;
let gameOver    = false;

// Points popup visuals
const popups = [];

function resize() {
  canvas.width  = Math.min(window.innerWidth, 960);
  canvas.height = Math.min(window.innerHeight, 600);
  terrain.resize(canvas.width, canvas.height);
  if (!started) {
    const startY = terrain.getY(BIRD_SCREEN_X + terrain.worldOffset) - bird.radius;
    bird.reset(BIRD_SCREEN_X, startY);
  }
}

window.addEventListener('resize', resize);
resize();

// Input
let pressing = false;

function startPress() {
  if (!started) {
    started = true;
    overlay.classList.add('hidden');
    bird.vx = 80;
    bird.vy = -50;
  }
  pressing = true;
  bird.diving = true;
}

function endPress() {
  pressing = false;
  bird.diving = false;
}

canvas.addEventListener('mousedown',  startPress);
canvas.addEventListener('mouseup',    endPress);
canvas.addEventListener('touchstart', e => { e.preventDefault(); startPress(); }, { passive: false });
canvas.addEventListener('touchend',   e => { e.preventDefault(); endPress(); },   { passive: false });
document.addEventListener('keydown',  e => { if (e.code === 'Space') { e.preventDefault(); startPress(); } });
document.addEventListener('keyup',    e => { if (e.code === 'Space') endPress(); });

function addPopup(text, x, y, color) {
  popups.push({ text, x, y, color, life: 1 });
}

function updatePhysics(dt) {
  if (!started || gameOver) return;

  const worldX = BIRD_SCREEN_X + terrain.worldOffset;
  const terrainY = terrain.getY(worldX);
  const slope    = terrain.getSlopeAt(worldX);

  const onGround = bird.y + bird.radius >= terrainY;
  bird.onGround = onGround;

  if (onGround) {
    // Snap to surface
    bird.y = terrainY - bird.radius;

    // Normal vector of slope
    const slopeAngle = Math.atan(slope);
    const nx = -Math.sin(slopeAngle);
    const ny = -Math.cos(slopeAngle);

    // Decompose velocity into normal and tangential
    const vDotN = bird.vx * nx + bird.vy * ny;

    if (vDotN < 0) {
      // Bounce
      const bounceVx = bird.vx - (1 + BOUNCE_DAMP) * vDotN * nx;
      const bounceVy = bird.vy - (1 + BOUNCE_DAMP) * vDotN * ny;

      if (Math.abs(vDotN) > 80) {
        bird.squishOnLand(0.55);
      }

      bird.vx = bounceVx;
      bird.vy = bounceVy;
    }

    // Ground friction
    bird.vx *= FRICTION;

    // Slide along slope: add gravity component along surface
    const tx = Math.cos(slopeAngle);
    const ty = Math.sin(slopeAngle);
    const gravT = GRAVITY * dt * ty; // tangential gravity
    bird.vx += gravT * tx;
    bird.vy += gravT * ty;

    // Dive boost on ground
    if (bird.diving && slope < 0) {
      bird.vx += 80 * dt;
    }

    // Detect valley -> hill transition (slope goes from negative to positive)
    if (slope > 0.15 && bird.vy < -30) {
      const launchSpeed = Math.sqrt(bird.vx * bird.vx + bird.vy * bird.vy);
      if (launchSpeed > 120) {
        // Good launch! Add fever
        const gain = Math.min(0.25 + launchSpeed / 1400, 0.4);
        fever = Math.min(fever + gain, 1);
        const pts = Math.round(launchSpeed * 0.05);
        score += pts;
        addPopup(`+${pts}`, bird.x + (Math.random() - 0.5) * 40, bird.y - 30, '#FFD700');
      }
    }
  } else {
    // In air: apply gravity
    bird.vy += GRAVITY * dt;

    // Dive: extra downward force when pressing
    if (bird.diving) {
      bird.vy += DIVE_BOOST * dt;
    } else {
      // Slight glide: reduce gravity effect when wings open
      bird.vy -= GRAVITY * 0.18 * dt;
    }

    // Air drag to cap speed
    const spd = Math.sqrt(bird.vx * bird.vx + bird.vy * bird.vy);
    if (spd > MAX_SPEED) {
      const scale = MAX_SPEED / spd;
      bird.vx *= scale;
      bird.vy *= scale;
    }
  }

  // Ensure bird always moves forward
  bird.vx = Math.max(bird.vx, 60);

  // Scroll terrain to keep bird at fixed x
  scrollSpeed = bird.vx;
  terrain.scroll(scrollSpeed * dt);

  // Move bird vertically
  bird.y += bird.vy * dt;

  // Track distance
  distance += scrollSpeed * dt;
  score = Math.max(score, Math.round(distance / 100));

  // Fever decay
  if (feverActive) {
    fever -= dt * 0.12;
    if (fever <= 0) {
      fever = 0;
      feverActive = false;
      bird.fever = false;
    }
  } else {
    fever -= dt * 0.05;
    fever = Math.max(fever, 0);
    if (fever >= 1) {
      feverActive = true;
      bird.fever = true;
      addPopup('FEVER!', canvas.width / 2, canvas.height / 2 - 40, '#FF6F00');
    }
  }

  // Death: bird falls off screen
  if (bird.y > canvas.height + 100) {
    triggerGameOver();
  }

  bird.update(dt);
}

function triggerGameOver() {
  gameOver = true;
  bestScore = Math.max(bestScore, score);
  bestDisplay.textContent = bestScore;

  setTimeout(() => {
    // Show restart overlay
    overlay.querySelector('h1').textContent = 'Game Over';
    overlay.querySelector('.subtitle').textContent = `Score: ${score}`;
    overlay.querySelector('.instruction').textContent = 'Tap to try again';
    overlay.classList.remove('hidden');

    // Allow restart
    const restart = () => {
      overlay.removeEventListener('mousedown', restart);
      overlay.removeEventListener('touchstart', restart);
      resetGame();
    };
    overlay.addEventListener('mousedown', restart);
    overlay.addEventListener('touchstart', restart);
  }, 600);
}

function resetGame() {
  score = 0;
  distance = 0;
  fever = 0;
  feverActive = false;
  started = false;
  gameOver = false;
  popups.length = 0;

  terrain.worldOffset = 0;
  terrain.waveBlend = 0;
  terrain.waves = terrain._randomWaves();
  terrain.nextWaves = terrain._randomWaves();
  terrain.rebuild();

  const startY = terrain.getY(BIRD_SCREEN_X + terrain.worldOffset) - bird.radius;
  bird.reset(BIRD_SCREEN_X, startY);

  overlay.querySelector('h1').textContent = 'Tiny Wings';
  overlay.querySelector('.subtitle').textContent = 'Slide down hills to soar!';
  overlay.querySelector('.instruction').textContent = 'Tap & Hold to dive';
  overlay.classList.remove('hidden');
}

function drawUI() {
  scoreDisplay.textContent = score;
  bestDisplay.textContent  = bestScore;
  feverBar.style.width = (fever * 100) + '%';
  feverBar.style.background = feverActive
    ? 'linear-gradient(90deg, #FF6F00, #FFCA28)'
    : 'linear-gradient(90deg, #f9a825, #f57f17)';
}

function drawPopups(dt) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt * 1.5;
    p.y -= dt * 60;
    if (p.life <= 0) { popups.splice(i, 1); continue; }

    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = p.color;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 4;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }
}

function drawClouds(time) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'white';
  const clouds = [
    { x: (200 - time * 0.01) % (canvas.width + 200) - 100, y: canvas.height * 0.12, r: 30 },
    { x: (550 - time * 0.008) % (canvas.width + 200) - 100, y: canvas.height * 0.18, r: 22 },
    { x: (800 - time * 0.013) % (canvas.width + 200) - 100, y: canvas.height * 0.08, r: 26 },
  ];
  for (const c of clouds) {
    ctx.beginPath();
    ctx.arc(c.x,        c.y,        c.r,       0, Math.PI * 2);
    ctx.arc(c.x + c.r,  c.y - c.r * 0.3, c.r * 0.75, 0, Math.PI * 2);
    ctx.arc(c.x - c.r,  c.y - c.r * 0.2, c.r * 0.65, 0, Math.PI * 2);
    ctx.arc(c.x + c.r * 1.8, c.y + c.r * 0.1, c.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  updatePhysics(dt);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  terrain.draw(ctx);
  drawClouds(timestamp);
  bird.draw(ctx);
  drawPopups(dt);
  drawUI();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
