# Smart Door: Kiosk & Admin Dashboard

A local FastAPI + Socket.IO face-recognition server with two intentionally separate browser pages:

- `kiosk.html` is the public front-door display. It only shows the camera, scan button, and access status.
- `admin.html` is the private owner dashboard for hardware controls, sensor readings, and owner enrollment/deletion.

Owner images and their 128-dimensional face encodings are stored under `backend/known_faces/`. The encoding index is `encodings.json`. Set `ESP8266_IP` to use a real controller; without it, hardware state is safely simulated.

## Start

1. Install Python 3.10+ and (on Windows) the [C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) if `face-recognition`/`dlib` does not provide a wheel for your Python version.
2. In PowerShell, create and activate an environment:

   ```powershell
   cd D:\SmartHouseFaceDetectSystem
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r .\backend\requirements.txt
   ```

   If the environment was created before this update, run the same install
   command again to replace NumPy 2.x with the compatible NumPy 1.26 release.

3. Run the API from the backend directory:

   ```powershell
   cd .\backend
   uvicorn main:socket_app --host 0.0.0.0 --port 8000 --reload
   ```

4. Serve the frontend in a second terminal (camera access works on `localhost`):

   ```powershell
   cd D:\SmartHouseFaceDetectSystem\frontend
   py -m http.server 8080
   ```

5. Open one of the following pages and allow camera access:

   - [Front Door Kiosk](http://localhost:8080/kiosk.html)
   - [Private Admin Dashboard](http://localhost:8080/admin.html)

   Enroll an owner from the admin page using a clear image containing exactly one face. Enrollment sends the name and Base64 camera image to `POST /api/owners/add`.

## ESP8266 wiring

Set an optional controller base address before launching the backend:

```powershell
$env:ESP8266_IP = "192.168.1.77"
uvicorn main:socket_app --host 0.0.0.0 --port 8000
```

The controller calls `GET /open-fence`, `GET /close-fence`, and `GET /toggle-led`. Adapt these route names in `backend/hardware.py` to your firmware if needed.
