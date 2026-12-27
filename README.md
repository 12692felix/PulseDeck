# 💓 PulseDeck

Your laptop's vital signs on your phone. PulseDeck is a lightweight system monitor for Windows that serves a live dashboard over your home Wi-Fi.

![PulseDeck dashboard](docs/screenshot.png)
![Uploading image.png…]()


## Features

- **Live charts** for CPU, memory, disk and battery, updated every 2 seconds
- **Alerts** for low battery and sustained high CPU or memory, with adjustable limits
- **History** for the last hour, day or week, kept for 7 days
- **Battery saver** indicator
- **Access key** protection
- **One-click start** with `start.bat`

## Built with

Python, FastAPI, psutil, SQLite, plain HTML/CSS/JavaScript and Chart.js

## Requirements

- Windows
- Python 3.10 or newer
- A phone on the same Wi-Fi as the laptop
- Internet access, to load Chart.js

## Getting started

1. Clone the repository:

   ```powershell
   git clone https://github.com/12692felix/PulseDeck.git
   cd PulseDeck
   ```

2. Double-click `start.bat`. The first run installs everything, then opens the dashboard.

3. Enter the access key shown in the terminal.

## Connect your phone

1. Set your home Wi-Fi to **Private** in Windows.
2. Run this once in PowerShell as Administrator:

   ```powershell
   New-NetFirewallRule -DisplayName "PulseDeck" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private
   ```

3. On your phone, open `http://<laptop-ip>:8000` and enter the access key.

## Project structure

```
backend/
  server.py       API and static files
  collector.py    Reads system stats
  history.py      Saves one-minute averages
  charts.py       Prepares history data
frontend/
  index.html      Live dashboard
  app.js          Live charts
  alerts.js       Alert rules and settings
  history.html    History page
  history.js      History charts
  style.css       Styling
start.bat         One-click launcher
make_icon.py      Generates the app icons
```

## Security

PulseDeck only reads system stats and cannot control your laptop. The local connection is plain HTTP, so use it on a trusted home network only. Never share or commit `access_key.txt`.

## Roadmap

- Top processes
- Network speed
- Monitoring several devices
