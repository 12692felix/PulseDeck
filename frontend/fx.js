(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MODES = ["full", "calm", "off"];
  let mode = localStorage.getItem("pulsedeckMotion") || (reduced ? "calm" : "full");

  const S = { ready: false, cpu: 0, memory: 0, disk: 0, io: 0, down: 0, up: 0, battery: null };
  const shown = { cpu: 0, memory: 0 };
  const phase = { beat: 0, wave: 0, spin: 0, down: 0, up: 0 };
  let preview = null, time = 0, last = 0, hue = 165;

  const offline = () => document.body.classList.contains("stale");
  const frac = (n) => n - Math.floor(n);
  const el = (id) => document.getElementById(id);

  // ---------- a small canvas in each card ----------
  const W = 96, H = 72, DPR = Math.min(window.devicePixelRatio || 1, 2);
  const card = (id) => el(id).closest(".card");
  const views = {};
  for (const name of ["cpu", "memory", "disk", "battery", "network"]) {
    const canvas = document.createElement("canvas");
    canvas.className = "fx";
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    card(`${name}-value`).append(canvas);
    views[name] = canvas.getContext("2d");
    views[name].scale(DPR, DPR);
  }

  function dot(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  function wave(c, x, width, top, bottom) {
    c.beginPath();
    c.moveTo(x, bottom);
    for (let i = 0; i <= width; i += 2) c.lineTo(x + i, top + Math.sin(i / 8 + phase.wave) * 2.5);
    c.lineTo(x + width, bottom);
    c.fill();
  }

  // ---------- CPU: heartbeat line ----------
  function drawCpu(c) {
    const bump = (p, at, width) => Math.exp(-(((p - at) / width) ** 2));
    c.strokeStyle = offline() ? "#777" : S.cpu >= limits.cpu ? "#ff6b6b" : "#4da3ff";
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= W; x++) {
      const p = frac((x / W) * 1.5 + phase.beat);
      const v = offline() ? 0 : bump(p, 0.45, 0.025) - bump(p, 0.52, 0.025) * 0.45 + bump(p, 0.72, 0.06) * 0.2;
      c.lineTo(x, H * 0.6 - v * 34);
    }
    c.stroke();
  }

  // ---------- Memory: liquid wave ----------
  function drawMemory(c) {
    c.save();
    c.beginPath();
    c.arc(60, 36, 32, 0, Math.PI * 2);
    c.fillStyle = "#0f1420";
    c.fill();
    c.clip();
    c.fillStyle = shown.memory >= limits.memory ? "#ff6b6b" : "#b48cff";
    wave(c, 28, 64, 68 - (shown.memory / 100) * 64, 72);
    c.restore();
  }

  // ---------- Disk: storage ring and sparks ----------
  function drawDisk(c) {
    const ring = (end, color) => {
      c.strokeStyle = color;
      c.lineWidth = 7;
      c.beginPath();
      c.arc(60, 36, 27, -Math.PI / 2, end);
      c.stroke();
    };
    ring(Math.PI * 1.5, "#0f1420");
    ring(-Math.PI / 2 + (S.disk / 100) * Math.PI * 2, S.disk >= 90 ? "#ff6b6b" : "#3ddc97");
    if (S.io > 0.05) {
      const sparks = Math.min(6, 1 + Math.ceil(S.io));
      for (let i = 0; i < sparks; i++) {
        const a = phase.spin + (i * Math.PI * 2) / sparks;
        dot(c, 60 + Math.cos(a) * 27, 36 + Math.sin(a) * 27, 3, "#ffb454");
      }
    }
  }

  // ---------- Network: streaming particles ----------
  function drawNetwork(c) {
    const stream = (mb, x, offset, direction, color) => {
      const count = mb > 0.01 ? Math.min(10, 2 + Math.round(Math.sqrt(mb) * 4)) : 1;
      for (let i = 0; i < count; i++) {
        let y = frac(i / count + offset);
        if (direction < 0) y = 1 - y;
        dot(c, x + Math.sin(i * 7) * 7, y * H, 2.5, color);
      }
    };
    stream(S.down, 38, phase.down, 1, "#3ddc97");
    stream(S.up, 72, phase.up, -1, "#ff7ac8");
  }

  // ---------- Battery ----------
  function batteryState(b) {
    if (!b.plugged && b.percent <= 10) return "critical";
    if (!b.plugged && b.percent <= Math.max(limits.battery, 20)) return "low";
    if (b.plugged && b.percent >= 95) return "full";
    if (b.plugged) return "charging";
    return b.saver ? "saver" : "normal";
  }

  const COLORS = {
    critical: "#ff4d5e", low: "#ff9f43", full: "#3ddc97",
    charging: "#4de1ff", saver: "#ffc247", normal: "#ffd84d",
  };

  function drawBattery(c) {
    const b = preview || S.battery;
    const box = card("battery-value");
    if (!b) return;
    const state = batteryState(b);
    const color = COLORS[state];
    box.dataset.fx = state;
    box.classList.toggle("shake", state === "critical" && mode === "full");

    const beat = state === "critical" ? Math.max(0, Math.sin(time * 9)) * 0.08
      : state === "low" ? Math.sin(time * 4) * 0.03 : 0;
    c.save();
    c.translate(66, 38);
    c.scale(1 + beat, 1 + beat);
    c.translate(-66, -38);

    c.fillStyle = "#e6e9f0";
    c.fillRect(59, 3, 14, 5);
    c.fillStyle = "#0f1420";
    c.fillRect(48, 8, 36, 60);

    const height = (b.percent / 100) * 56;
    c.fillStyle = color;
    if (state === "full") {
      c.shadowColor = color;
      c.shadowBlur = 8 + Math.sin(time * 2) * 6;
    }
    wave(c, 50, 32, 66 - height, 66);
    c.shadowBlur = 0;

    if (state === "full") {
      c.fillStyle = "rgba(255,255,255,.35)";
      c.fillRect(50, 66 - frac(time / 3) * 56, 32, 4);
    }
    if (state === "charging") {
      for (let i = 0; i < 5; i++) {
        const y = 66 - frac(time * 0.6 + i / 5) * height;
        dot(c, 55 + ((i * 13) % 23), y, 2, "rgba(255,255,255,.7)");
      }
    }
    if (b.plugged) {
      c.fillStyle = "#fff";
      c.beginPath();
      [[70, 18], [57, 40], [65, 40], [61, 58], [76, 33], [68, 33]].forEach(([x, y]) => c.lineTo(x, y));
      c.fill();
    }
    c.strokeStyle = "#e6e9f0";
    c.lineWidth = 2;
    c.strokeRect(48, 8, 36, 60);
    c.restore();
  }

  // ---------- aurora background ----------
  const bg = document.createElement("canvas");
  bg.id = "fx-bg";
  document.body.prepend(bg);
  const g = bg.getContext("2d");
  const resize = () => {
    bg.width = Math.ceil(innerWidth / 4);  // low resolution keeps it cheap and soft
    bg.height = Math.ceil(innerHeight / 4);
  };
  addEventListener("resize", resize);
  resize();

  function drawBackground() {
    const { width: w, height: h } = bg;
    const b = preview || S.battery;
    const critical = b && batteryState(b) === "critical";
    const danger = critical || S.cpu >= limits.cpu || S.memory >= limits.memory;
    const busy = S.cpu >= 65 || S.memory >= 75 || (b && batteryState(b) === "low");
    hue += ((danger ? -5 : busy ? 35 : 165) - hue) * 0.04;

    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      const x = w * (0.5 + 0.45 * Math.sin(time * 0.2 * (i + 1) + i * 2));
      const y = h * (0.5 + 0.45 * Math.cos(time * 0.17 * (i + 1) + i));
      const glow = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.6);
      glow.addColorStop(0, `hsla(${hue + i * 25}, 85%, 50%, ${offline() ? 0 : 0.22})`);
      glow.addColorStop(1, "transparent");
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);
    }
    if (mode === "full" && !offline()) {
      for (let i = 0; i < 35; i++) {
        const y = (1 - frac(i * 0.618 + time * (0.01 + (i % 5) * 0.004))) * h;
        dot(g, frac(i * 0.377) * w + Math.sin(time + i) * 3, y, 0.7, `hsla(${hue}, 90%, 75%, .6)`);
      }
    }
  }

  // ---------- main loop ----------
  function writeNumbers() {
    if (!S.ready || offline()) return;
    el("cpu-value").textContent = `${shown.cpu.toFixed(1)}%`;
    el("memory-value").textContent = `${shown.memory.toFixed(1)}%`;
  }

  function paint(dt) {
    const slow = preview?.saver || S.battery?.saver ? 0.5 : 1;
    const step = dt * slow;
    time += step;
    phase.beat += step * (0.5 + S.cpu / 40);
    phase.wave += step * 3;
    phase.spin += step * (1 + Math.min(S.io, 8));
    phase.down += step * (0.2 + Math.min(S.down, 5) * 0.3);
    phase.up += step * (0.2 + Math.min(S.up, 5) * 0.3);

    for (const key of ["cpu", "memory"]) {
      shown[key] += (S[key] - shown[key]) * (dt ? Math.min(1, dt * 6) : 1);
    }
    writeNumbers();

    Object.values(views).forEach((c) => c.clearRect(0, 0, W, H));
    drawCpu(views.cpu);
    drawMemory(views.memory);
    drawDisk(views.disk);
    drawBattery(views.battery);
    drawNetwork(views.network);
    drawBackground();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const fps = mode === "full" ? 30 : 15;
    if (mode === "off" || document.hidden || now - last < 1000 / fps) return;
    const dt = Math.min((now - last) / 1000, 0.1) * (mode === "calm" ? 0.5 : 1);
    last = now;
    paint(dt);
  }

  // ---------- connect to the existing dashboard ----------
  const baseRender = render;
  render = (history) => {
    baseRender(history);
    const r = history[history.length - 1];
    Object.assign(S, {
      ready: true,
      cpu: r.cpu,
      memory: r.memory.percent,
      disk: r.disk.percent,
      io: r.disk.read_mbps + r.disk.write_mbps,
      battery: r.battery,
    });
    if (mode === "off") paint(0);
    else writeNumbers();
  };

  const speedOf = (id) => {
    const text = el(id).textContent;
    const n = parseFloat(text.replace(/[^\d.]/g, "")) || 0;
    return text.includes("KB") ? n / 1024 : n;
  };
  new MutationObserver(() => {
    S.down = speedOf("network-value");
    S.up = speedOf("network-detail");
  }).observe(card("network-value"), { childList: true, subtree: true, characterData: true });

  // process rows glide to their new positions
  const baseDraw = drawProcesses;
  drawProcesses = () => {
    const rows = () => [...el("process-list").children];
    const before = new Map(rows().map((li) => [li.firstChild.textContent, li.getBoundingClientRect().top]));
    baseDraw();
    if (mode !== "full") return;
    for (const li of rows()) {
      const old = before.get(li.firstChild.textContent);
      const from = old === undefined
        ? { opacity: 0, transform: "translateX(-24px)" }
        : { transform: `translateY(${old - li.getBoundingClientRect().top}px)` };
      li.animate([from, { opacity: 1, transform: "none" }], { duration: 600, easing: "ease-out" });
    }
  };

  // ---------- motion switch and battery previews ----------
  const panel = document.createElement("details");
  panel.className = "settings";
  panel.innerHTML = `<summary>Motion and previews</summary>
    <button id="motion"></button>
    <p class="detail">Preview battery animations:</p>
    <div id="previews"></div>`;
  document.querySelector(".settings").after(panel);

  const PREVIEWS = {
    Charging: { percent: 55, plugged: true },
    Full: { percent: 100, plugged: true },
    Low: { percent: 18, plugged: false },
    "Very low": { percent: 7, plugged: false },
    Saver: { percent: 40, plugged: false, saver: true },
    Live: null,
  };
  for (const [name, value] of Object.entries(PREVIEWS)) {
    const button = document.createElement("button");
    button.textContent = name;
    button.addEventListener("click", () => {
      preview = value;
      if (mode === "off") paint(0);
    });
    el("previews").append(button, " ");
  }

  function setMode(next) {
    mode = next;
    localStorage.setItem("pulsedeckMotion", mode);
    document.body.dataset.motion = mode;
    el("motion").textContent = `Motion: ${mode[0].toUpperCase()}${mode.slice(1)}`;
    paint(0);
  }
  el("motion").addEventListener("click", () => setMode(MODES[(MODES.indexOf(mode) + 1) % 3]));

  setMode(mode);
  requestAnimationFrame(frame);
})();