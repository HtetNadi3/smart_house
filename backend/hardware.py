"""In-memory access-status adapter used by the CV demonstration.

The public Socket.IO API in ``main.py`` still expects this small interface. It
intentionally has no network, microcontroller, or physical-device dependency.
"""
from __future__ import annotations

from typing import Any


class HardwareController:
    def __init__(self) -> None:
        self.access_granted = False

    def toggle_fence_door(self) -> dict[str, Any]:
        self.access_granted = not self.access_granted
        return self.status()

    def toggle_outside_led(self) -> dict[str, Any]:
        return self.status()

    def refresh_demo_sensors(self) -> dict[str, Any]:
        return self.status()

    def status(self) -> dict[str, Any]:
        return {
            "access": "Recognized" if self.access_granted else "Waiting for scan",
            "connected": True,
            "ok": True,
            "error": None,
        }
