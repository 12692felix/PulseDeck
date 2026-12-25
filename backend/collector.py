import ctypes
import os
import sys
import threading
import time
from collections import deque

import psutil

from backend.history import MinuteRecorder

INTERVAL = 2         # seconds between readings
HISTORY_SIZE = 150   # 150 x 2 s = 5 minutes
SYSTEM_DRIVE = os.environ.get("SystemDrive", "C:") + "\\"
GB = 1024 ** 3
MB = 1024 ** 2


class PowerStatus(ctypes.Structure):
    _fields_ = [
        ("ac_line", ctypes.c_ubyte),
        ("battery_flag", ctypes.c_ubyte),
        ("life_percent", ctypes.c_ubyte),
        ("saver_flag", ctypes.c_ubyte),  # 1 = battery saver on
        ("life_time", ctypes.c_ulong),
        ("full_life_time", ctypes.c_ulong),
    ]


def battery_saver_on():
    if sys.platform != "win32":
        return False
    status = PowerStatus()
    if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(status)):
        return False
    return status.saver_flag == 1


class Collector:
    def __init__(self):
        self._history = deque(maxlen=HISTORY_SIZE)
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread = None
        self._last_io = None
        self._last_time = None
        self._recorder = MinuteRecorder()

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._last_io = psutil.disk_io_counters()
        self._last_time = time.monotonic()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=INTERVAL + 1)
        try:
            self._recorder.flush()  # save the unfinished minute
        except Exception as error:
            print(f"History error: {error}")

    def history(self):
        with self._lock:
            return list(self._history)

    def _run(self):
        psutil.cpu_percent()  # discard the first value, in this thread
        while not self._stop.wait(INTERVAL):
            try:
                reading = self._read()
            except Exception as error:
                print(f"Collector error: {error}")
                continue
            with self._lock:
                self._history.append(reading)
            try:
                self._recorder.add(reading)
            except Exception as error:
                print(f"History error: {error}")

    def _read(self):
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage(SYSTEM_DRIVE)
        read_speed, write_speed = self._disk_speed()

        return {
            "time": time.time(),
            "cpu": psutil.cpu_percent(),
            "memory": {
                "percent": memory.percent,
                "used_gb": round((memory.total - memory.available) / GB, 1),
                "total_gb": round(memory.total / GB, 1),
            },
            "disk": {
                "percent": disk.percent,
                "free_gb": round(disk.free / GB, 1),
                "read_mbps": read_speed,
                "write_mbps": write_speed,
            },
            "battery": self._battery(),
        }

    def _disk_speed(self):
        io = psutil.disk_io_counters()
        now = time.monotonic()
        elapsed = now - self._last_time
        read = write = 0.0
        if io and self._last_io and elapsed > 0:
            read = max(io.read_bytes - self._last_io.read_bytes, 0) / elapsed / MB
            write = max(io.write_bytes - self._last_io.write_bytes, 0) / elapsed / MB
        self._last_io = io
        self._last_time = now
        return round(read, 2), round(write, 2)

    def _battery(self):
        battery = psutil.sensors_battery()
        if battery is None:
            return None
        seconds = battery.secsleft
        if battery.power_plugged or seconds is None or seconds < 0:
            seconds = None  # charging or unknown
        return {
            "percent": round(battery.percent),
            "plugged": battery.power_plugged,
            "seconds_left": seconds,
            "saver": battery_saver_on(),
        }


if __name__ == "__main__":
    collector = Collector()
    collector.start()
    print("Collecting... press Ctrl+C to stop")
    try:
        while True:
            time.sleep(INTERVAL)
            readings = collector.history()
            if readings:
                print(readings[-1])
    except KeyboardInterrupt:
        collector.stop()