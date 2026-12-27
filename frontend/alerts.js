const ALERT_DEFAULTS = { battery: 20, cpu: 85, memory: 85 };
const SUSTAINED = 15;               // 15 readings x 2 s = 30 seconds
const COOLDOWN_MS = 5 * 60 * 1000;  // 5 minutes between repeats

const byId = (id) => document.getElementById(id);
const lastFired = {};

function loadLimits() {
  try {
    return { ...ALERT_DEFAULTS, ...JSON.parse(localStorage.getItem("pulsedeckLimits")) };
  } catch {
    return { ...ALERT_DEFAULTS };
  }
}

const limits = loadLimits();

// Names the heaviest app, using the list that processes.js has loaded
function topApp(type) {
  const app = typeof processData !== "undefined" && processData?.[type]?.[0];
  if (!app) return "";
  const amount = type === "cpu" ? `${app.cpu}%` : `${app.memory_mb} MB`;
  return `. Top app: ${app.name} (${amount})`;
}

function showAlert(message) {
  const item = document.createElement("button");
  item.className = "alert";
  item.textContent = `⚠ ${new Date().toLocaleTimeString()} - ${message} (tap to dismiss)`;
  item.addEventListener("click", () => item.remove());
  byId("alerts").prepend(item);
  while (byId("alerts").children.length > 3) byId("alerts").lastElementChild.remove();
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

function fire(type, message) {
  if (Date.now() - (lastFired[type] || 0) < COOLDOWN_MS) return;
  lastFired[type] = Date.now();
  showAlert(message);
}

function checkAlerts(history) {
  const recent = history.slice(-SUSTAINED);
  const full = recent.length === SUSTAINED;
  const battery = history[history.length - 1].battery;

  if (battery && !battery.plugged && battery.percent <= limits.battery) {
    fire("battery", `Battery low: ${battery.percent}%`);
  }
  if (full && recent.every((r) => r.cpu >= limits.cpu)) {
    fire("cpu", `CPU at or above ${limits.cpu}% for 30 seconds${topApp("cpu")}`);
  }
  if (full && recent.every((r) => r.memory.percent >= limits.memory)) {
    fire("memory", `Memory at or above ${limits.memory}% for 30 seconds${topApp("memory")}`);
  }
}

// Settings panel
for (const name of Object.keys(ALERT_DEFAULTS)) {
  const input = byId(`limit-${name}`);
  input.value = limits[name];
  input.addEventListener("change", () => {
    const value = Number(input.value);
    if (value >= 1 && value <= 100) {
      limits[name] = value;
      delete lastFired[name];
      localStorage.setItem("pulsedeckLimits", JSON.stringify(limits));
    } else {
      input.value = limits[name];
    }
  });
}

byId("test-alert").addEventListener("click", () =>
  showAlert(`Test alert${topApp("cpu")}`)
);