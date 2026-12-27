import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.staticfiles import StaticFiles

from backend.charts import get_points
from backend.collector import INTERVAL, Collector
from backend.processes import ProcessSampler

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
KEY_FILE = ROOT / "access_key.txt"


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
sampler = ProcessSampler()


def check_key(key):
    if not secrets.compare_digest(key.encode(), ACCESS_KEY.encode()):
        raise HTTPException(status_code=401, detail="Wrong access key")


@asynccontextmanager
async def lifespan(app: FastAPI):
    collector.start()
    sampler.start()
    print(f"\nPulseDeck access key: {ACCESS_KEY}\n")
    yield
    sampler.stop()
    collector.stop()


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


@app.get("/api/stats")
def stats(response: Response, x_access_key: str = Header(default="")):
    check_key(x_access_key)
    response.headers["Cache-Control"] = "no-store"
    return {"interval": INTERVAL, "history": collector.history()}


@app.get("/api/processes")
def processes(response: Response, x_access_key: str = Header(default="")):
    check_key(x_access_key)
    response.headers["Cache-Control"] = "no-store"
    return sampler.latest()


@app.get("/api/history")
def history(
    response: Response,
    period: Literal["hour", "day", "week"] = "hour",
    x_access_key: str = Header(default=""),
):
    check_key(x_access_key)
    response.headers["Cache-Control"] = "no-store"
    return {"points": get_points(period)}


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")