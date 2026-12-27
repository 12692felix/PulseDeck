import threading

import psutil

INTERVAL = 5  # seconds, slower than the charts to stay light
TOP = 5
MB = 1024 ** 2


class ProcessSampler:
    def __init__(self):
        self._data = {"cpu": [], "memory": []}
        self._stop = threading.Event()
        self._thread = None
        self._cores = psutil.cpu_count() or 1

    def start(self):
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=INTERVAL)

    def latest(self):
        return self._data

    def _run(self):
        self._sample()  # first pass only sets the CPU baseline
        wait = 1
        while not self._stop.wait(wait):
            try:
                self._data = self._sample()
            except Exception as error:
                print(f"Process error: {error}")
            wait = INTERVAL

    def _sample(self):
        apps = {}
        for process in psutil.process_iter(["name", "memory_info"]):
            if process.pid == 0:  # System Idle Process
                continue
            try:
                cpu = process.cpu_percent() / self._cores
            except psutil.Error:
                continue
            name = process.info["name"] or "Unknown"
            memory = process.info["memory_info"]
            # Combine processes with the same name (Chrome has many)
            app = apps.setdefault(name, {"name": name, "cpu": 0.0, "memory_mb": 0.0})
            app["cpu"] += cpu
            app["memory_mb"] += memory.rss / MB if memory else 0

        for app in apps.values():
            app["cpu"] = round(min(app["cpu"], 100), 1)
            app["memory_mb"] = round(app["memory_mb"])

        def top(key):
            return sorted(apps.values(), key=lambda a: a[key], reverse=True)[:TOP]

        return {"cpu": top("cpu"), "memory": top("memory_mb")}