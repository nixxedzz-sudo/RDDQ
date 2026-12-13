// ==========================================
// RED DEAD DEPENTION - V0.5
// Núcleo: estado, input, simulação, loop.
// Regra: estado mora SOMENTE aqui. render/ui apenas leem.
// ==========================================

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const menuCanvas = document.getElementById('menu-bg');
const menuCtx = menuCanvas.getContext('2d');
const lightCanvas = document.createElement('canvas');
const lightCtx = lightCanvas.getContext('2d');

const view = { w: 800, h: 600, dpr: 1 };
const camera = { x: 0, y: 0 };

let currentScreen = 'menu';
let hasStartedSession = false;
let lastTime = 0;

const dayCycle = { hour: 11.5, speedHoursPerSec: 0.16 };

const fireState = { intensity: 1, douseCooldown: 0, ignitePulse: 0 };

// ---------- utilidades globais ----------
function makeRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function getLightingState(hour) {
  if (hour >= 7.5 && hour < 17) return { darkness: 0, tint: 'rgba(0,0,0,0)', label: 'Dia', icon: '☀️' };
  if (hour >= 5 && hour < 7.5) {
    const t = (hour - 5) / 2.5;
    return { darkness: (1 - t) * 0.52, tint: `rgba(255,168,110,${(1 - Math.abs(t - 0.5) * 2) * 0.14})`, label: 'Amanhecer', icon: '🌅' };
  }
  if (hour >= 17 && hour < 20) {
    const t = (hour - 17) / 3;
    return { darkness: t * 0.62, tint: `rgba(235,102,42,${Math.sin(t * Math.PI) * 0.2})`, label: 'Entardecer', icon: '🌇' };
  }
  return { darkness: 0.72, tint: 'rgba(14,22,54,0.28)', label: 'Noite', icon: '🌙' };
}

function formatGameClock(hour) {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function dirFromVector(vx, vy, prevDir = 'right') {
  if (Math.hypot(vx, vy) < 0.05) return prevDir;
  if (Math.abs(vx) >= Math.abs(vy)) return vx >= 0 ? 'right' : 'left';
  return vy >= 0 ? 'down' : 'up';
}

// ---------- entidades ----------
const player = {
  x: 940, y: 760, radius: 18, walkSpeed: 195, sprintSpeed: 315,
  wetWalkMultiplier: 0.72, wetSprintMultiplier: 0.78,
  angle: 0, facingX: 1, facingY: 0, dir: 'right', mounted: false,
  walkCycle: 0, moving: false, sprinting: false,
  hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, staminaExhausted: false,
  wasInWater: false, wetTimer: 0, maxWetTime: 5.5, dripAccumulator: 0,
  dead: false, deathPhase: 'none', deathTimer: 0
};

const horse = {
  x: 1040, y: 780, radius: 24, walkSpeed: 235, sprintSpeed: 420,
  wetWalkMultiplier: 0.74, wetSprintMultiplier: 0.78,
  angle: Math.PI, facingX: -1, facingY: 0, dir: 'left', whistled: false,
  walkCycle: 0, moving: false, sprinting: false,
  stamina: 120, maxStamina: 120, staminaExhausted: false,
  wasInWater: false, wetTimer: 0, maxWetTime: 9.5, dripAccumulator: 0,
  stuckTimer: 0, steer: 0
};

// ---------- partículas / ambiente ----------
const fireSparks = Array.from({ length: 18 }, (_, i) => ({ offset: i * 0.21, drift: Math.sin(i * 2.1) * 16 }));
const chimneySmoke = Array.from({ length: 8 }, (_, i) => ({ offset: i * 0.65, drift: Math.sin(i * 1.9) * 15 }));
const dustParticles = [];
const waterRipples = [];
const dripDrops = [];
const wetSandSpots = [];
const tumbleweeds = [];
let tumbleweedTimer = 4;
let whistleRipple = null;

const touchInput = { x: 0, y: 0, sprint: false };

// ---------- resize com DPR (nitidez em telas retina) ----------
function resizeCanvases() {
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  menuCanvas.width = Math.round(view.w * view.dpr);
  menuCanvas.height = Math.round(view.h * view.dpr);
  menuCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  lightCanvas.width = canvas.width;
  lightCanvas.height = canvas.height;
  lightCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvases);
resizeCanvases();

// ---------- consultas de mundo ----------
function isInPond(x, y) {
  const dx = (x - pond.x) / pond.rx;
  const dy = (y - pond.y) / pond.ry;
  return dx * dx + dy * dy <= 0.98;
}

function isNearCampfire(x, y, radius = 34) {
  return Math.hypot(x - campfire.x, y - (campfire.y + 4)) <= radius;
}

function isFacingCampfire() {
  const dx = campfire.x - player.x;
  const dy = campfire.y + 4 - player.y;
  if (Math.hypot(dx, dy) > 62) return false;
  if (player.dir === 'up') return dy < 6;
  if (player.dir === 'down') return dy > -6;
  if (player.dir === 'left') return dx < 6;
  if (player.dir === 'right') return dx > -6;
  return true;
}

function tryRelightCampfire() {
  if (player.dead || player.mounted) return;
  if (fireState.intensity >= 0.999) return;
  if (isNearCampfire(player.x, player.y, 58) && isFacingCampfire()) {
    fireState.intensity = 1;
    fireState.ignitePulse = 1;
    spawnDustOrSplash(campfire.x, campfire.y, -4, true);
  }
}

// ---------- telas ----------
function openMenuScreen() {
  if (player.dead) return;
  currentScreen = 'menu';
  ui.showScreen('menu');
  ui.syncMenuLabels();
}

function resumeOrStartGame() {
  if (player.dead) return;
  hasStartedSession = true;
  currentScreen = 'game';
  ui.closeControls();
  ui.showScreen('game');
}

// ---------- input ----------
const keys = {};

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  keys[key] = true;
  if (currentScreen !== 'game' || player.dead) return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
  if (e.code === 'Space' || key === 'e') toggleMount();
  else if (key === 'f') whistleHorse();
  else if (key === 'y') tryRelightCampfire();
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

// BUGFIX: teclas ficavam presas ao dar alt-tab / perder foco
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  touchInput.x = 0; touchInput.y = 0; touchInput.sprint = false;
});

// ---------- mecânicas ----------
function toggleMount() {
  if (player.dead) return;
  if (player.mounted) {
    player.mounted = false;
    const side = horse.angle - Math.PI / 2;
    player.x = horse.x + Math.cos(side) * 38;
    player.y = horse.y + Math.sin(side) * 38;
    resolveObstacles(player);
    resolveWorldBounds(player);
    player.angle = horse.angle;
    player.facingX = Math.cos(player.angle);
    player.facingY = Math.sin(player.angle);
    player.dir = horse.dir;
  } else if (Math.hypot(player.x - horse.x, player.y - horse.y) <= 65) {
    player.mounted = true;
    horse.whistled = false;
    player.x = horse.x; player.y = horse.y;
    player.angle = horse.angle;
    player.facingX = horse.facingX; player.facingY = horse.facingY;
    player.dir = horse.dir;
  }
}

function whistleHorse() {
  if (player.dead) return;
  whistleRipple = { x: player.x, y: player.y + 8, r: 10, alpha: 1 };
  if (!player.mounted) horse.whistled = true;
}

function triggerPlayerDeath() {
  if (player.dead) return;
  player.dead = true;
  player.mounted = false;
  player.moving = false;
  player.sprinting = false;
  player.hp = 0;
  player.deathPhase = 'banner';
  player.deathTimer = 0;
  ui.showDeath(true);
}

function updateDeathSequence(dt) {
  player.deathTimer += dt;
  if (player.deathPhase === 'banner' && player.deathTimer >= 1.2) {
    player.deathPhase = 'blackout';
  } else if (player.deathPhase === 'blackout' && player.deathTimer >= 5.0) {
    player.x = playerCabin.doorX;
    player.y = playerCabin.doorY + 14;
    player.hp = player.maxHp;
    player.stamina = player.maxStamina;
    player.staminaExhausted = false;
    player.wetTimer = 0; player.wasInWater = false;
    player.dir = 'down'; player.walkCycle = 0;
    horse.x = playerCabin.doorX + 68;
    horse.y = playerCabin.doorY + 22;
    horse.stamina = horse.maxStamina;
    horse.staminaExhausted = false;
    horse.whistled = false; horse.moving = false;
    horse.wetTimer = 0; horse.wasInWater = false;
    horse.dir = 'left';
    ui.showDeath(false);
    player.deathPhase = 'fading';
  } else if (player.deathPhase === 'fading' && player.deathTimer >= 5.8) {
    player.dead = false;
    player.deathPhase = 'none';
    player.deathTimer = 0;
  }
}

// ---------- física ----------
function resolveWorldBounds(entity) {
  const m = 56;
  entity.x = Math.max(m, Math.min(WORLD.width - m, entity.x));
  entity.y = Math.max(m, Math.min(WORLD.height - m, entity.y));
}

function resolveObstacles(entity) {
  for (const obs of obstacles) {
    if (obs.type === 'circle') {
      const dx = entity.x - obs.x;
      const dy = entity.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const min = entity.radius + obs.r;
      if (dist < min && dist > 0.001) {
        const ov = min - dist;
        entity.x += (dx / dist) * ov;
        entity.y += (dy / dist) * ov;
      }
    } else {
      const cx = Math.max(obs.x, Math.min(entity.x, obs.x + obs.w));
      const cy = Math.max(obs.y, Math.min(entity.y, obs.y + obs.h));
      const dx = entity.x - cx;
      const dy = entity.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < entity.radius && dist > 0.001) {
        const ov = entity.radius - dist;
        entity.x += (dx / dist) * ov;
        entity.y += (dy / dist) * ov;
      }
    }
  }
}

function spawnDustOrSplash(x, y, footYOffset, heavy = false) {
  const fy = y + footYOffset;
  if (isInPond(x, fy)) {
    waterRipples.push({ x: x + (Math.random() - 0.5) * 12, y: fy, r: heavy ? 4 : 2.5, maxR: heavy ? 24 : 16, alpha: 0.65 });
  } else {
    dustParticles.push({ x: x + (Math.random() - 0.5) * 10, y: fy, r: heavy ? 5 : 3.5 + Math.random() * 3.5, alpha: heavy ? 0.52 : 0.42 });
  }
}

function spawnDripDrop(originX, originY, spreadX, groundOffsetY) {
  dripDrops.push({
    x: originX + (Math.random() - 0.5) * spreadX,
    y: originY - 2 + Math.random() * 6,
    groundY: originY + groundOffsetY + (Math.random() - 0.5) * 4,
    vy: 75 + Math.random() * 35,
    size: 2.6 + Math.random() * 2.8
  });
}

// ---------- tumbleweeds (mapa vivo) ----------
function updateTumbleweeds(dt, time) {
  tumbleweedTimer -= dt;
  if (tumbleweedTimer <= 0 && tumbleweeds.length < 3) {
    tumbleweedTimer = 9 + Math.random() * 8;
    const fromLeft = Math.random() < 0.6;
    tumbleweeds.push({
      x: fromLeft ? 70 : WORLD.width - 70,
      y: 200 + Math.random() * (WORLD.height - 400),
      vx: (fromLeft ? 1 : -1) * (55 + Math.random() * 45),
      vy: 10 + Math.random() * 24,
      roll: 0, seed: Math.floor(Math.random() * 9999), life: 40
    });
  }
  const gust = Math.sin(time * 0.00025) * 22;
  for (let i = tumbleweeds.length - 1; i >= 0; i--) {
    const tw = tumbleweeds[i];
    tw.vx += gust * dt * 0.4;
    tw.x += tw.vx * dt;
    tw.y += (tw.vy + Math.sin(time * 0.001 + tw.seed) * 14) * dt;
    tw.roll += Math.hypot(tw.vx, tw.vy) * dt * 0.05;
    tw.life -= dt;
    for (const obs of obstacles) {
      if (obs.type !== 'circle') continue;
      const dx = tw.x - obs.x, dy = tw.y - obs.y;
      const d = Math.hypot(dx, dy), min = 14 + obs.r;
      if (d < min && d > 0.001) {
        const nx = dx / d, ny = dy / d;
        const dot = tw.vx * nx + tw.vy * ny;
        tw.vx -= 2 * dot * nx; tw.vy -= 2 * dot * ny;
        tw.x = obs.x + nx * min; tw.y = obs.y + ny * min;
      }
    }
    if (tw.x < 60 || tw.x > WORLD.width - 60) tw.vx *= -0.8;
    if (tw.y < 60 || tw.y > WORLD.height - 60) tw.vy *= -0.8;
    if (tw.life <= 0) tumbleweeds.splice(i, 1);
  }
}

// ---------- câmera (com letterbox centralizado em telas gigantes) ----------
function updateCamera(dt) {
  const focus = player.mounted ? horse : player;
  const maxX = Math.max(0, WORLD.width - view.w);
  const maxY = Math.max(0, WORLD.height - view.h);
  const tx = Math.max(0, Math.min(maxX, focus.x - view.w / 2));
  const ty = Math.max(0, Math.min(maxY, focus.y - view.h / 2));
  const k = Math.min(1, dt * 6);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
}

// ---------- update principal ----------
function updateGame(dt, time) {
  dayCycle.hour = (dayCycle.hour + dayCycle.speedHoursPerSec * dt) % 24;
  if (fireState.douseCooldown > 0) fireState.douseCooldown = Math.max(0, fireState.douseCooldown - dt);
  if (fireState.ignitePulse > 0) fireState.ignitePulse = Math.max(0, fireState.ignitePulse - dt * 2.5);

  if (player.dead) {
    updateDeathSequence(dt);
    updateParticlesAndSpots(dt);
    updateCamera(dt);
    return;
  }

  let moveX = 0, moveY = 0;
  if (keys['w'] || keys['arrowup']) moveY -= 1;
  if (keys['s'] || keys['arrowdown']) moveY += 1;
  if (keys['a'] || keys['arrowleft']) moveX -= 1;
  if (keys['d'] || keys['arrowright']) moveX += 1;
  moveX += touchInput.x;
  moveY += touchInput.y;
  const mlen = Math.hypot(moveX, moveY);
  if (mlen > 1) { moveX /= mlen; moveY /= mlen; }

  const wantsSprint = (keys['shift'] || touchInput.sprint) && mlen > 0.05;

  if (player.mounted) {
    horse.moving = mlen > 0.05;
    player.moving = horse.moving;
    if (wantsSprint && !horse.staminaExhausted && horse.stamina > 0) {
      horse.sprinting = true;
      horse.stamina = Math.max(0, horse.stamina - 16 * dt);
      if (horse.stamina <= 0) { horse.staminaExhausted = true; horse.sprinting = false; }
    } else {
      horse.sprinting = false;
      horse.stamina = Math.min(horse.maxStamina, horse.stamina + (horse.moving ? 8 : 18) * dt);
      if (horse.staminaExhausted && horse.stamina >= horse.maxStamina * 0.28) horse.staminaExhausted = false;
    }
    player.sprinting = horse.sprinting;
    const wetMult = horse.wetTimer > 0 ? (horse.sprinting ? horse.wetSprintMultiplier : horse.wetWalkMultiplier) : 1;
    const speed = (horse.sprinting ? horse.sprintSpeed : horse.walkSpeed) * wetMult;
    if (horse.moving) {
      horse.x += moveX * speed * dt;
      horse.y += moveY * speed * dt;
      horse.angle = Math.atan2(moveY, moveX);
      horse.facingX = moveX; horse.facingY = moveY;
      horse.dir = dirFromVector(moveX, moveY, horse.dir);
      horse.walkCycle += dt * (horse.sprinting ? 20 : 12) * wetMult;
      if (Math.random() < (horse.sprinting ? 0.6 : 0.35)) spawnDustOrSplash(horse.x, horse.y, 12, horse.sprinting);
    } else horse.walkCycle = 0;
    resolveObstacles(horse);
    resolveWorldBounds(horse);
    handleWetness(horse, dt, 11);
    player.x = horse.x; player.y = horse.y;
    player.angle = horse.angle;
    player.facingX = horse.facingX; player.facingY = horse.facingY;
    player.dir = horse.dir;
    player.walkCycle = horse.walkCycle;
  } else {
    player.moving = mlen > 0.05;
    if (wantsSprint && !player.staminaExhausted && player.stamina > 0) {
      player.sprinting = true;
      player.stamina = Math.max(0, player.stamina - 28 * dt);
      if (player.stamina <= 0) { player.staminaExhausted = true; player.sprinting = false; }
    } else {
      player.sprinting = false;
      player.stamina = Math.min(player.maxStamina, player.stamina + (player.moving ? 11 : 24) * dt);
      if (player.staminaExhausted && player.stamina >= player.maxStamina * 0.25) player.staminaExhausted = false;
    }
    const wetMult = player.wetTimer > 0 ? (player.sprinting ? horse.wetSprintMultiplier : player.wetWalkMultiplier) : 1;
    const speed = (player.sprinting ? player.sprintSpeed : player.walkSpeed) * wetMult;
    if (player.moving) {
      player.x += moveX * speed * dt;
      player.y += moveY * speed * dt;
      player.angle = Math.atan2(moveY, moveX);
      player.facingX = moveX; player.facingY = moveY;
      player.dir = dirFromVector(moveX, moveY, player.dir);
      player.walkCycle += dt * (player.sprinting ? 17.5 : 11.5) * wetMult;
      if (Math.random() < 0.28) spawnDustOrSplash(player.x, player.y, 14, player.sprinting);
    } else player.walkCycle = 0;
    resolveObstacles(player);
    resolveWorldBounds(player);
    handleWetness(player, dt, 12);

    if (horse.whistled) {
      const dx = player.x - horse.x, dy = player.y - horse.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 58) {
        const px = horse.x, py = horse.y;
        let nx = dx / dist, ny = dy / dist;
        // BUGFIX: cavalo chamado não trava mais em obstáculos (desvia lateralmente)
        if (horse.steer !== 0) {
          const a = horse.steer;
          const rx = nx * Math.cos(a) - ny * Math.sin(a);
          ny = nx * Math.sin(a) + ny * Math.cos(a);
          nx = rx;
        }
        const cs = horse.walkSpeed * 1.25 * (horse.wetTimer > 0 ? horse.wetWalkMultiplier : 1);
        horse.x += nx * cs * dt;
        horse.y += ny * cs * dt;
        horse.angle = Math.atan2(ny, nx);
        horse.facingX = nx; horse.facingY = ny;
        horse.dir = dirFromVector(nx, ny, horse.dir);
        horse.walkCycle += dt * 15;
        horse.moving = true;
        if (Math.random() < 0.35) spawnDustOrSplash(horse.x, horse.y, 12, true);
        resolveObstacles(horse);
        const moved = Math.hypot(horse.x - px, horse.y - py);
        if (moved < cs * dt * 0.35) {
          horse.stuckTimer += dt;
          if (horse.stuckTimer > 0.4) { horse.steer = horse.steer === 0.7 ? -0.7 : 0.7; horse.stuckTimer = 0; }
        } else {
          horse.stuckTimer = 0;
          if (horse.steer !== 0 && moved > cs * dt * 0.8) horse.steer = 0;
        }
      } else {
        horse.whistled = false; horse.moving = false; horse.walkCycle = 0; horse.steer = 0;
      }
    } else {
      horse.moving = false; horse.sprinting = false; horse.walkCycle = 0;
      horse.stamina = Math.min(horse.maxStamina, horse.stamina + 18 * dt);
      if (horse.staminaExhausted && horse.stamina >= horse.maxStamina * 0.28) horse.staminaExhausted = false;
    }
    handleWetness(horse, dt, 11);
  }

  // Fogueira: apaga com entidade molhada perto
  if (fireState.douseCooldown <= 0 && fireState.intensity > 0) {
    if (horse.wetTimer > 0 && isNearCampfire(horse.x, horse.y, 38)) {
      fireState.intensity = 0;
      fireState.douseCooldown = 0.6;
      for (let i = 0; i < 6; i++) spawnDripDrop(campfire.x, campfire.y - 6, 18, 12);
    } else if (!player.mounted && player.wetTimer > 0 && isNearCampfire(player.x, player.y, 36)) {
      if (fireState.intensity > 0.35) {
        fireState.intensity = 0.35;
        fireState.douseCooldown = 0.7;
        for (let i = 0; i < 4; i++) spawnDripDrop(campfire.x, campfire.y - 4, 14, 10);
      }
    }
  }

  const checkX = player.mounted ? horse.x : player.x;
  const checkY = player.mounted ? horse.y : player.y;
  const fireDist = Math.hypot(checkX - campfire.x, checkY - (campfire.y + 4));
  if (fireState.intensity > 0 && fireDist <= 34) {
    player.hp = Math.max(0, player.hp - 24 * fireState.intensity * dt);
    if (player.hp <= 0) triggerPlayerDeath();
  } else if (fireState.intensity > 0 && fireDist <= 74) {
    // BUGFIX/DESIGN: acampar perto do fogo regenera vida e seca mais rápido
    player.hp = Math.min(player.maxHp, player.hp + 3.2 * dt);
    player.wetTimer = Math.max(0, player.wetTimer - 1.6 * dt);
    horse.wetTimer = Math.max(0, horse.wetTimer - 1.2 * dt);
  }

  updateTumbleweeds(dt, time);
  updateParticlesAndSpots(dt);
  updateCamera(dt);
}

function handleWetness(ent, dt, footOffset) {
  const inWater = isInPond(ent.x, ent.y + footOffset);
  if (inWater) {
    ent.wasInWater = true;
    ent.wetTimer = ent.maxWetTime;
  } else if (ent.wasInWater) {
    ent.wasInWater = false;
    ent.wetTimer = ent.maxWetTime;
  }
  if (ent.wetTimer > 0) {
    const dryRate = ent === player ? (player.sprinting ? 2.4 : 1) : (ent.moving ? 1.15 : 0.62);
    ent.wetTimer = Math.max(0, ent.wetTimer - dryRate * dt);
    ent.dripAccumulator += dt;
    if (ent.dripAccumulator >= (ent.sprinting ? 0.16 : 0.26)) {
      ent.dripAccumulator = 0;
      spawnDripDrop(ent.x, ent.y, ent === player ? 14 : 24, ent === player ? 14 : 13);
    }
  }
}

function updateParticlesAndSpots(dt) {
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    const p = dustParticles[i];
    p.r += dt * 10; p.alpha -= dt * 1.1;
    if (p.alpha <= 0) dustParticles.splice(i, 1);
  }
  for (let i = waterRipples.length - 1; i >= 0; i--) {
    const rw = waterRipples[i];
    rw.r += dt * 24; rw.alpha -= dt * 1.3;
    if (rw.alpha <= 0 || rw.r >= rw.maxR) waterRipples.splice(i, 1);
  }
  for (let i = dripDrops.length - 1; i >= 0; i--) {
    const d = dripDrops[i];
    d.y += d.vy * dt;
    if (d.y >= d.groundY) {
      if (!isInPond(d.x, d.groundY)) {
        wetSandSpots.push({ x: d.x, y: d.groundY, rx: d.size * 1.85, ry: d.size * 0.95, life: 6.5, maxLife: 6.5 });
      }
      dripDrops.splice(i, 1);
    }
  }
  for (let i = wetSandSpots.length - 1; i >= 0; i--) {
    wetSandSpots[i].life -= dt;
    if (wetSandSpots[i].life <= 0) wetSandSpots.splice(i, 1);
  }
  if (whistleRipple) {
    whistleRipple.r += dt * 180;
    whistleRipple.alpha -= dt * 1.4;
    if (whistleRipple.alpha <= 0) whistleRipple = null;
  }
}

// ---------- loop ----------
function gameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
  lastTime = timestamp;
  if (currentScreen === 'menu') {
    render.drawMenuBackground(dt, timestamp);
  } else {
    updateGame(dt, timestamp);
    render.drawGame(timestamp);
    ui.updateHud();
  }
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
