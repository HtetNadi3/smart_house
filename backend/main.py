"""FastAPI REST API plus Socket.IO WebSocket gateway for Smart Door."""

from __future__ import annotations
import asyncio, base64, binascii, logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path
import httpx
import cv2, numpy as np, socketio
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from face_engine import FaceEngine
from hardware import HardwareController

ROOT = Path(__file__).resolve().parent
logger = logging.getLogger(__name__)
face_engine, hardware = FaceEngine(ROOT / "known_faces"), HardwareController()
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")


class OwnerEnrollment(BaseModel):
    name: str
    image: str


async def sensor_broadcast_loop():
    while True:
        await sio.emit("hardware_status", hardware.refresh_demo_sensors())
        await asyncio.sleep(3)


async def toggle_and_broadcast(toggle):
    state = await asyncio.to_thread(toggle)
    await sio.emit("hardware_status", state)
    return state


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(sensor_broadcast_loop())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(title="Smart Door API", lifespan=lifespan)
# The browser UI is served separately on port 8080.  Use explicit origins so
# credentialed browser requests are valid too ("*" cannot be paired with
# allow_credentials=True), and ensure handled errors are sent through CORS.
import env

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_api_error(_: Request, exc: Exception) -> JSONResponse:
    """Return JSON for unexpected errors so the browser can report them."""
    logger.exception("Unhandled API error", exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Enrollment failed on the server. Check the API terminal for details."
        },
    )


@app.get("/api/health")
async def health():
    return {"ok": True, "owners": face_engine.owners(), "hardware": hardware.status()}


@app.post("/api/toggle_fence")
async def toggle_fence_api():
    return await toggle_and_broadcast(hardware.toggle_fence_door)


@app.post("/api/toggle_led")
async def toggle_led_api():
    return await toggle_and_broadcast(hardware.toggle_outside_led)


@app.get("/api/owners/list")
@app.get("/api/owners")
async def list_owners():
    return {"owners": face_engine.owners()}


@app.post("/api/owners/add")
async def add_owner(payload: OwnerEnrollment):
    try:
        owner = face_engine.add_owner(
            payload.name,
            base64.b64decode(payload.image.split(",", 1)[-1], validate=True),
        )
        await sio.emit("owners", {"owners": face_engine.owners()})
        return {"ok": True, "owner": owner, "owners": face_engine.owners()}
    except (ValueError, TypeError, binascii.Error) as exc:
        raise HTTPException(400, str(exc)) from exc


@app.delete("/api/owners/delete")
async def delete_owner(name: str):
    if not face_engine.delete_owner(name):
        raise HTTPException(404, "Owner not found.")
    await sio.emit("owners", {"owners": face_engine.owners()})
    return {"ok": True, "owners": face_engine.owners()}


@sio.event
async def connect(sid, environ, auth):
    await sio.emit("hardware_status", hardware.status(), to=sid)
    await sio.emit("owners", {"owners": face_engine.owners()}, to=sid)


@sio.on("scan_frame")
async def scan_frame(sid, payload):
    try:
        frame = cv2.imdecode(
            np.frombuffer(
                base64.b64decode(
                    payload.get("image", "").split(",", 1)[-1], validate=True
                ),
                np.uint8,
            ),
            cv2.IMREAD_COLOR,
        )
        result = face_engine.recognize_bgr_frame(frame)
        if result["authorized"]:
            state = await toggle_and_broadcast(hardware.toggle_fence_door)
            result["message"] += (
                " — fence unlocked" if state["ok"] else " — fence command failed"
            )
        else:
            ok, buf = cv2.imencode(".jpg", frame)
            if ok:
                result["snapshot"] = "data:image/jpeg;base64," + base64.b64encode(buf).decode()
        await sio.emit("recognition_result", result, to=sid)
    except (ValueError, TypeError, binascii.Error):
        await sio.emit(
            "recognition_result",
            {"authorized": False, "message": "Invalid camera frame."},
            to=sid,
        )


@sio.on("toggle_fence")
async def toggle_fence(_):
    return await toggle_and_broadcast(hardware.toggle_fence_door)


@sio.on("toggle_led")
async def toggle_led(_):
    return await toggle_and_broadcast(hardware.toggle_outside_led)


import control_center


@app.get("/test/turnOn")
async def turn_on():
    return await control_center.turn_on()


@app.get("/test/turnOff")
async def turn_off():
    return await control_center.turn_off()


@app.get("/test/fence/on")
async def open_fence():
    return await control_center.open_fence()


@app.get("/test/fence/off")
async def close_fence():
    return await control_center.close_fence()


@app.get("/test/door/on")
async def open_door():
    return await control_center.open_door()


@app.get("/test/door/off")
async def close_door():
    return await control_center.close_door()


@app.get("/test/reset")
async def reset():
    return await control_center.reset()


@app.exception_handler(httpx.ReadTimeout)
async def handle_read_timeout(request, exc):
    return JSONResponse(status_code=408, content={"detail": "Request timeout"})


socket_app = socketio.ASGIApp(sio, other_asgi_app=app)
