"""HTTP adapter for the ESP-01 fence-lock and outside-light controller."""
from __future__ import annotations

import json
import os
from typing import Any
from urllib.error import URLError
from urllib.request import urlopen


class HardwareController:
    def __init__(self, esp_ip: str | None = None) -> None:
        configured_ip = esp_ip or os.getenv("ESP01_IP") or os.getenv("ESP8266_IP", "")
        self.esp_ip = configured_ip.strip().rstrip("/")
        if self.esp_ip and not self.esp_ip.startswith(("http://", "https://")):
            self.esp_ip = f"http://{self.esp_ip}"
        self.fence_locked = True
        self.outside_led_on = False
        self.night_mode = False
        self.motion_detected = False
        self.esp_connected = False
        self.last_error: str | None = None

    def _request(self, route: str) -> dict[str, Any] | None:
        if not self.esp_ip:
            self.esp_connected = False
            self.last_error = "ESP01_IP is not configured."
            return None
        try:
            with urlopen(f"{self.esp_ip}/{route.lstrip('/')}", timeout=2) as response:
                if not 200 <= response.status < 300:
                    raise OSError(f"ESP-01 returned HTTP {response.status}")
                payload = json.loads(response.read().decode("utf-8"))
                if not isinstance(payload, dict):
                    raise ValueError("ESP-01 returned an invalid JSON response")
        except (URLError, OSError, ValueError, json.JSONDecodeError) as exc:
            self.esp_connected = False
            self.last_error = f"ESP-01 unavailable: {exc}"
            return None
        self.esp_connected = True
        self.last_error = None
        if isinstance(payload.get("fence_locked"), bool):
            self.fence_locked = payload["fence_locked"]
        if isinstance(payload.get("led_on"), bool):
            self.outside_led_on = payload["led_on"]
        return payload

    def toggle_fence_door(self) -> dict[str, Any]:
        self._request("fence")
        return self.status()

    def toggle_outside_led(self) -> dict[str, Any]:
        self._request("led")
        return self.status()

    def refresh_demo_sensors(self) -> dict[str, Any]:
        return self.status()

    def status(self) -> dict[str, Any]:
        return {"fence_door": "Locked" if self.fence_locked else "Unlocked", "outside_led": "ON" if self.outside_led_on else "OFF", "mode": "Night" if self.night_mode else "Day", "motion": "Detected" if self.motion_detected else "Clear", "connected": self.esp_connected, "esp_configured": bool(self.esp_ip), "ok": self.last_error is None, "error": self.last_error}
