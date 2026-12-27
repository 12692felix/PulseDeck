(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mode = localStorage.getItem("pulsedeckMotion") || (reduced ? "calm" : "full");
  document.body.dataset.motion = mode;

  const DRAW_MS = 1200, REPLAY_SECONDS = 10;
  const PEAKS = ["cpu", "memory", "network-chart"];
  let period = "hour", cursor = null, playing = false, last = 0;

  const charts = () => Object.values(Chart.instances);
  const valid = (values) => values.filter((v) => v !== null && v !== undefined);

  // 0 to 1 while a chart is drawing in, otherwise 1
  function progress(chart) {
    if (!chart.$start) return 1;
    const t = Math.min((performance.now() - chart.$start) / DRAW_MS, 1);
    return 1 - (1 - t) ** 3;
  }

  // ---------- average and peak chips ----------
  function renderStats(chart) {
    const card = chart.canvas.closest(".card");
    let line = card.querySelector(".chips");
    if (!line) {
      line = document.createElement("p");
      line.className = "chips";
      card.querySelector("h2").after(line);
    }
    const percent = ["cpu", "memory", "battery"].includes(chart.canvas.id);
    const show = (n) => (percent ? `${Math.round(n * progress(chart))}%` : (n * progress(chart)).toFixed(2));
    const chips = [];
    for (const set of chart.data.datasets) {
      const values = valid(set.data);
      if (!values.length) continue;
      const name = percent ? "" : `${set.label.replace(" MB/s", "")} `;
      const average = values.reduce((a, b) => a + b, 0) / values.length;
      chips.push(chart.canvas.id === "battery" ? `Low ${show(Math.min(...values))}` : `${name}avg ${show(average)}`);
      chips.push(`${name}${chart.canvas.id === "battery" ? "High" : "peak"} ${show(Math.max(...values))}`);
    }
    line.replaceChildren(...chips.map((text) => {
      const chip = document.createElement("span");
      chip.textContent = text;
      return chip;
    }));
  }

  // ---------- draw-in, peak markers and replay line ----------
  Chart.register({
    id: "pulse",
    afterUpdate(chart) {
      const hasData = chart.data.datasets.some((set) => valid(set.data).length);
      if (hasData && chart.$period !== period) {
        chart.$period = period;
        if (mode !== "off") chart.$start = performance.now();
      }
      if (chart.data.labels.length) renderStats(chart);
    },
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea: a } = chart;
      ctx.save();
      ctx.beginPath();
      ctx.rect(a.left - 5, a.top - 10, (a.width + 10) * progress(chart), a.height + 20);
      ctx.clip();
    },
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a } = chart;
      if (PEAKS.includes(chart.canvas.id)) {
        const beat = mode === "full" ? (performance.now() / 1200) % 1 : 0.3;
        chart.data.datasets.forEach((set, i) => {
          const values = valid(set.data);
          if (!values.length) return;
          const point = chart.getDatasetMeta(i).data[set.data.indexOf(Math.max(...values))];
          if (!point) return;
          ctx.fillStyle = ctx.strokeStyle = set.borderColor;
          ctx.beginPath();
          ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1 - beat;
          ctx.beginPath();
          ctx.arc(point.x, point.y, 4 + beat * 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        });
      }
      ctx.restore();

      if (cursor === null) return;
      const index = Math.round(cursor * (chart.data.labels.length - 1));
      const x = chart.scales.x.getPixelForValue(index);
      ctx.save();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#4da3ff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x, a.top);
      ctx.lineTo(x, a.bottom);
      ctx.stroke();
      ctx.restore();
    },
  });

  // ---------- replay controls ----------
  const bar = document.createElement("div");
  bar.className = "replay";
  bar.innerHTML = `<button id="play">▶ Replay</button>
    <input id="scrub" type="range" min="0" max="1" step="0.001" value="0" aria-label="Time">
    <p id="readout">Press replay or drag the slider</p>`;
  document.querySelector(".periods").after(bar);
  const play = document.getElementById("play");
  const scrub = document.getElementById("scrub");
  const readout = document.getElementById("readout");

  function moveTo(position) {
    cursor = position;
    scrub.value = position ?? 0;
    const parts = [];
    for (const chart of charts()) {
      const index = Math.round((position ?? 0) * (chart.data.labels.length - 1));
      const value = chart.data.datasets[0]?.data[index];
      const id = chart.canvas.id;
      if (id === "cpu") {
        parts.unshift(chart.data.labels[index] ?? "");
        parts.push(value == null ? "PulseDeck was off" : `CPU ${Math.round(value)}%`);
      }
      if (value != null && id === "memory") parts.push(`Memory ${Math.round(value)}%`);
      if (value != null && id === "network-chart") parts.push(`Down ${value.toFixed(2)} MB/s`);
      chart.draw();
    }
    readout.textContent = position === null ? "Press replay or drag the slider" : parts.join(" · ");
  }

  function setPlaying(next) {
    playing = next;
    play.textContent = playing ? "⏸ Pause" : "▶ Replay";
  }

  play.addEventListener("click", () => {
    if (!playing && (cursor === null || cursor >= 1)) cursor = 0;
    setPlaying(!playing);
  });
  scrub.addEventListener("input", () => {
    setPlaying(false);
    moveTo(Number(scrub.value));
  });
  document.querySelectorAll("[data-period]").forEach((button) =>
    button.addEventListener("click", () => {
      period = button.dataset.period;
      setPlaying(false);
      moveTo(null);
    })
  );

  // ---------- animation loop ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 50) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    if (playing) {
      moveTo(Math.min(cursor + dt / REPLAY_SECONDS, 1));
      if (cursor >= 1) setPlaying(false);
    }
    for (const chart of charts()) {
      if (chart.$start) {
        if (performance.now() - chart.$start >= DRAW_MS) chart.$start = 0;
        renderStats(chart);
        chart.draw();
      } else if (mode === "full" && PEAKS.includes(chart.canvas.id)) {
        chart.draw();
      }
    }
  }
  requestAnimationFrame(frame);
})();