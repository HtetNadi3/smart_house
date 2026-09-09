// const API_BASE = "http://192.168.43.46:8000",
// const API_BASE = "http://192.168.250.95:8000",
const API_BASE = "http://10.224.136.186:8000",
  // const API_BASE = "https://x55v9p8w-8000.inc1.devtunnels.ms",

  $ = (s) => document.querySelector(s),
  canvas = $("#captureCanvas"),
  statusBox = $("#status"),
  socket = io(API_BASE),
  isAdmin = Boolean($("#ownerList"));

const API_URL = API_BASE;

function openDoor() {
  fetch(`${API_URL}/test/door/on`)
    .then((response) => {
      console.log(response.json());
    })
    .catch((error) => {
      console.error("Error:", error);
    });
}
function closeDoor() {
  fetch(`${API_URL}/test/door/off`)
    .then((response) => {
      console.log(response.json());
    })
    .catch((error) => {
      console.error("Error:", error);
    });
}

/* ================= Theme ================= */
const THEME_KEY = "smartdoor_theme";
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = $("#themeToggle");
  if (btn) btn.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
}
(function initTheme() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
})();
$("#themeToggle")?.addEventListener("click", () => {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});

/* ================= Toasts ================= */
function showToast(text, kind = "neutral") {
  const container = $("#toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast ${kind}`;
  toast.textContent = text;
  container.append(toast);
  requestAnimationFrame(() => toast.classList.add("show"));
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

/* ================= Sound cues ================= */
let audioCtx = null;
function beep(freq = 440, duration = 150, type = "sine") {
  try {
    audioCtx =
      audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(),
      gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      audioCtx.currentTime + duration / 1000,
    );
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration / 1000);
  } catch {}
}
const sound = {
  click: () => beep(700, 90, "sine"),
  granted: () => {
    beep(660, 120);
    setTimeout(() => beep(880, 160), 130);
  },
  denied: () => beep(220, 220, "square"),
  success: () => {
    beep(520, 100);
    setTimeout(() => beep(780, 180), 110);
  },
};

/* ================= Voice (speech synthesis) ================= */
const VOICE_KEY = "smartdoor_voice";
let preferredVoice = null;
function pickFemaleVoice(voices) {
  const femaleHints = [
    "female",
    "zira",
    "samantha",
    "victoria",
    "susan",
    "karen",
    "moira",
    "tessa",
    "fiona",
    "aria",
    "jenny",
    "google us english",
  ];
  return (
    voices.find((v) =>
      femaleHints.some((h) => v.name.toLowerCase().includes(h)),
    ) ||
    voices.find((v) => v.lang.startsWith("en")) ||
    voices[0]
  );
}
function populateVoiceSelect() {
  const select = $("#voiceSelect");
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  const savedName = localStorage.getItem(VOICE_KEY);
  const savedVoice = voices.find((v) => v.name === savedName);
  preferredVoice = savedVoice || pickFemaleVoice(voices);
  if (select) {
    select.replaceChildren();
    voices.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v.name;
      opt.textContent = `${v.name} (${v.lang})`;
      select.append(opt);
    });
    select.value = preferredVoice?.name || "";
  }
}
if ("speechSynthesis" in window) {
  populateVoiceSelect();
  window.speechSynthesis.onvoiceschanged = populateVoiceSelect;
}
$("#voiceSelect")?.addEventListener("change", (e) => {
  const voices = window.speechSynthesis.getVoices();
  preferredVoice =
    voices.find((v) => v.name === e.target.value) || preferredVoice;
  localStorage.setItem(VOICE_KEY, preferredVoice?.name || "");
  speak("This is how I sound");
});
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1.1;
  if (preferredVoice) utterance.voice = preferredVoice;
  window.speechSynthesis.speak(utterance);
}

/* ================= Status / camera ================= */
function setStatus(text, kind = "neutral") {
  statusBox.textContent = text;
  statusBox.className = `status ${kind}`;
}
function frameDataUrl() {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.9);
}
async function startCamera() {
  const openCameraButton = $("#openCameraButton");
  if (openCameraButton) openCameraButton.disabled = true;
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    $("#cameraPlaceholder")?.classList.add("hidden");
    statusBox.classList.remove("hidden");
    setStatus(isAdmin ? "Camera ready for enrollment" : "Ready to scan");
    if (isAdmin) speak("Please look at the camera");
    const scanButton = $("#scanButton");
    if (scanButton && !isLocked()) scanButton.disabled = false;
  } catch (error) {
    statusBox.classList.remove("hidden");
    setStatus("Camera access is required", "denied");
    if (openCameraButton) openCameraButton.disabled = false;
    console.error(error);
  }
}
function stopCamera() {
  video.srcObject?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  statusBox.classList.add("hidden");
  $("#cameraPlaceholder")?.classList.remove("hidden");
  const openCameraButton = $("#openCameraButton");
  if (openCameraButton) openCameraButton.disabled = false;
  const scanButton = $("#scanButton");
  if (scanButton) scanButton.disabled = true;
}

/* ================= Countdown ("Hold still...") ================= */
function countdown(seconds, kind = "scanning") {
  return new Promise((resolve) => {
    let n = seconds;
    setStatus(`Hold still… ${n}`, kind);
    const timer = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(timer);
        resolve();
      } else {
        setStatus(`Hold still… ${n}`, kind);
        sound.click();
      }
    }, 1000);
  });
}

/* ================= Owner photo cache (local to this browser only) ================= */
const PHOTO_KEY = "smartdoor_owner_photos";
function getOwnerPhotos() {
  try {
    return JSON.parse(localStorage.getItem(PHOTO_KEY) || "{}");
  } catch {
    return {};
  }
}
function saveOwnerPhoto(name, dataUrl) {
  const photos = getOwnerPhotos();
  photos[name] = dataUrl;
  localStorage.setItem(PHOTO_KEY, JSON.stringify(photos));
}
function removeOwnerPhoto(name) {
  const photos = getOwnerPhotos();
  delete photos[name];
  localStorage.setItem(PHOTO_KEY, JSON.stringify(photos));
}

/* ================= Owner list ================= */
function renderOwners(owners) {
  if (!isAdmin) return;
  const list = $("#ownerList"),
    photos = getOwnerPhotos();
  list.replaceChildren();
  if (!owners.length) {
    list.textContent = "No owners registered yet.";
    return;
  }
  owners.forEach((name) => {
    const item = document.createElement("li"),
      identity = document.createElement("div"),
      label = document.createElement("span"),
      button = document.createElement("button");
    identity.className = "owner-identity";
    if (photos[name]) {
      const img = document.createElement("img");
      img.src = photos[name];
      img.alt = name;
      img.className = "owner-thumb";
      // img.style.cursor = "zoom-in";
      img.addEventListener("click", () => openImageModal(photos[name]));
      identity.append(img);
    } else {
      const avatar = document.createElement("span");
      avatar.className = "owner-thumb owner-thumb-fallback";
      avatar.textContent = name.charAt(0).toUpperCase();
      identity.append(avatar);
    }
    label.textContent = name;
    identity.append(label);
    button.textContent = "Delete";
    button.className = "delete-btn";
    button.dataset.owner = name;
    item.append(identity, button);
    list.append(item);
  });
}

/* ================= Activity log (local to this browser only) ================= */
let activeLogFilter = "all";
const LOG_KEY = "smartdoor_activity_log";

function getLog() {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
  } catch {
    return [];
  }
}
function pushLog(entry) {
  const log = [entry, ...getLog()].slice(0, 20);
  localStorage.setItem(LOG_KEY, JSON.stringify(log));
  renderLog();
}
function renderLog() {
  const list = $("#activityLog");
  if (!list) return;
  const log = getLog().filter((entry) => {
    if (activeLogFilter === "all") return true;
    if (activeLogFilter === "granted") return entry.authorized;
    if (activeLogFilter === "denied") return !entry.authorized;
    return true;
  });

  list.replaceChildren();
  if (!log.length) {
    list.textContent = "No activity yet.";
    return;
  }
  log.forEach((entry) => {
    const item = document.createElement("li"),
      identity = document.createElement("div"),
      nameSpan = document.createElement("span"),
      timeSpan = document.createElement("span");
    item.className = `log-item ${entry.authorized ? "granted" : "denied"}`;
    identity.className = "owner-identity";

    if (!entry.authorized && entry.snapshot) {
      const img = document.createElement("img");
      img.src = entry.snapshot;
      img.alt = "stranger";
      img.className = "log-thumb";
      // img.style.cursor = "zoom-in";
      img.addEventListener("click", () => openImageModal(entry.snapshot));
      identity.append(img);
    }

    nameSpan.textContent =
      entry.name || (entry.authorized ? "Unknown" : "Denied attempt");
    timeSpan.className = "log-time";
    timeSpan.textContent = new Date(entry.time).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    item.append(identity, nameSpan, timeSpan);
    list.append(item);
  });
}
renderLog();

$("#logFilters")?.addEventListener("click", (event) => {
  const btn = event.target.closest(".filter-btn");
  if (!btn) return;
  activeLogFilter = btn.dataset.filter;
  $("#logFilters")
    .querySelectorAll(".filter-btn")
    .forEach((b) => b.classList.toggle("active", b === btn));
  renderLog();
});

/* ================= Lockout after repeated failures ================= */
let failCount = 0,
  lockedUntil = 0;
function isLocked() {
  return Date.now() < lockedUntil;
}
function registerFailure() {
  failCount += 1;
  if (failCount >= 3) {
    lockedUntil = Date.now() + 30000;
    failCount = 0;
    lockCountdown();
  }
}
function lockCountdown() {
  const scanButton = $("#scanButton");
  if (scanButton) scanButton.disabled = true;
  const tick = () => {
    const remaining = Math.ceil((lockedUntil - Date.now()) / 1000);
    if (remaining <= 0) {
      setStatus(
        video.videoWidth ? "Ready to scan" : "Camera is not ready",
        "neutral",
      );
      if (scanButton && video.videoWidth) scanButton.disabled = false;
      return;
    }
    setStatus(`Too many failed attempts. Try again in ${remaining}s`, "denied");
    setTimeout(tick, 1000);
  };
  tick();
}

/* ================= Confirm modal (replaces native confirm()) ================= */
function openConfirmModal(text) {
  return new Promise((resolve) => {
    const modal = $("#confirmModal");
    if (!modal) return resolve(window.confirm(text));
    $("#confirmModalText").textContent = text;
    modal.classList.remove("hidden");
    const confirmYes = $("#confirmYes"),
      confirmNo = $("#confirmNo");
    const cleanup = (result) => {
      modal.classList.add("hidden");
      confirmYes.removeEventListener("click", onYes);
      confirmNo.removeEventListener("click", onNo);
      resolve(result);
    };
    const onYes = () => cleanup(true),
      onNo = () => cleanup(false);
    confirmYes.addEventListener("click", onYes);
    confirmNo.addEventListener("click", onNo);
  });
}

function openImageModal(src) {
  const modal = $("#imageModal");
  if (!modal) return;
  $("#modalImage").src = src;
  modal.classList.remove("hidden");
}
$("#imageModalClose")?.addEventListener("click", () => {
  $("#imageModal").classList.add("hidden");
});
$("#imageModal")?.addEventListener("click", (e) => {
  if (e.target.id === "imageModal") $("#imageModal").classList.add("hidden");
});

/* ================= Socket events ================= */
socket.on("connect", () => {
  $("#connection").textContent = "Server connected";
});
socket.on("disconnect", () => {
  $("#connection").textContent = "Server disconnected";
});
socket.on("owners", ({ owners }) => renderOwners(owners));

let scanTimeoutId = null;
socket.on("recognition_result", (result) => {
  clearTimeout(scanTimeoutId);
  const button = $("#scanButton");
  pushLog({
    time: Date.now(),
    name: result.name,
    authorized: result.authorized,
    snapshot: result.snapshot || null,
  });
  if (result.authorized) {
    failCount = 0;
    setStatus(`Welcome Home, ${result.name || "there"}`, "granted");
    speak(`Welcome home, ${result.name || "there"}`);
    sound.granted();

    // opening the door
    openDoor();
    // closing the door

    setTimeout(stopCamera, 3000);
  } else {
    if (button) button.disabled = false;
    setStatus(result.message, "denied");
    sound.denied();
    registerFailure();
  }
});

/* ================= Buttons: camera / scan ================= */
$("#openCameraButton")?.addEventListener("click", startCamera);

$("#scanButton")?.addEventListener("click", async () => {
  if (isLocked() || !video.videoWidth) {
    if (!video.videoWidth) setStatus("Camera is not ready", "denied");
    return;
  }
  $("#scanButton").disabled = true;
  sound.click();
  await countdown(3);
  setStatus("Scanning…", "scanning");
  socket.emit("scan_frame", { image: frameDataUrl() });
  scanTimeoutId = setTimeout(() => {
    setStatus("No response. Please try again.", "denied");
    showToast("Recognition server did not respond in time.", "denied");
    $("#scanButton").disabled = false;
  }, 8000);
});

/* ================= Register owner (with capture burst + preview) ================= */
$("#captureButton")?.addEventListener("click", async () => {
  const name = $("#ownerName").value.trim(),
    message = $("#ownerMessage");
  if (!name || !video.videoWidth) {
    message.textContent = "Enter a name and allow camera access first.";
    return;
  }
  const captureButton = $("#captureButton"),
    originalLabel = captureButton.textContent;
  captureButton.disabled = true;
  captureButton.classList.add("is-loading");
  captureButton.textContent = "Capturing…";

  await countdown(3, "scanning");

  const preview = $("#capturePreview");
  if (preview) preview.replaceChildren();
  const shots = [];
  for (let i = 0; i < 3; i += 1) {
    const shot = frameDataUrl();
    shots.push(shot);
    if (preview) {
      const img = document.createElement("img");
      img.src = shot;
      img.className = "capture-thumb";
      preview.append(img);
    }
    sound.click();
    await new Promise((r) => setTimeout(r, 350));
  }

  message.textContent = "Registering owner…";
  captureButton.textContent = "Registering…";
  try {
    const response = await fetch(`${API_BASE}/api/owners/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          image: shots[shots.length - 1],
          images: shots,
        }),
      }),
      data = await response.json().catch(() => ({}));
    message.textContent = response.ok
      ? `${data.owner} registered.`
      : data.detail || `Registration failed (${response.status}).`;
    if (response.ok) {
      saveOwnerPhoto(data.owner || name, shots[shots.length - 1]);
      $("#ownerName").value = "";
      renderOwners(data.owners);
      speak(`${data.owner} registered successfully`);
      sound.success();
      showToast(`${data.owner} registered successfully`, "granted");
      if (preview) preview.replaceChildren();
      setTimeout(stopCamera, 3000);
    } else {
      showToast(message.textContent, "denied");
    }
  } catch {
    message.textContent =
      "Unable to reach the backend. Make sure it is running on port 8000.";
    showToast(message.textContent, "denied");
  } finally {
    captureButton.disabled = false;
    captureButton.classList.remove("is-loading");
    captureButton.textContent = originalLabel;
  }
});

/* ================= Delete owner (with styled confirm modal) ================= */
$("#ownerList")?.addEventListener("click", async (event) => {
  const name = event.target.dataset.owner;
  if (!name) return;
  const confirmed = await openConfirmModal(`Delete ${name}?`);
  if (!confirmed) return;
  const response = await fetch(
      `${API_BASE}/api/owners/delete?name=${encodeURIComponent(name)}`,
      { method: "DELETE" },
    ),
    data = await response.json();
  if (response.ok) {
    removeOwnerPhoto(name);
    renderOwners(data.owners);
    showToast(`${name} removed`, "neutral");
  } else {
    $("#ownerMessage").textContent = data.detail || "Delete failed.";
    showToast(data.detail || "Delete failed.", "denied");
  }
});

if (isAdmin)
  fetch(`${API_BASE}/api/owners/list`)
    .then((r) => r.json())
    .then(({ owners }) => renderOwners(owners))
    .catch(() => {
      $("#ownerMessage").textContent = "Backend is not running.";
    });
