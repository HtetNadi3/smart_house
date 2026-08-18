"""Small ESP8266 HTTP actuator adapter with a demo-safe fallback."""
from __future__ import annotations

import os
import random
from urllib.error import URLError
from urllib.request import urlopen


class HardwareController:
    def __init__(self, esp_ip: str | None = None) -> None:
        self.esp_ip = (esp_ip or os.getenv("ESP8266_IP", "")).strip().rstrip("/")
        if self.esp_ip and not self.esp_ip.startswith("http"):
            self.esp_ip = f"http://{self.esp_ip}"
        self.fence_door_open = False
        self.outside_led_on = False
        self.night_mode = False
        self.motion_detected = False

    def _request(self, route: str) -> bool:
        if not self.esp_ip:
            return False
        try:
            with urlopen(f"{self.esp_ip}/{route.lstrip('/')}", timeout=2) as response:
                return 200 <= response.status < 300
        except (URLError, OSError):
            return False

    def toggle_fence_door(self) -> dict:
        self._request("open-fence" if not self.fence_door_open else "close-fence")
        self.fence_door_open = not self.fence_door_open
        return self.status()

    def toggle_outside_led(self) -> dict:
        self._request("toggle-led")
        self.outside_led_on = not self.outside_led_on
        return self.status()

    def refresh_demo_sensors(self) -> dict:
        # Replace these values with ESP sensor reads when endpoints are available.
        if not self.esp_ip:
            self.motion_detected = random.random() < 0.16
            self.night_mode = random.random() < 0.35
        return self.status()

    def status(self) -> dict:
        return {
            "fence_door": "Open" if self.fence_door_open else "Locked",
            "outside_led": "On" if self.outside_led_on else "Off",
            "mode": "Night" if self.night_mode else "Day",
            "motion": "Detected" if self.motion_detected else "Clear",
            "connected": bool(self.esp_ip),
        }
