import shutil
import subprocess
import uuid
from pathlib import Path

import uvicorn
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

MESHROOM_PATH = r"C:\Path\To\Meshroom\meshroom_batch.exe"
WORKDIR = Path("./workdir")

app = FastAPI(title="Blender Scan Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def ensure_base_dirs() -> None:
    WORKDIR.mkdir(parents=True, exist_ok=True)


def find_textured_obj(output_dir: Path) -> Path | None:
    if not output_dir.exists():
        return None

    direct_match = output_dir / "texturedMesh.obj"
    if direct_match.exists():
        return direct_match

    matches = list(output_dir.rglob("texturedMesh.obj"))
    return matches[0] if matches else None


def run_meshroom(session_id: str) -> None:
    session_dir = WORKDIR / session_id
    input_dir = session_dir / "input"
    output_dir = session_dir / "output"
    output_dir.mkdir(parents=True, exist_ok=True)

    cmd = [
        MESHROOM_PATH,
        "--input",
        str(input_dir),
        "--output",
        str(output_dir),
    ]

    log_file = session_dir / "meshroom.log"
    with log_file.open("w", encoding="utf-8") as log:
        try:
            subprocess.run(cmd, check=True, stdout=log, stderr=log)
        except Exception as exc:
            log.write(f"\nMeshroom process failed: {exc}\n")


@app.on_event("startup")
def on_startup() -> None:
    ensure_base_dirs()


@app.post("/upload-scan")
async def upload_scan(
    background_tasks: BackgroundTasks, images: list[UploadFile] = File(...)
) -> dict[str, str]:
    if not images:
        raise HTTPException(status_code=400, detail="No images uploaded.")

    session_id = str(uuid.uuid4())
    input_dir = WORKDIR / session_id / "input"
    output_dir = WORKDIR / session_id / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)

    for index, image in enumerate(images):
        ext = Path(image.filename or "").suffix.lower() or ".jpg"
        target = input_dir / f"image_{index:04d}{ext}"
        with target.open("wb") as buffer:
            shutil.copyfileobj(image.file, buffer)

    background_tasks.add_task(run_meshroom, session_id)
    return {"session_id": session_id}


@app.get("/status/{session_id}")
def status(session_id: str) -> dict[str, str | bool]:
    output_dir = WORKDIR / session_id / "output"
    obj_path = find_textured_obj(output_dir)
    ready = obj_path is not None
    return {
        "ready": ready,
        "status": "completed" if ready else "processing",
    }


@app.get("/download/{session_id}")
def download(session_id: str) -> FileResponse:
    output_dir = WORKDIR / session_id / "output"
    obj_path = find_textured_obj(output_dir)
    if obj_path is None:
        raise HTTPException(status_code=404, detail="Model is not ready yet.")

    return FileResponse(
        path=obj_path,
        filename="texturedMesh.obj",
        media_type="model/obj",
    )


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
