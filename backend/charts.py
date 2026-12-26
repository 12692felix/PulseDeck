import time
from contextlib import closing

from backend.history import connect

# period: (seconds per point, number of points)
PERIODS = {
    "hour": (60, 60),
    "day": (600, 144),
    "week": (3600, 168),
}


def get_points(period):
    bucket, count = PERIODS[period]
    end = (int(time.time()) // bucket + 1) * bucket
    start = end - count * bucket

    with closing(connect()) as db:
        rows = db.execute(
            """
            SELECT (minute - ?) / ? AS slot, AVG(cpu), AVG(memory),
                   AVG(battery), AVG(read_mbps), AVG(write_mbps)
            FROM readings WHERE minute >= ? GROUP BY slot
            """,
            (start, bucket, start),
        ).fetchall()

    found = {row[0]: row[1:] for row in rows}
    names = ("cpu", "memory", "battery", "read", "write")
    points = []
    for slot in range(count):
        values = found.get(slot, (None,) * len(names))  # None = laptop was off
        point = {"time": start + slot * bucket}
        for name, value in zip(names, values):
            point[name] = None if value is None else round(value, 2)
        points.append(point)
    return points