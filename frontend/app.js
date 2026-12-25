const POINTS = 150;
const $ = (id) => document.getElementById(id);

function makeChart(id, lines, maxY) {
  return new Chart($(id), {
    type: "line",
    data: {
      labels: Array(POINTS).fill(""),
      datasets: lines.map(([label, color]) => ({
        label, data: [], borderColor: color,
        borderWidth: 2, pointRadius: 0, tension: 0.3,
      })),
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      scales: {
        x: { display: false },
        y: { min: 0, max: maxY, ticks: { color: "#9aa4bd" }, grid: { color: "#2a3350" } },
      },
      plugins: {
        legend: { display: lines.length > 1, labels: { color: "#9aa4bd" } },
      },
    },
  });
}

const charts = {
  cpu: makeChart("cpu-chart", [["CPU %", "#4da3ff"]], 100),
  memory: makeChart("memory-chart", [["Memory %", "#b48cff"]], 100),
  disk: makeChart("disk-chart", [["Read MB/s", "#3ddc97"], ["Write MB/s", "#ffb454"]]),
  battery: makeChart("battery-chart", [["Battery %", "#ffd84d"]], 100),
};

function updateChart(chart, ...series) {
  series.forEach((values, i) => {
    const padding = Array(Math.max(POINTS - values.length, 0)).fill(null);
    chart.data.datasets[i].data = padding.concat(values);
  });
  chart.update();
}

function setWarning(valueId, isHigh) {
  $(valueId).closest(".card").classList.toggle("warn", isHigh);
}

function batteryText(battery) {
  if (battery.seconds_left !== null) {
    const hours = Math.floor(battery.seconds_left / 3600);
    const minutes = Math.floor((battery.seconds_left % 3600) / 60);
    return `On battery, ${hours}h ${minutes}m left`;
  }
  return battery.plugged ? "Plugged in" : "On battery";
}

function render(history) {
  const { cpu, memory, disk, battery } = history[history.length - 1];

  $("cpu-value").textContent = `${cpu}%`;
  $("memory-value").textContent = `${memory.percent}%`;
  $("memory-detail").textContent = `${memory.used_gb} of ${memory.total_gb} GB used`;
  $("disk-value").textContent = `${disk.percent}%`;
  $("disk-detail").textContent = `${disk.free_gb} GB free`;
  $("battery-value").textContent = battery ? `${battery.percent}%` : "N/A";
  $("battery-detail").textContent = battery ? batteryText(battery) : "No battery found";
  $("saver-badge").hidden = !battery?.saver;

  setWarning("cpu-value", cpu >= limits.cpu);
  setWarning("memory-value", memory.percent >= limits.memory);
  setWarning("disk-value", disk.percent >= 90);
  setWarning("battery-value",
    Boolean(battery && !battery.plugged && battery.percent <= limits.battery));

  updateChart(charts.cpu, history.map((r) => r.cpu));
  updateChart(charts.memory, history.map((r) => r.memory.percent));
  updateChart(
    charts.disk,
    history.map((r) => r.disk.read_mbps),
    history.map((r) => r.disk.write_mbps)
  );
  updateChart(charts.battery, history.map((r) => r.battery?.percent ?? null));

  checkAlerts(history);
}

let accessKey = localStorage.getItem("pulsedeckKey") || "";
let lastUpdate = null;
let timer = null;
let busy = false;

function setStatus(online) {
  $("status").textContent = online ? "● Live" : "● Offline";
  $("status").className = online ? "online" : "offline";
  document.body.classList.toggle("stale", !online);
  $("banner").hidden = online;
  if (!online) {
    const since = lastUpdate ? ` Last update: ${lastUpdate.toLocaleTimeString()}.` : "";
    $("banner").textContent = `Can't reach your laptop. Retrying…${since}`;
  }
}

async function refresh() {
  if (busy) return;
  clearTimeout(timer);

  if (!accessKey) {
    const entered = window.prompt("Enter your PulseDeck access key");
    if (entered === null) {
      $("status").textContent = "● Locked (reload to retry)";
      $("status").className = "offline";
      return;
    }
    accessKey = entered.trim();
  }

  busy = true;
  try {
    const response = await fetch("/api/stats", {
      headers: { "X-Access-Key": encodeURIComponent(accessKey) },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) {
      accessKey = "";
      localStorage.removeItem("pulsedeckKey");
    } else {
      if (!response.ok) throw new Error("Bad response");
      localStorage.setItem("pulsedeckKey", accessKey);
      const data = await response.json();
      if (data.history.length) render(data.history);
      lastUpdate = new Date();
      setStatus(true);
    }
  } catch (error) {
    console.error(error);
    setStatus(false);
  }
  busy = false;
  timer = setTimeout(refresh, 2000);
}

// refresh immediately when you come back to the tab
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});

refresh();