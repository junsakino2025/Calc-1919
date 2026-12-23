// ===== 状態 =====
let lastKey = "";
let lastSeen = 0;
let running = false;
let paused = false;
let busy = false;
let timer = null;
let stream = null;
let det = null;
let wake = null;
let audioCtx = null;

// ===== 読み取り音 =====
function beep() {
  if (!S.beep || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = CONFIG.beep.hz;
    g.gain.value = CONFIG.beep.gain;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + CONFIG.beep.sec);
  } catch (e) {}
}

// ===== QRの読み取り =====
function parseCard(text) {
  try {
    const q = new URL(text).searchParams;
    const a = Number(q.get("a"));
    const b = Number(q.get("b"));
    if (inRange(a) && inRange(b)) return { a: a, b: b };
  } catch (e) {}
  return null;
}

// 複数のQRが映った時は、画面の中心に最も近いものを選ぶ
function pickCenter(list, v) {
  const cx = v.videoWidth / 2;
  const cy = v.videoHeight / 2;
  let best = null;
  let bd = Infinity;
  list.forEach((it) => {
    const bb = it.code.boundingBox;
    const d = bb ? Math.hypot(bb.x + bb.width / 2 - cx, bb.y + bb.height / 2 - cy) : 0;
    if (d < bd) { bd = d; best = it; }
  });
  return best;
}

async function tick() {
  if (busy || !running || paused) return;
  busy = true;
  try {
    const v = $("video");
    const r = await det.detect(v);
    const now = Date.now();
    const list = r
      .map((code) => ({ code: code, card: parseCard(code.rawValue) }))
      .filter((it) => it.card);
    if (list.length > 0) {
      lastSeen = now;
      const it = pickCenter(list, v);
      const key = it.card.a + "x" + it.card.b;
      if (key !== lastKey) {
        lastKey = key;
        setCard(it.card.a, it.card.b);
        beep();
        if (S.autoSpeak) speakAnswer();
      }
    } else {
      const idle = now - lastSeen;
      if (idle > CONFIG.rescanMs) lastKey = "";
      if (S.autoStop > 0 && idle > S.autoStop * 1000) stopCamera(T.autoStopped);
    }
  } catch (e) {}
  busy = false;
}

// ===== 画面を消さない =====
async function lockScreen() {
  try {
    if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen");
  } catch (e) {}
}
function unlockScreen() {
  try { if (wake) wake.release(); } catch (e) {}
  wake = null;
}

// ===== カメラの開始と停止 =====
async function startCamera() {
  if (!("BarcodeDetector" in window)) {
    $("msg").textContent = T.unsupported;
    return;
  }
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    det = new BarcodeDetector({ formats: ["qr_code"] });
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "environment",
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });
    const v = $("video");
    v.srcObject = stream;
    await v.play();
    document.body.classList.add("on");
    running = true;
    paused = false;
    lastSeen = Date.now();
    lastKey = "";
    timer = setInterval(tick, CONFIG.scanMs);
    $("camera").textContent = T.camStop;
    $("msg").textContent = T.camOn;
    lockScreen();
  } catch (e) {
    stopCamera("エラー: " + e.message);
  }
}

function stopCamera(message) {
  running = false;
  paused = false;
  clearInterval(timer);
  timer = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  $("video").srcObject = null;
  document.body.classList.remove("on");
  unlockScreen();
  $("camera").textContent = T.camStart;
  $("msg").textContent = message || T.camOff;
}

$("camera").onclick = () => {
  if (running) stopCamera();
  else startCamera();
};

// ===== 設定画面を開閉した時の動き(ans_view.jsから呼ばれる) =====
function onPanelOpen() {
  if (!running) return;
  if (CONFIG.panelCamera === "pause") {
    paused = true;
    $("msg").textContent = T.camPaused;
  } else if (CONFIG.panelCamera === "stop") {
    stopCamera();
  }
}
function onPanelClose() {
  if (!paused) return;
  paused = false;
  lastSeen = Date.now();
  lastKey = "";
  $("msg").textContent = T.camOn;
}

// ===== 起動時 =====
$("holder").textContent = T.holder;
$("camera").textContent = T.camStart;
$("msg").textContent = T.camOff;