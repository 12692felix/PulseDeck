
import sqlite3
import time
from contextlib import closing
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "history.db"
KEEP_SECONDS = 7 * 24 * 60 * 60  # 7 days


def connect():
    db = sqlite3.connect(DB_PATH)
    db.execute("""
        CREATE TABLE IF NOT EXISTS readings (
            minute INTEGER PRIMARY KEY,
            cpu REAL, memory REAL, disk REAL,
            read_mbps REAL, write_mbps REAL,
            battery REAL, plugged INTEGER
        )
    """)
    return db


def average(values):
    return round(sum(values) / len(values), 2) if values else None


class MinuteRecorder:
    """Collects the 2-second readings and saves one average per minute."""

    def __init__(self):
        self._minute = None
        self._readings = []

    def add(self, reading):
        minute = int(reading["time"] // 60) * 60
        if self._minute is not None and minute != self._minute:
            self.flush()
        self._minute = minute
        self._readings.append(reading)

    def flush(self):
        if not self._readings:
            return
        rows, self._readings = self._readings, []
        batteries = [r["battery"] for r in rows if r["battery"]]
        record = (
            self._minute,
            average([r["cpu"] for r in rows]),
            average([r["memory"]["percent"] for r in rows]),
            average([r["disk"]["percent"] for r in rows]),
            average([r["disk"]["read_mbps"] for r in rows]),
            average([r["disk"]["write_mbps"] for r in rows]),
            average([b["percent"] for b in batteries]),
            int(batteries[-1]["plugged"]) if batteries else None,
        )
        with closing(connect()) as db, db:
            db.execute(
                "INSERT OR REPLACE INTO readings VALUES (?,?,?,?,?,?,?,?)", record
            )
            db.execute(
                "DELETE FROM readings WHERE minute < ?", (time.time() - KEEP_SECONDS,)
            )


if __name__ == "__main__":
    with closing(connect()) as db:
        count = db.execute("SELECT COUNT(*) FROM readings").fetchone()[0]
        latest = db.execute(
            "SELECT minute, cpu, memory, battery FROM readings "
            "ORDER BY minute DESC LIMIT 5"
        ).fetchall()

    print(f"{count} minutes saved. Latest:")
    for minute, cpu, memory, battery in latest:
        stamp = datetime.fromtimestamp(minute).strftime("%d %b %H:%M")
        print(f"  {stamp}  CPU {cpu}%  Memory {memory}%  Battery {battery}%")