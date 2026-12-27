<div align="center">

# 💓 PulseDeck

**Your laptop's vital signs, live on your phone.**

![Platform](https://img.shields.io/badge/platform-Windows-0078D6)
![Python](https://img.shields.io/badge/python-3.10%2B-3776AB)
![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688)
![Chart.js](https://img.shields.io/badge/charts-Chart.js-FF6384)

<img src="docs/screenshot.png" alt="PulseDeck on a laptop" width="850">

</div>

## 📱 Screenshots

| Live on phone | History on phone |
|:---:|:---:|
| <img src="docs/phone-live.jpg" width="260" alt="Live view"> | <img src="docs/phone-history.jpg" width="260" alt="History view"> |

<img src="docs/history.png" alt="History and replay on a laptop" width="850">

## ✨ Features

| | |
|---|---|
| 📊 **Live monitoring** | CPU, memory, disk, battery and network speed |
| 🔍 **Top processes** | The five heaviest apps by CPU or memory |
| 🔋 **Living dashboard** | Animated charging, full, low and critical battery states |
| 🔔 **Smart alerts** | Adjustable limits, naming the top app |
| 🕒 **History** | Hour, day and week views with time replay |
| 🎛️ **Motion control** | Full, Calm or Off |
| 🔐 **Protected** | Access key required to see any stats |

## ⚙️ How it works

```mermaid
flowchart LR
    A[Windows laptop] -->|psutil| B[Python collectors]
    B --> C[(SQLite history)]
    B --> D[FastAPI]
    C --> D
    D -->|Wi-Fi or Tailscale| E[Phone browser]
```

## 🚀 Get PulseDeck on your computer

### 1. Install Python
Download Python 3.10 or newer from [python.org](https://www.python.org/downloads/). During setup, tick **Add python.exe to PATH**.

### 2. Download the project
With Git:

```powershell
git clone https://github.com/12692felix/PulseDeck.git
```

Without Git: click **Code → Download ZIP** at the top of this page, then extract it.

### 3. Start it
Open the folder and double-click **`start.bat`**. The first run needs internet to install the packages. Your browser then opens the dashboard.

Enter the **access key** shown in the terminal. It is also saved in `access_key.txt`.

## 📶 Connect your phone over Wi-Fi

1. Put the laptop and phone on the same home Wi-Fi.
2. Set that Wi-Fi to **Private** in Windows network settings.
3. Run once in PowerShell **as Administrator**:

   ```powershell
   New-NetFirewallRule -DisplayName "PulseDeck" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private
   ```

4. On your phone, open the address below, using the IPv4 address shown in the PulseDeck terminal:

   ```
   http://YOUR-LAPTOP-IP:8000
   ```

5. Optional: in Chrome, tap **⋮ → Add to Home screen**.

## 🌍 Remote access with Tailscale (optional)

[Tailscale](https://tailscale.com/download) creates a private, encrypted network between your devices.

1. Install Tailscale on the laptop and phone, and sign in to the **same account**.
2. With PulseDeck running, run on the laptop:

   ```powershell
   tailscale serve --bg 8000
   ```

3. The first time, open the link it prints to enable Serve, then run the command again.
4. On your phone, turn Tailscale on and open the `https://….ts.net` address shown.
5. To stop sharing:

   ```powershell
   tailscale serve reset
   ```

> [!IMPORTANT]
> Use `serve`, not `funnel`. Funnel makes the dashboard reachable from the public internet.

> [!NOTE]
> Some mobile networks may not work well with Tailscale. In testing, access over Wi-Fi worked but one mobile data connection did not.

## 🛠️ Troubleshooting

| Problem | Try this |
|---|---|
| Phone shows **Offline** or won't load | Check that `start.bat` is running, both devices share the Wi-Fi and the IP is current |
| Stuck on **Connecting…** | Press `Ctrl + F5`, then check the browser console (`F12`) |
| Terminal title says **Select** | Click the window and press `Esc` |
| Tailscale shows **502** | PulseDeck isn't running |
| Animations feel heavy | Set Motion to **Calm** or **Off** |

## 📁 Project structure

```
backend/     server, collectors, processes, network and history
frontend/    dashboard, history page, alerts and animations
docs/        screenshots
start.bat    one-click launcher
```

## 🔒 Privacy and security

- PulseDeck reads system stats only. It cannot control your computer.
- History stays on your laptop and is kept for 7 days.
- Wi-Fi access uses plain HTTP, so use trusted networks only.
- Never share or commit `access_key.txt`.

## 🗺️ Roadmap

- [x] Live dashboard and phone access
- [x] Alerts, history and replay
- [x] Processes, network speed and animations
- [ ] Monitoring multiple devices

## 👤 Author

Built by [Felix Ngui](https://github.com/12692felix).