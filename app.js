const $ = selector => document.querySelector(selector);
const canvas = $("#gameCanvas");
const ctx = canvas.getContext("2d");
const width = canvas.width;
const height = canvas.height;
const lanes = [145, 210, 275];
const player = { lane: 1, x: lanes[1], y: 565 };
const state = {
  mode: "ready",
  score: 0,
  best: Number(localStorage.getItem("lane-shift-best") || 0),
  distance: 0,
  speed: 300,
  roadOffset: 0,
  spawnTimer: 0,
  objects: [],
  particles: [],
  boosting: false,
  boost: 1,
  sound: localStorage.getItem("lane-shift-sound") !== "off",
  lastTime: 0,
  audio: null
};

function playSound(kind) {
  if (!state.sound) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  state.audio ||= new AudioContext();
  if (state.audio.state === "suspended") state.audio.resume();
  const now = state.audio.currentTime;
  const oscillator = state.audio.createOscillator();
  const gain = state.audio.createGain();
  oscillator.connect(gain);
  gain.connect(state.audio.destination);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(kind === "crash" ? 0.18 : 0.11, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "crash" ? 0.48 : 0.26));

  if (kind === "coin") {
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
  } else if (kind === "crash") {
    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(190, now);
    oscillator.frequency.exponentialRampToValueAtTime(48, now + 0.35);
  } else if (kind === "boost") {
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(240, now);
    oscillator.frequency.exponentialRampToValueAtTime(740, now + 0.2);
  } else {
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(420, now);
    oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.13);
  }
  oscillator.start(now);
  oscillator.stop(now + 0.5);
}

function updateScoreboard() {
  $("#scoreValue").textContent = String(Math.floor(state.score)).padStart(6, "0");
  $("#bestValue").textContent = String(state.best).padStart(6, "0");
  $("#speedValue").textContent = state.mode === "running" ? Math.round(state.speed / 3.4) : "0";
}

function setOverlay(eyebrow, title, message, button) {
  $("#overlayEyebrow").textContent = eyebrow;
  $("#overlayTitle").innerHTML = title;
  $("#overlayMessage").innerHTML = message;
  $("#startButton").innerHTML = `${button} <span>↗</span>`;
  $("#gameOverlay").classList.remove("hidden");
}

function startGame() {
  state.mode = "running";
  state.score = 0;
  state.distance = 0;
  state.speed = 300;
  state.spawnTimer = 0.45;
  state.objects = [];
  state.particles = [];
  state.boost = 1;
  state.boosting = false;
  player.lane = 1;
  player.x = lanes[1];
  $("#gameOverlay").classList.add("hidden");
  $("#gameStatus").textContent = "EYES UP. VIBE OUT.";
  updateScoreboard();
  if (state.audio?.state === "suspended") state.audio.resume();
}

function endGame() {
  if (state.mode !== "running") return;
  state.mode = "over";
  state.boosting = false;
  const finalScore = Math.floor(state.score);
  const isNewBest = finalScore > state.best;
  if (isNewBest) {
    state.best = finalScore;
    localStorage.setItem("lane-shift-best", String(state.best));
  }
  playSound("crash");
  $("#gameStatus").textContent = "THE PLOT TWIST.";
  updateScoreboard();
  setOverlay(
    isNewBest ? "NEW PERSONAL BEST" : "RUN IT BACK?",
    "THAT'S A<br>WRAP.",
    `SCORE: <strong>${String(finalScore).padStart(6, "0")}</strong><br>${isNewBest ? "Main character energy." : "The road misses you already."}`,
    "PLAY AGAIN"
  );
}

function togglePause() {
  if (state.mode === "running") {
    state.mode = "paused";
    state.boosting = false;
    $("#gameStatus").textContent = "PAUSED. DEEP BREATH.";
    setOverlay("THE ROAD CAN WAIT", "TAKE<br>FIVE.", "Your run is paused.<br>Jump back in when you're ready.", "KEEP DRIVING");
  } else if (state.mode === "paused") {
    state.mode = "running";
    $("#gameOverlay").classList.add("hidden");
    $("#gameStatus").textContent = "EYES UP. VIBE OUT.";
    state.lastTime = performance.now();
  }
}

function changeLane(direction) {
  if (state.mode !== "running") return;
  const nextLane = Math.max(0, Math.min(lanes.length - 1, player.lane + direction));
  if (nextLane === player.lane) return;
  player.lane = nextLane;
  playSound("shift");
}

function beginBoost() {
  if (state.mode !== "running" || state.boost <= 0.06) return;
  if (!state.boosting) playSound("boost");
  state.boosting = true;
}

function endBoost() {
  state.boosting = false;
}

function spawnObject() {
  const pickup = Math.random() < 0.19;
  const lane = Math.floor(Math.random() * lanes.length);
  state.objects.push({
    lane,
    y: -90,
    type: pickup ? "nitro" : "traffic",
    color: ["#ff805e", "#c5f36c", "#a99bff", "#ffcb5b"][Math.floor(Math.random() * 4)]
  });
}

function burst(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const force = 45 + Math.random() * 170;
    state.particles.push({
      x, y, color, life: 0.45 + Math.random() * 0.45,
      vx: Math.cos(angle) * force, vy: Math.sin(angle) * force,
      size: 2 + Math.random() * 5
    });
  }
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawCar(x, y, color, isPlayer = false) {
  ctx.save();
  ctx.translate(x, y);
  if (isPlayer && state.boosting) {
    ctx.globalAlpha = 0.45 + Math.random() * 0.3;
    ctx.fillStyle = "#d1ff65";
    ctx.beginPath();
    ctx.moveTo(-11, 34);
    ctx.lineTo(0, 76 + Math.random() * 22);
    ctx.lineTo(11, 34);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "rgba(0,0,0,.32)";
  roundedRect(-27, -34, 58, 84, 15);
  ctx.fillStyle = color;
  roundedRect(-25, -40, 50, 80, 14);
  ctx.fillStyle = "rgba(12,17,19,.78)";
  roundedRect(-17, isPlayer ? -21 : -25, 34, 23, 8);
  ctx.fillStyle = "rgba(222,255,255,.3)";
  roundedRect(-13, isPlayer ? -18 : -22, 7, 16, 3);
  ctx.fillStyle = isPlayer ? "#eaffb5" : "#ff7162";
  roundedRect(-18, 30, 10, 4, 2);
  roundedRect(8, 30, 10, 4, 2);
  if (isPlayer) {
    ctx.fillStyle = "#18201b";
    roundedRect(-4, 4, 8, 19, 3);
    ctx.fillStyle = "#f4f4e9";
    roundedRect(-20, -34, 6, 4, 2);
    roundedRect(14, -34, 6, 4, 2);
  }
  ctx.restore();
}

function drawRoad() {
  ctx.fillStyle = "#17201b";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#212822";
  ctx.fillRect(60, 0, 300, height);
  ctx.fillStyle = "#d1ff65";
  ctx.fillRect(65, 0, 3, height);
  ctx.fillRect(352, 0, 3, height);
  ctx.fillStyle = "rgba(255,255,255,.08)";
  ctx.fillRect(75, 0, 2, height);
  ctx.fillRect(343, 0, 2, height);
  ctx.fillStyle = "rgba(255,255,255,.38)";
  const dashHeight = 42;
  const gap = 38;
  const offset = state.roadOffset % (dashHeight + gap);
  for (const x of [160, 260]) {
    for (let y = -dashHeight + offset; y < height; y += dashHeight + gap) {
      ctx.fillRect(x - 2, y, 4, dashHeight);
    }
  }
  for (let y = -100 + (state.roadOffset * 1.4) % 160; y < height; y += 160) {
    ctx.fillStyle = "rgba(209,255,101,.35)";
    ctx.fillRect(25, y, 12, 3);
    ctx.fillRect(383, y + 60, 12, 3);
  }
  const glow = ctx.createLinearGradient(0, 0, 0, height);
  glow.addColorStop(0, "rgba(12,15,12,.08)");
  glow.addColorStop(1, "rgba(8,10,8,.35)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawNitro(item) {
  const x = lanes[item.lane];
  ctx.save();
  ctx.translate(x, item.y);
  ctx.shadowColor = "#d1ff65";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#d1ff65";
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#17201b";
  ctx.font = "900 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("✦", 0, 1);
  ctx.restore();
}

function update(dt) {
  if (state.mode !== "running") return;
  state.distance += dt * (state.boosting ? 1.8 : 1);
  state.speed = Math.min(570, 300 + state.distance * 0.65);
  if (state.boosting && state.boost > 0) state.boost = Math.max(0, state.boost - dt * 0.48);
  else state.boosting = false;
  if (!state.boosting) state.boost = Math.min(1, state.boost + dt * 0.055);
  $("#boostButton").disabled = state.boost <= 0.06;
  state.score += dt * (state.boosting ? 180 : 100);
  state.roadOffset += state.speed * dt;
  player.x += (lanes[player.lane] - player.x) * Math.min(1, dt * 12);

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnObject();
    state.spawnTimer = Math.max(0.48, 0.92 - state.distance / 850) + Math.random() * 0.2;
  }

  for (const item of state.objects) {
    item.y += state.speed * dt;
    if (item.lane === player.lane && Math.abs(item.y - player.y) < (item.type === "nitro" ? 52 : 60)) {
      if (item.type === "nitro") {
        item.collected = true;
        state.boost = Math.min(1, state.boost + 0.48);
        state.score += 300;
        burst(lanes[item.lane], item.y, "#d1ff65");
        playSound("coin");
      } else {
        endGame();
        return;
      }
    }
  }
  state.objects = state.objects.filter(item => item.y < height + 100 && !item.collected);

  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter(particle => particle.life > 0);
  updateScoreboard();
}

function draw() {
  drawRoad();
  for (const item of state.objects) {
    if (item.type === "nitro") drawNitro(item);
    else drawCar(lanes[item.lane], item.y, item.color);
  }
  drawCar(player.x, player.y, "#d1ff65", true);
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.min(1, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
  const barWidth = 100;
  ctx.fillStyle = "rgba(0,0,0,.38)";
  roundedRect(160, 633, barWidth, 8, 4);
  ctx.fillStyle = "#d1ff65";
  roundedRect(160, 633, barWidth * state.boost, 8, 4);
}

function frame(time) {
  const dt = Math.min((time - (state.lastTime || time)) / 1000, 0.04);
  state.lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

$("#startButton").addEventListener("click", () => {
  if (state.mode === "paused") togglePause();
  else startGame();
});
$("#leftButton").addEventListener("click", () => changeLane(-1));
$("#rightButton").addEventListener("click", () => changeLane(1));
$("#boostButton").addEventListener("pointerdown", event => {
  event.preventDefault();
  beginBoost();
});
$("#boostButton").addEventListener("pointerup", endBoost);
$("#boostButton").addEventListener("pointercancel", endBoost);
$("#boostButton").addEventListener("lostpointercapture", endBoost);
$("#soundButton").addEventListener("click", () => {
  state.sound = !state.sound;
  localStorage.setItem("lane-shift-sound", state.sound ? "on" : "off");
  $("#soundLabel").textContent = state.sound ? "SOUND ON" : "SOUND OFF";
  $("#soundButton").setAttribute("aria-label", `Turn sound ${state.sound ? "off" : "on"}`);
  if (state.sound) playSound("shift");
});

document.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  if (key === "arrowleft" || key === "a") changeLane(-1);
  if (key === "arrowright" || key === "d") changeLane(1);
  if (key === "shift") beginBoost();
  if (key === " " && state.mode === "running") togglePause();
  else if (key === " " && state.mode === "paused") togglePause();
  else if (key === " " && (state.mode === "ready" || state.mode === "over")) startGame();
});
document.addEventListener("keyup", event => {
  if (event.key === "Shift") endBoost();
});

$("#soundLabel").textContent = state.sound ? "SOUND ON" : "SOUND OFF";
$("#soundButton").setAttribute("aria-label", `Turn sound ${state.sound ? "off" : "on"}`);
updateScoreboard();
requestAnimationFrame(frame);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
