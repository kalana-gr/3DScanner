# 3D Scan (Phone +  Server 3D Scanning)

This project lets you use your **phone as the camera** and your **laptop/PC as the processing engine** for photogrammetry. PC/Laptop must download meshroom 
(https://alicevision.org/#meshroom) download here and extract

- Phone opens a web page, captures photos, and uploads them.
- Laptop/PC runs a FastAPI backend and calls Meshroom CLI to generate a 3D model.

## Project Structure

- `main.py` - FastAPI backend (upload, processing trigger, status, download)
- `index.html` - Mobile-friendly capture UI
- `script.js` - Camera capture, upload, polling, and download logic
- `requirements.txt` - Python dependencies
- `workdir/` - Auto-created runtime folder for scan sessions

## How It Works

1. User opens `index.html` on phone browser.
2. Browser uses back camera (`facingMode: "environment"`) for live preview.
3. User taps **Capture** multiple times to collect images in memory.
4. User taps **Start 3D Process**:
   - Frontend uploads all photos to `POST /upload-scan`.
   - Backend creates a unique `session_id`.
   - Photos are saved in `./workdir/{session_id}/input/`.
   - Backend starts Meshroom in a background task:
     - `meshroom_batch.exe --input .../input --output .../output`
5. Frontend polls `GET /status/{session_id}` every 5 seconds.
6. When backend detects `texturedMesh.obj`, frontend triggers `GET /download/{session_id}`.

## Backend Endpoints

- `POST /upload-scan`
  - Form field: `images` (multiple image files)
  - Returns: `{ "session_id": "..." }`

- `GET /status/{session_id}`
  - Returns whether OBJ is ready
  - Example: `{ "ready": true, "status": "completed" }`

- `GET /download/{session_id}`
  - Downloads generated `texturedMesh.obj`

## Setup

## 1) Install Python packages

```bash
python -m pip install -r requirements.txt
```

## 2) Configure Meshroom path

Open `main.py` and update:

```python
MESHROOM_PATH = r"C:\Path\To\Meshroom\meshroom_batch.exe"
```

Use your actual `meshroom_batch.exe` path.

## 3) Set Pc/laptop IP in frontend

Open `script.js` and update:

```js
const SERVER_IP = "YOUR_SERVER_IP_HERE";
```
SERVER = PC/LAPTOP (GPU required )
Example: `192.168.1.10`

## 4) Start backend on laptop/pc

```bash
python main.py
```

Server runs on:

- `http://0.0.0.0:8000` (all interfaces)

## 5) Open frontend on phone

Open `index.html` in your phone browser (same Wi-Fi network as laptop/pc).

If opening from local file causes browser restrictions, serve it with a simple static server on laptop and open by URL.

## Runtime Folders

Each scan creates a unique session:

- Input photos: `workdir/{session_id}/input/`
- Output files: `workdir/{session_id}/output/`
- Meshroom log: `workdir/{session_id}/meshroom.log`

## Error Handling Included

- **Camera Not Found** / permission denied
- **Server Unreachable** during upload or status polling
- Empty upload validation on backend
- Missing OBJ returns 404 on download endpoint

## Notes

- Keep phone and pc/laptop on the same local network.
- Meshroom processing can take several minutes depending on photo count and hardware.
- For better 3D reconstruction:
  - capture many overlapping photos
  - maintain consistent lighting
  - avoid motion blur
