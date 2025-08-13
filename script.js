(() => {
  // Canvas & UI
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const stateTitle = document.getElementById('stateTitle');
  const scoreEl = document.getElementById('score');
  const highEl = document.getElementById('high');
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const restartBtn = document.getElementById('restartBtn');
  const muteBtn = document.getElementById('muteBtn');
  const touchPause = document.getElementById('touchPause');

  // Grid
  const COLS = 28;
  const ROWS = 28;
  const CELL = Math.floor(canvas.width / COLS);
  canvas.height = CELL * ROWS;
  canvas.width = CELL * COLS;

  // Game state
  let snake, dir, nextDir, flower, score, high, playing, rafId, lastStep = 0, stepEvery = 135; // slower start
  let particles = [];
  let muted = false;

  // Sounds
  const audio = new (window.AudioContext || window.webkitAudioContext)();
  function beep(freq = 440, dur = 0.06, type = 'sine', gain = 0.03) {
    if (muted) return;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g); g.connect(audio.destination);
    o.start();
    setTimeout(() => { o.stop(); }, dur * 1000);
  }

  // High score
  high = Number(localStorage.getItem('snake_flower_high') || 0);
  highEl.textContent = high;

  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const eq = (a, b) => a.x === b.x && a.y === b.y;

  function placeFlower() {
    let p;
    do {
      p = { x: randInt(0, COLS - 1), y: randInt(0, ROWS - 1) };
    } while (snake.some(s => eq(s, p)));
    flower = p;
  }

  function reset() {
    score = 0;
    scoreEl.textContent = score;
    const startX = Math.floor(COLS / 2), startY = Math.floor(ROWS / 2);
    snake = [{ x: startX, y: startY }, { x: startX - 1, y: startY }];
    dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 };
    placeFlower();
    particles = [];
    stepEvery = 135; // 50% slower start
  }

  function start() {
    playing = true;
    overlay.style.display = 'none';
    lastStep = performance.now();
    loop();
  }

  function pauseToggle() {
    if (!playing) { start(); stateTitle.textContent = 'Paused'; }
    else {
      playing = false;
      cancelAnimationFrame(rafId);
      overlay.style.display = 'grid';
      stateTitle.textContent = 'Paused — Press Space to Resume';
    }
  }

  function drawCell(x, y, color, radius = 6) {
    const px = x * CELL, py = y * CELL;
    const pad = Math.max(2, Math.floor(CELL * 0.12));
    const w = CELL - pad * 2, h = CELL - pad * 2;
    ctx.beginPath();
    roundRect(ctx, px + pad, py + pad, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w/2, h/2);
    ctx.moveTo(x+rr, y);
    ctx.arcTo(x+w, y, x+w, y+h, rr);
    ctx.arcTo(x+w, y+h, x, y+h, rr);
    ctx.arcTo(x, y+h, x, y, rr);
    ctx.arcTo(x, y, x+w, y, rr);
    ctx.closePath();
  }

  function drawBackgroundGrid() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.12;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = '#b5ffe0';
          ctx.fillRect(x * CELL + CELL/2 - 0.8, y * CELL + CELL/2 - 0.8, 1.6, 1.6);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSnake() {
    for (let i = snake.length - 1; i >= 1; i--) {
      const seg = snake[i];
      const shade = 180 - Math.min(120, (snake.length - i) * 4);
      drawCell(seg.x, seg.y, `hsl(160 80% ${shade}%)`, 8);
    }
    const head = snake[0];
    drawCell(head.x, head.y, 'hsl(160 90% 60%)', 10);

    const cx = head.x * CELL + CELL / 2;
    const cy = head.y * CELL + CELL / 2;
    const eyeOffset = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    if (dir.x !== 0) {
      ctx.beginPath(); ctx.arc(cx + (dir.x > 0 ? 6 : -6), cy - eyeOffset, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + (dir.x > 0 ? 6 : -6), cy + eyeOffset, 2.3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(cx - eyeOffset, cy + (dir.y > 0 ? 6 : -6), 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + eyeOffset, cy + (dir.y > 0 ? 6 : -6), 2.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawFlower() {
    const px = flower.x * CELL + CELL / 2;
    const py = flower.y * CELL + CELL / 2;
    ctx.font = `${Math.floor(CELL * 0.9)}px system-ui, Apple Color Emoji, Segoe UI Emoji`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255, 140, 200, 0.7)';
    ctx.shadowBlur = 14;
    ctx.fillText('🌸', px, py + 1);
    ctx.shadowBlur = 0;
  }

  function spawnPetals(x, y) {
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 1.6;
      particles.push({
        x: x * CELL + CELL / 2,
        y: y * CELL + CELL / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 30 + Math.random() * 20
      });
    }
  }
  function drawParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.02; p.life -= 1;
      ctx.globalAlpha = Math.max(0, p.life / 50);
      ctx.font = `${Math.floor(CELL * 0.4)}px system-ui`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🌺', p.x, p.y);
      ctx.globalAlpha = 1;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    if (!lastStep) lastStep = now;
    if (now - lastStep < stepEvery) return;
    lastStep = now;
    step();
    render();
  }

  function step() {
    if ((nextDir.x !== -dir.x || nextDir.y !== -dir.y) && !(dir.x === nextDir.x && dir.y === nextDir.y)) {
      dir = nextDir;
    }
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0) head.x = COLS - 1;
    if (head.x >= COLS) head.x = 0;
    if (head.y < 0) head.y = ROWS - 1;
    if (head.y >= ROWS) head.y = 0;

    if (snake.some(s => eq(s, head))) {
      gameOver();
      return;
    }
    snake.unshift(head);

    if (eq(head, flower)) {
      score += 1;
      scoreEl.textContent = score;
      high = Math.max(high, score);
      localStorage.setItem('snake_flower_high', String(high));
      highEl.textContent = high;
      placeFlower();
      spawnPetals(head.x, head.y);
      beep(880, 0.07, 'triangle', 0.04);
      stepEvery = Math.max(72, stepEvery - 2); // min speed also slower
    } else {
      snake.pop();
    }
  }

  function render() {
    drawBackgroundGrid();
    drawFlower();
    drawSnake();
    drawParticles();
  }

  function gameOver() {
    playing = false;
    cancelAnimationFrame(rafId);
    beep(220, 0.12, 'sawtooth', 0.05);
    setTimeout(() => beep(196, 0.12, 'sawtooth', 0.05), 100);
    overlay.style.display = 'grid';
    stateTitle.textContent = `Game Over — Score ${score}`;
  }

  function setDir(nx, ny) {
    nextDir = { x: nx, y: ny };
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') setDir(0, -1);
    if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') setDir(0, 1);
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') setDir(-1, 0);
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') setDir(1, 0);
    if (e.code === 'Space') pauseToggle();
  });

  document.querySelectorAll('.tp[data-dir]').forEach(btn => {
    btn.addEventListener('click', () => {
      const d = btn.getAttribute('data-dir');
      if (d === 'up') setDir(0, -1);
      if (d === 'down') setDir(0, 1);
      if (d === 'left') setDir(-1, 0);
      if (d === 'right') setDir(1, 0);
    });
  });
  touchPause.addEventListener('click', pauseToggle);

  startBtn.addEventListener('click', () => { if (!playing) start(); });
  pauseBtn.addEventListener('click', pauseToggle);
  restartBtn.addEventListener('click', () => { reset(); start(); });
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    if (audio.state === 'suspended') audio.resume();
  });

  reset();
  render();
  overlay.style.display = 'grid';
  stateTitle.textContent = 'Press Space to Start';
})();
