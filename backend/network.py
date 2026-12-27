import threading
import time
from collections import deque
from contextlib import closing

import psutil

from backend.charts import PERIODS
from backend.history import KEEP_SECONDS, connect

INTERVAL = 2
MB = 1024 ** 2
IGNORED = ("loopback", "tailscale", "vethernet")


def open_db():
    db = connect()
    db.execute(
        "CREATE TABLE IF NOT EXISTS network "
        "(minute INTEGER PRIMARY KEY, down REAL, up REAL)"
    )
    return db


def counters():
    return {
        name: (io.bytes_recv, io.bytes_sent)
        for name, io in psutil.net_io_counters(pernic=True).items()
        if not any(word in name.lower() for word in IGNORED)
    }


class NetworkSampler:
    def __init__(self):
        self._history = deque(maxlen=150)
        self._minute = None
        self._pending = []
        self._stop = threading.Event()
        self._thread = None

    def start(self):
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=INTERVAL + 1)
        self._save()

    def latest(self):
        return list(self._history)

    def _run(self):
        last, last_time = counters(), time.monotonic()
        while not self._stop.wait(INTERVAL):
            try:
                current, now = counters(), time.monotonic()
                elapsed = now - last_time
                shared = current.keys() & last.keys()
                down = sum(max(current[n][0] - last[n][0], 0) for n in shared)
                up = sum(max(current[n][1] - last[n][1], 0) for n in shared)
                last, last_time = current, now
                self._add({
                    "time": time.time(),
                    "down": round(down / elapsed / MB, 3),
                    "up": round(up / elapsed / MB, 3),
                })
            except Exception as error:
                print(f"Network error: {error}")

    def _add(self, reading):
        minute = int(reading["time"] // 60) * 60
        if minute != self._minute:
            self._save()
            self._minute = minute
        self._history.append(reading)
        self._pending.append(reading)

    def _save(self):
        if not self._pending:
            return
        rows, self._pending = self._pending, []
        down = sum(r["down"] for r in rows) / len(rows)
        up = sum(r["up"] for r in rows) / len(rows)
        with closing(open_db()) as db, db:
            db.execute(
                "INSERT OR REPLACE INTO network VALUES (?,?,?)",
                (self._minute, down, up),
            )
            db.execute(
                "DELETE FROM network WHERE minute < ?", (time.time() - KEEP_SECONDS,)
            )


def get_network_points(period):
    bucket, count = PERIODS[period]
    end = (int(time.time()) // bucket + 1) * bucket
    start = end - count * bucket

    with closing(open_db()) as db:
        rows = db.execute(
            "SELECT (minute - ?) / ? AS slot, AVG(down), AVG(up) "
            "FROM network WHERE minute >= ? GROUP BY slot",
            (start, bucket, start),
        ).fetchall()

    found = {slot: (down, up) for slot, down, up in rows}
    return [
        {
            "time": start + slot * bucket,
            "down": found.get(slot, (None, None))[0],
            "up": found.get(slot, (None, None))[1],
        }
        for slot in range(count)
    ]