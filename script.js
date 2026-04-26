const SERVER_IP = "YOUR_SERVER_IP_HERE";
const BASE_URL = `http://${SERVER_IP}:8000`;

const video = document.getElementById("video");
const captureBtn = document.getElementById("captureBtn");
const startBtn = document.getElementById("startBtn");
const photoCounter = document.getElementById("photoCounter");
const spinner = document.getElementById("spinner");
const statusText = document.getElementById("statusText");

const capturedPhotos = [];
const canvas = document.createElement("canvas");
let pollingHandle = null;

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle("error", isError);
}

function setLoading(isLoading) {
  spinner.classList.toggle("show", isLoading);
  captureBtn.disabled = isLoading;
  startBtn.disabled = isLoading;
}

async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
      },
      audio: false,
    });
    video.srcObject = stream;
    setStatus("Camera ready. Capture multiple angles.");
  } catch (error) {
    console.error(error);
    setStatus(
      "Camera Not Found or permission denied. Please allow camera access.",
      true
    );
    captureBtn.disabled = true;
    startBtn.disabled = true;
  }
}

function captureFrame() {
  if (!video.videoWidth || !video.videoHeight) {
    setStatus("Camera stream not ready yet.", true);
    return;
  }

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  canvas.toBlob(
    (blob) => {
      if (!blob) {
        setStatus("Failed to capture image.", true);
        return;
      }
      capturedPhotos.push(blob);
      photoCounter.textContent = `Photos captured: ${capturedPhotos.length}`;
      setStatus(`Captured photo ${capturedPhotos.length}.`);
    },
    "image/jpeg",
    0.95
  );
}

async function uploadAndProcess() {
  if (!capturedPhotos.length) {
    setStatus("Capture at least one photo before starting.", true);
    return;
  }

  const formData = new FormData();
  capturedPhotos.forEach((blob, index) => {
    formData.append("images", blob, `capture_${index}.jpg`);
  });

  setLoading(true);
  setStatus("Uploading photos to server...");

  try {
    const uploadResponse = await fetch(`${BASE_URL}/upload-scan`, {
      method: "POST",
      body: formData,
    });

    if (!uploadResponse.ok) {
      throw new Error(`Upload failed (${uploadResponse.status})`);
    }

    const uploadData = await uploadResponse.json();
    const sessionId = uploadData.session_id;
    setStatus("Upload complete. Processing 3D model...");
    startPolling(sessionId);
  } catch (error) {
    console.error(error);
    setLoading(false);
    setStatus(
      "Server Unreachable or upload failed. Check laptop/pc backend and Wi-Fi.",
      true
    );
  }
}

async function checkStatus(sessionId) {
  try {
    const res = await fetch(`${BASE_URL}/status/${sessionId}`);
    if (!res.ok) {
      throw new Error(`Status request failed (${res.status})`);
    }

    const data = await res.json();
    if (data.ready) {
      clearInterval(pollingHandle);
      pollingHandle = null;
      setLoading(false);
      setStatus("3D model ready. Download started.");
      window.location.href = `${BASE_URL}/download/${sessionId}`;
      return;
    }

    setStatus("Processing... this can take several minutes.");
  } catch (error) {
    console.error(error);
    if (pollingHandle) {
      clearInterval(pollingHandle);
      pollingHandle = null;
    }
    setLoading(false);
    setStatus("Server Unreachable while polling status.", true);
  }
}

function startPolling(sessionId) {
  if (pollingHandle) {
    clearInterval(pollingHandle);
  }
  checkStatus(sessionId);
  pollingHandle = setInterval(() => {
    checkStatus(sessionId);
  }, 5000);
}

captureBtn.addEventListener("click", captureFrame);
startBtn.addEventListener("click", uploadAndProcess);

startCamera();
