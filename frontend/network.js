(() => {
  const live = document.getElementById("network-value") !== null;
  let period = "hour";

  const chart = new Chart(document.getElementById("network-chart"), {
    type: "line",
    data: {
      labels: Array(150).fill(""),
      datasets: [["Download MB/s", "#3ddc97"], ["Upload MB/s", "#ff7ac8"]].map(
        ([label, color]) => ({
          label, data: [], borderColor: color,
          borderWidth: 2, pointRadius: live ? 0 : 1.5,
        })
      ),
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      scales: {
        x: { display: !live, ticks: { color: "#9aa4bd", maxTicksLimit: 5 } },
        y: { min: 0, ticks: { color: "#9aa4bd" }, grid: { color: "#2a3350" } },
      },
    },
  });

  const speed = (mb) =>
    mb >= 1 ? `${mb.toFixed(1)} MB/s` : `${Math.round(mb * 1024)} KB/s`;

  const label = (seconds) =>
    new Date(seconds * 1000).toLocaleString([], {
      hour: "2-digit",
      minute: "2-digit",
      ...(period === "week" && { weekday: "short" }),
    });

  async function load() {
    const key = localStorage.getItem("pulsedeckKey");
    if (!key || document.hidden) return;
    const url = live ? "/api/network" : `/api/network/history?period=${period}`;

    try {
      const response = await fetch(url, {
        headers: { "X-Access-Key": encodeURIComponent(key) },
      });
      if (!response.ok) return;
      const data = await response.json();
      const rows = live ? data.history : data.points;
      const padding = live ? Array(150 - rows.length).fill(null) : [];

      chart.data.labels = live ? Array(150).fill("") : rows.map((r) => label(r.time));
      chart.data.datasets[0].data = padding.concat(rows.map((r) => r.down));
      chart.data.datasets[1].data = padding.concat(rows.map((r) => r.up));
      chart.update();

      if (live && rows.length) {
        const latest = rows[rows.length - 1];
        document.getElementById("network-value").textContent = `↓ ${speed(latest.down)}`;
        document.getElementById("network-detail").textContent = `↑ ${speed(latest.up)}`;
      }
    } catch (error) {
      console.error(error);
    }
  }

  document.querySelectorAll("[data-period]").forEach((button) =>
    button.addEventListener("click", () => {
      period = button.dataset.period;
      load();
    })
  );

  load();
  setInterval(load, live ? 2000 : 60000);
})();