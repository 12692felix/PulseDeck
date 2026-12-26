const note = document.getElementById("note");
const buttons = document.querySelectorAll("[data-period]");
let period = "hour";

function makeChart(id, lines, maxY) {
  return new Chart(document.getElementById(id), {
    type: "line",
    data: {
      labels: [],
      datasets: lines.map(([key, color]) => ({
        key, label: key, data: [], borderColor: color,
        borderWidth: 2, pointRadius: 1.5,
      })),
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: "#9aa4bd", maxTicksLimit: 5 }, grid: { display: false } },
        y: { min: 0, max: maxY, ticks: { color: "#9aa4bd" }, grid: { color: "#2a3350" } },
      },
      plugins: { legend: { display: lines.length > 1 } },
    },
  });
}

const charts = [
  makeChart("cpu", [["cpu", "#4da3ff"]], 100),
  makeChart("memory", [["memory", "#b48cff"]], 100),
  makeChart("battery", [["battery", "#ffd84d"]], 100),
  makeChart("disk", [["read", "#3ddc97"], ["write", "#ffb454"]]),
];

function label(seconds) {
  const options = { hour: "2-digit", minute: "2-digit" };
  if (period === "week") options.weekday = "short";
  return new Date(seconds * 1000).toLocaleString([], options);
}

async function load() {
  const key = localStorage.getItem("pulsedeckKey");
  if (!key) {
    location.href = "index.html";  // enter the key on the live page
    return;
  }
  const requested = period;
  buttons.forEach((b) => b.classList.toggle("active", b.dataset.period === requested));

  try {
    const response = await fetch(`/api/history?period=${requested}`, {
      headers: { "X-Access-Key": encodeURIComponent(key) },
    });
    if (response.status === 401) {
      location.href = "index.html";
      return;
    }
    if (!response.ok) throw new Error("Bad response");
    const { points } = await response.json();
    if (requested !== period) return;  // another button was tapped

    for (const chart of charts) {
      chart.data.labels = points.map((p) => label(p.time));
      for (const dataset of chart.data.datasets) {
        dataset.data = points.map((p) => p[dataset.key]);
      }
      chart.update();
    }
    const empty = points.every((p) => p.cpu === null);
    note.textContent = empty ? "No saved data for this period yet." : "Gaps mean PulseDeck wasn't running.";
  } catch (error) {
    console.error(error);
    note.textContent = "Can't reach your laptop.";
  }
}

buttons.forEach((button) =>
  button.addEventListener("click", () => {
    period = button.dataset.period;
    load();
  })
);

load();
setInterval(load, 60000);