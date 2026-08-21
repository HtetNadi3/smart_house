"""Face enrollment, persistent encoding storage, and frame identification."""

from __future__ import annotations

import json
import re
import threading
from pathlib import Path

import cv2
import face_recognition
import numpy as np


class FaceEngine:
    """Keeps registered faces in memory and mirrors them to encodings.json."""

    def __init__(self, known_faces_dir: str | Path, tolerance: float = 0.5) -> None:
        self.known_faces_dir = Path(known_faces_dir)
        self.known_faces_dir.mkdir(parents=True, exist_ok=True)
        self.encodings_path = self.known_faces_dir / "encodings.json"
        self.tolerance = tolerance
        self._encodings: list[np.ndarray] = []
        self._names: list[str] = []
        self._images: dict[str, str] = {}
        self._lock = threading.RLock()
        self.load_known_faces()

    @staticmethod
    def _safe_name(name: str) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", name.strip())
        return cleaned.strip("_")[:64]

    def _save(self) -> None:
        payload = {
            "owners": [
                {
                    "name": name,
                    "image": self._images.get(name, f"{name}.jpg"),
                    "encoding": vector.tolist(),
                }
                for name, vector in zip(self._names, self._encodings)
            ]
        }
        self.encodings_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def load_known_faces(self) -> None:
        encodings, names, images = [], [], {}
        if self.encodings_path.exists():
            try:
                records = json.loads(
                    self.encodings_path.read_text(encoding="utf-8")
                ).get("owners", [])
                for record in records:
                    name, vector = record["name"], np.asarray(
                        record["encoding"], dtype=np.float64
                    )
                    if vector.shape == (128,):
                        names.append(name)
                        encodings.append(vector)
                        images[name] = record.get("image", f"{name}.jpg")
            except (OSError, ValueError, KeyError, TypeError) as exc:
                print(f"Unable to load encodings.json: {exc}")
        else:
            for path in self.known_faces_dir.iterdir():
                if path.suffix.lower() in {".jpg", ".jpeg", ".png"}:
                    try:
                        vectors = face_recognition.face_encodings(
                            face_recognition.load_image_file(path)
                        )
                        if vectors:
                            names.append(path.stem)
                            encodings.append(vectors[0])
                            images[path.stem] = path.name
                    except Exception as exc:
                        print(f"Unable to import {path.name}: {exc}")
        with self._lock:
            self._encodings, self._names, self._images = encodings, names, images
            if not self.encodings_path.exists() and names:
                self._save()

    def owners(self) -> list[str]:
        with self._lock:
            return sorted(self._names, key=str.lower)

    def add_owner(self, name: str, image_bytes: bytes) -> str:
        safe_name = self._safe_name(name)
        if not safe_name:
            raise ValueError("A valid owner name is required.")
        bgr = cv2.imdecode(np.frombuffer(image_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
        if bgr is None:
            raise ValueError("The submitted image could not be decoded.")
        try:
            vectors = face_recognition.face_encodings(
                cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            )
        except (cv2.error, RuntimeError) as exc:
            raise ValueError(
                "The owner photo could not be processed. Try a clear, well-lit image containing one face."
            ) from exc
        if len(vectors) != 1:
            raise ValueError(
                "The owner photo must contain exactly one clearly visible face."
            )
        image_name = f"{safe_name}.jpg"
        try:
            saved = cv2.imwrite(str(self.known_faces_dir / image_name), bgr)
        except cv2.error as exc:
            raise RuntimeError("Unable to save owner photo.") from exc
        if not saved:
            raise RuntimeError("Unable to save owner photo.")
        with self._lock:
            if safe_name in self._names:
                self._encodings[self._names.index(safe_name)] = vectors[0]
            else:
                self._names.append(safe_name)
                self._encodings.append(vectors[0])
            self._images[safe_name] = image_name
            self._save()
        return safe_name

    def delete_owner(self, name: str) -> bool:
        safe_name = self._safe_name(name)
        with self._lock:
            if safe_name not in self._names:
                return False
            index = self._names.index(safe_name)
            image_path = self.known_faces_dir / self._images.pop(
                safe_name, f"{safe_name}.jpg"
            )
            self._names.pop(index)
            self._encodings.pop(index)
            if image_path.exists():
                image_path.unlink()
            self._save()
        return True

    def recognize_bgr_frame(self, frame: np.ndarray) -> dict:
        if frame is None or frame.size == 0:
            return {
                "authorized": False,
                "name": None,
                "message": "Invalid camera frame.",
            }
        small_rgb = cv2.resize(
            cv2.cvtColor(frame, cv2.COLOR_BGR2RGB), (0, 0), fx=0.25, fy=0.25
        )
        vectors = face_recognition.face_encodings(
            small_rgb, face_recognition.face_locations(small_rgb, model="hog")
        )
        if not vectors:
            return {
                "authorized": False,
                "name": None,
                "message": "Unknown / Access Denied",
                "faces": 0,
            }
        with self._lock:
            encodings, names = list(self._encodings), list(self._names)
        if not encodings:
            return {
                "authorized": False,
                "name": None,
                "message": "Unknown / Access Denied",
                "faces": len(vectors),
            }
        distances = face_recognition.face_distance(encodings, vectors[0])
        nearest = int(np.argmin(distances))
        distance = float(distances[nearest])
        if distance <= self.tolerance:
            return {
                "authorized": True,
                "name": names[nearest],
                "message": f"Authorized: {names[nearest]}",
                "distance": round(distance, 3),
            }
        return {
            "authorized": False,
            "name": None,
            "message": "Unknown / Access Denied",
            "distance": round(distance, 3),
        }
