const API_BASE = "http://localhost:8000", $ = s => document.querySelector(s), video = $("#video"), canvas = $("#captureCanvas"), statusBox = $("#status"), socket = io(API_BASE), isAdmin = Boolean($("#ownerList"));
function setStatus(text, kind = "neutral") { statusBox.textContent = text; statusBox.className = `status ${kind}`; }
function frameDataUrl() { canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext("2d").drawImage(video, 0, 0); return canvas.toDataURL("image/jpeg", .9); }
async function startCamera() { try { video.srcObject = await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}},audio:false}); setStatus(isAdmin ? "Camera ready for enrollment" : "Ready to scan"); } catch (error) { setStatus("Camera access is required", "denied"); console.error(error); } }
function updateHardware(data) { [["#fenceStatus",data.fence_door],["#ledStatus",data.outside_led],["#modeStatus",data.mode],["#motionStatus",data.motion]].forEach(([id,value]) => { const el=$(id); if(el) el.textContent=value; }); }
function renderOwners(owners) { if (!isAdmin) return; const list=$("#ownerList"); list.replaceChildren(); if(!owners.length) { list.textContent="No owners registered yet."; return; } owners.forEach(name => { const item=document.createElement("li"), label=document.createElement("span"), button=document.createElement("button"); label.textContent=name; button.textContent="Delete"; button.className="delete-btn"; button.dataset.owner=name; item.append(label,button); list.append(item); }); }
socket.on("connect",()=>{$("#connection").textContent="Server connected"}); socket.on("disconnect",()=>{$("#connection").textContent="Server disconnected"}); socket.on("hardware_status",updateHardware); socket.on("owners",({owners})=>renderOwners(owners));
socket.on("recognition_result",result=>{const button=$("#scanButton"); if(button) button.disabled=false; setStatus(result.message,result.authorized?"granted":"denied");});
$("#scanButton")?.addEventListener("click",()=>{if(!video.videoWidth)return setStatus("Camera is not ready","denied"); $("#scanButton").disabled=true; setStatus("Scanning…","scanning"); socket.emit("scan_frame",{image:frameDataUrl()});});
$("#fenceButton")?.addEventListener("click",()=>socket.emit("toggle_fence")); $("#ledButton")?.addEventListener("click",()=>socket.emit("toggle_led"));
$("#captureButton")?.addEventListener("click",async()=>{const name=$("#ownerName").value.trim(),message=$("#ownerMessage"); if(!name||!video.videoWidth){message.textContent="Enter a name and allow camera access first.";return;} message.textContent="Registering owner…"; try {const response=await fetch(`${API_BASE}/api/owners/add`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,image:frameDataUrl()})}),data=await response.json().catch(()=>({})); message.textContent=response.ok?`${data.owner} registered.`:(data.detail||`Registration failed (${response.status}).`);if(response.ok){$("#ownerName").value="";renderOwners(data.owners);}}catch{message.textContent="Unable to reach the backend. Make sure it is running on port 8000.";}});
$("#ownerList")?.addEventListener("click",async event=>{const name=event.target.dataset.owner;if(!name||!confirm(`Delete ${name}?`))return;const response=await fetch(`${API_BASE}/api/owners/delete?name=${encodeURIComponent(name)}`,{method:"DELETE"}),data=await response.json();if(response.ok)renderOwners(data.owners);else $("#ownerMessage").textContent=data.detail||"Delete failed.";});
startCamera(); if(isAdmin)fetch(`${API_BASE}/api/owners/list`).then(r=>r.json()).then(({owners})=>renderOwners(owners)).catch(()=>{$("#ownerMessage").textContent="Backend is not running.";});

document.addEventListener("DOMContentLoaded", () => {
  const openCameraBtn = document.getElementById("openCameraBtn");
  const startContainer = document.getElementById("startContainer");
  const cameraWrap = document.getElementById("cameraWrap");
  const scanButton = document.getElementById("scanButton");
  const video = document.getElementById("video");
  const statusDiv = document.getElementById("status");

  openCameraBtn.addEventListener("click", async () => {
    // 1. Hide initial button container
    startContainer.style.display = "none";

    // 2. Unhide camera frame & scan button
    cameraWrap.style.display = "block";
    scanButton.style.display = "inline-flex";

    // 3. Request media permissions and attach stream
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      video.srcObject = stream;
      await video.play();

      if (statusDiv) {
        statusDiv.className = "status neutral";
        statusDiv.innerHTML = `<span class="status-icon">✅</span> Camera active`;
      }
    } catch (err) {
      console.error("Camera access failed:", err);
      if (statusDiv) {
        statusDiv.className = "status denied";
        statusDiv.innerHTML = `<span class="status-icon">⚠️</span> Camera permission denied`;
      }
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const openCameraBtn = document.getElementById("openCameraBtn");
  const startContainer = document.getElementById("startContainer");
  const cameraWrap = document.getElementById("cameraWrap");
  const registrationForm = document.getElementById("registrationForm");
  const video = document.getElementById("video");
  const statusDiv = document.getElementById("status");

  if (openCameraBtn) {
    openCameraBtn.addEventListener("click", async () => {
      // 1. Hide the initial button container
      if (startContainer) startContainer.style.display = "none";

      // 2. Reveal the camera stream frame & registration inputs
      if (cameraWrap) cameraWrap.style.display = "block";
      if (registrationForm) registrationForm.style.display = "flex";

      // 3. Request webcam stream
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });

        video.srcObject = stream;
        await video.play();

        if (statusDiv) {
          statusDiv.className = "status neutral";
          statusDiv.textContent = "Camera active";
        }
      } catch (err) {
        console.error("Camera error:", err);
        if (statusDiv) {
          statusDiv.className = "status denied";
          statusDiv.textContent = "Camera permission denied";
        }
      }
    });
  }
});