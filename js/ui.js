// ==========================================
// V0.5 - UI: HUD, menu, morte, toque.
// Só lê estado do game.js; nunca simula.
// ==========================================
(() => {
  const menuScreen = document.getElementById('menu-screen');
  const gameScreen = document.getElementById('game-screen');
  const playBtn = document.getElementById('play-btn');
  const controlsBtn = document.getElementById('controls-btn');
  const closeControlsBtn = document.getElementById('close-controls-btn');
  const controlsPanel = document.getElementById('controls-panel');
  const statusIcon = document.getElementById('status-icon');
  const statusText = document.getElementById('status-text');
  const timeIcon = document.getElementById('time-icon');
  const timeText = document.getElementById('time-text');
  const clockHand = document.getElementById('clock-hand');
  const hpFill = document.getElementById('hp-bar-fill');
  const hpText = document.getElementById('hp-text');
  const stFill = document.getElementById('stamina-bar-fill');
  const stText = document.getElementById('stamina-text');
  const vignette = document.getElementById('vignette');
  const deathOverlay = document.getElementById('death-overlay');
  const deathBanner = document.getElementById('death-banner');
  const deathTip = document.getElementById('death-tip');

  const cache = {};
  function setTxt(key, el, val) {
    if (cache[key] !== val) { cache[key] = val; el.textContent = val; }
  }
  function setW(key, el, val) {
    if (cache[key] !== val) { cache[key] = val; el.style.width = val; }
  }

  function updateHud() {
    const light = getLightingState(dayCycle.hour);
    if (player.mounted) {
      setTxt('si', statusIcon, '🐎');
      setTxt('st', statusText, horse.wetTimer > 0 ? 'Montado • cavalo molhado' : 'Montado no cavalo');
    } else {
      setTxt('si', statusIcon, '🤠');
      setTxt('st', statusText, player.wetTimer > 0 ? 'A pé • roupa molhada' : 'A pé');
    }
    setTxt('ti', timeIcon, light.icon);
    setTxt('tt', timeText, `${light.label} • ${formatGameClock(dayCycle.hour)}`);
    clockHand.style.transform = `rotate(${(dayCycle.hour / 24) * 360}deg)`;

    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    setW('hp', hpFill, `${hpPct}%`);
    setTxt('hpt', hpText, `${Math.ceil(player.hp)}`);
    hpFill.classList.toggle('low', hpPct < 30);

    const stam = player.mounted ? horse.stamina / horse.maxStamina : player.stamina / player.maxStamina;
    const stPct = Math.max(0, Math.min(100, stam * 100));
    setW('stf', stFill, `${stPct}%`);
    setTxt('stt', stText, `${Math.round(stPct)}`);

    vignette.style.opacity = player.hp < 40 ? String((1 - player.hp / 40) * 0.85) : '0';
  }

  function showScreen(name) {
    menuScreen.classList.toggle('hidden', name !== 'menu');
    gameScreen.classList.toggle('hidden', name !== 'game');
  }

  function syncMenuLabels() {
    playBtn.textContent = hasStartedSession ? 'Continuar' : 'Jogar';
  }

  function closeControls() {
    controlsPanel.classList.add('hidden');
  }
  function controlsOpen() {
    return !controlsPanel.classList.contains('hidden');
  }

  let deathTimers = [];
  function showDeath(show) {
    deathTimers.forEach(clearTimeout);
    deathTimers = [];
    if (show) {
      deathOverlay.classList.remove('hidden');
      requestAnimationFrame(() => {
        deathOverlay.classList.add('visible');
        deathTimers.push(setTimeout(() => {
          deathBanner.classList.add('show');
          deathTip.classList.add('show');
        }, 180));
      });
    } else {
      deathOverlay.classList.remove('visible');
      deathBanner.classList.remove('show');
      deathTip.classList.remove('show');
      deathTimers.push(setTimeout(() => deathOverlay.classList.add('hidden'), 700));
    }
  }

  // ESC (menu / pausa / fechar controles)
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || player.dead) return;
    if (currentScreen === 'game') openMenuScreen();
    else if (hasStartedSession) {
      if (controlsOpen()) closeControls();
      else resumeOrStartGame();
    }
  });

  playBtn.addEventListener('click', resumeOrStartGame);
  controlsBtn.addEventListener('click', () => controlsPanel.classList.toggle('hidden'));
  closeControlsBtn.addEventListener('click', closeControls);

  // ---------- toque (mobile) ----------
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.body.classList.add('touch');
    const stick = document.getElementById('touch-stick');
    const knob = document.getElementById('touch-knob');
    let stickId = null;

    stick.addEventListener('pointerdown', (e) => {
      stickId = e.pointerId;
      stick.setPointerCapture(stickId);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickId) return;
      const r = stick.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      touchInput.x = dx;
      touchInput.y = dy;
      knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    });
    const release = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      touchInput.x = 0; touchInput.y = 0;
      knob.style.transform = 'translate(0,0)';
    };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);

    const hold = (id, down, up) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); down(); });
      el.addEventListener('pointerup', () => up && up());
      el.addEventListener('pointercancel', () => up && up());
    };
    hold('tb-sprint', () => (touchInput.sprint = true), () => (touchInput.sprint = false));
    hold('tb-mount', () => toggleMount());
    hold('tb-whistle', () => whistleHorse());
    hold('tb-fire', () => tryRelightCampfire());
  }

  syncMenuLabels();
  updateHud();

  window.ui = { updateHud, showScreen, syncMenuLabels, closeControls, showDeath };
})();
