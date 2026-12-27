let sortBy = "cpu";
let processData = null;
const sortButtons = document.querySelectorAll("[data-sort]");

function drawProcesses() {
  sortButtons.forEach((b) => b.classList.toggle("active", b.dataset.sort === sortBy));
  if (!processData) return;

  const apps = processData[sortBy];
  const key = sortBy === "cpu" ? "cpu" : "memory_mb";
  const max = Math.max(...apps.map((a) => a[key]), 1);

  const rows = apps.map((app) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const value = document.createElement("span");
    name.textContent = app.name;
    value.textContent = sortBy === "cpu" ? `${app.cpu}%` : `${app.memory_mb} MB`;
    row.style.setProperty("--share", `${(app[key] / max) * 100}%`);
    row.append(name, value);
    return row;
  });
  document.getElementById("process-list").replaceChildren(...rows);
}

async function loadProcesses() {
  const key = localStorage.getItem("pulsedeckKey");
  if (key && !document.hidden) {
    try {
      const response = await fetch("/api/processes", {
        headers: { "X-Access-Key": encodeURIComponent(key) },
      });
      if (response.ok) {
        processData = await response.json();
        drawProcesses();
      }
    } catch (error) {
      console.error(error);  // the live page already shows "Offline"
    }
  }
  setTimeout(loadProcesses, 5000);
}

sortButtons.forEach((button) =>
  button.addEventListener("click", () => {
    sortBy = button.dataset.sort;
    drawProcesses();
  })
);

loadProcesses();