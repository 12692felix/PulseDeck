import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.staticfiles import StaticFiles

from backend.charts import get_points
from backend.collector import INTERVAL, Collector
from backend.network import NetworkSampler, get_network_points
from backend.processes import ProcessSampler

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
KEY_FILE = ROOT / "access_key.txt"
Period = Literal["hour", "day", "week"]


def load_key():
    if KEY_FILE.exists():
        key = KEY_FILE.read_text().strip()
        if key:
            return key
    key = secrets.token_hex(5)
    KEY_FILE.write_text(key)
    return key


ACCESS_KEY = load_key()
collector = Collector()
processes_sampler = ProcessSampler()
network_sampler = NetworkSampler()


def require_key(response: Response, x_access_key: str = Header(default="")):
    if not secrets.compare_digest(x_access_key.encode(), ACCESS_KEY.encode()):
        raise HTTPException(status_code=401, detail="Wrong access key")
    response.headers["Cache-Control"] = "no-store"


protected = [Depends(require_key)]


@asynccontextmanager
async def lifespan(app: FastAPI):
    services = (collector, processes_sampler, network_sampler)
    for service in services:
        service.start()
    print(f"\nPulseDeck access key: {ACCESS_KEY}\n")
    yield
    for service in services:
        service.stop()


app = FastAPI(
    title="PulseDeck",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/stats", dependencies=protected)
def stats():
    return {"interval": INTERVAL, "history": collector.history()}


@app.get("/api/processes", dependencies=protected)
def processes():
    return processes_sampler.latest()


@app.get("/api/network", dependencies=protected)
def network():
    return {"history": network_sampler.latest()}


@app.get("/api/history", dependencies=protected)
def history(period: Period = "hour"):
    return {"points": get_points(period)}


@app.get("/api/network/history", dependencies=protected)
def network_history(period: Period = "hour"):
    return {"points": get_network_points(period)}


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")