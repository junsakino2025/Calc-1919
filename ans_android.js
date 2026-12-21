// ===== 設定 =====
const DEFAULT = {
  layout: "auto",   // auto / v(上下) / h(左右)
  flip: false,      // カメラ位置の反転
  voice: 0,         // 音声モード 0〜4
  autoSpeak: false, // 読み取り後に自動で読み上げ
  autoStop: 60,     // 自動停止の秒数(0で無効)
  order: "10-1",    // まとまりの表示順
  procOpen: false,  // 計算過程を最初から表示
  scale: 1,         // 文字の大きさ
  beep: true        // 読み取り音
};
let S = Object.assign({}, DEFAULT);
try {
  Object.assign(S, JSON.parse(localStorage.getItem("calcSettings") || "{}"));
} catch (e) {}

function saveS() {
  try { localStorage.setItem("calcSettings", JSON.stringify(S)); } catch (e) {}
}

const $ = (id) => document.getElementById(id);

// ===== 状態 =====
let cur = null;            // 今のカード
let procVisible = S.procOpen;
let lastKey = "";
let lastSeen = 0;
let running = false;
let busy = false;
let timer = null;
let stream = null;
let det = null;
let wake = null;
let audioCtx = null;

// ===== 配置 =====
function applyLayout() {
  const w = innerWidth;
  const h = innerHeight;
  let horizontal;
  if (S.layout === "h") horizontal = true;
  else if (S.layout === "v") horizontal = false;
  else horizontal = w > h && w < 1000;
  document.body.classList.toggle("h", horizontal);
  document.body.classList.toggle("flip", S.flip);
  document.documentElement.style.setProperty("--scale", S.scale);
}
addEventListener("resize", applyLayout);

// ===== 表示 =====
function render() {
  if (!cur) {
    $("shiki").textContent = "[11～19の数A] × [11～19の数B]";
    $("kotae").textContent = "= [？？？]";
    $("procBox").innerHTML = "";
  } else {
    $("shiki").textContent = cur.a + " × " + cur.b;
    $("kotae").textContent = "= " + cur.ans;
    const l10 = "(10のまとまり) = (10+" + cur.x + "+" + cur.y + ")×10 = " + cur.juu;
    const l1 = "(1のまとまり) = " + cur.x + "×" + cur.y + " = " + cur.ichi;
    const lines = S.order === "1-10" ? [l1, l10] : [l10, l1];
    $("procBox").innerHTML = lines.map((t) => "<p>" + t + "</p>").join("");
  }
  $("procBox").hidden = !(procVisible && cur);
  $("proc").textContent = procVisible ? "▲非表示" : "▼計算過程";
  $("yomu").disabled = !cur;
}

function setCard(a, b) {
  const x = a % 10;
  const y = b % 10;
  cur = { a: a, b: b, x: x, y: y, ans: a * b, ichi: x * y, juu: (10 + x + y) * 10 };
  render();
}

// ===== 音声 =====
function voiceText() {
  const c = cur;
  const base = c.a + "かける" + c.b + "は" + c.ans;
  const j = "。10のまとまりは" + c.juu;
  const i = "。1のまとまりは" + c.ichi;
  if (S.voice === 1) return base + j;
  if (S.voice === 2) return base + i;
  if (S.voice === 3) return base + j + i;
  if (S.voice === 4) return base + i + j;
  return base;
}

function speak() {
  if (!cur) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(voiceText());
  u.lang = "ja-JP";
  speechSynthesis.speak(u);
}

function beep() {
  if (!S.beep || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.1;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.12);
  } catch (e) {}
}

// ===== カメラ =====
function onScan(text) {
  let a, b;
  try {
    const q = new URL(text).searchParams;
    a = Number(q.get("a"));
    b = Number(q.get("b"));
  } catch (e) {
    return;
  }
  if (!(a >= 11 && a <= 19 && b >= 11 && b <= 19)) return;
  const key = a + "x" + b;
  if (key === lastKey) return;
  lastKey = key;
  setCard(a, b);
  beep();
  if (S.autoSpeak) speak();
}

async function tick() {
  if (busy || !running) return;
  busy = true;
  try {
    const r = await det.detect($("video"));
    const now = Date.now();
    if (r.length > 0) {
      lastSeen = now;
      onScan(r[0].rawValue);
    } else {
      const idle = now - lastSeen;
      if (idle > 1000) lastKey = "";
      if (S.autoStop > 0 && idle > S.autoStop * 1000) {
        stopCamera("自動停止しました");
      }
    }
  } catch (e) {}
  busy = false;
}

async function lockScreen() {
  try {
    if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen");
  } catch (e) {}
}

function unlockScreen() {
  try { if (wake) wake.release(); } catch (e) {}
  wake = null;
}

async function startCamera() {
  if (!("BarcodeDetector" in window)) {
    $("msg").textContent = "この端末は非対応です(Android/Chrome用)";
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
    v.hidden = false;
    await v.play();
    running = true;
    lastSeen = Date.now();
    lastKey = "";
    timer = setInterval(tick, 200);
    $("camera").textContent = "カメラ停止";
    $("msg").textContent = "読み取り中";
    lockScreen();
  } catch (e) {
    stopCamera("エラー: " + e.message);
  }
}

function stopCamera(message) {
  running = false;
  clearInterval(timer);
  timer = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  const v = $("video");
  v.srcObject = null;
  v.hidden = true;
  unlockScreen();
  $("camera").textContent = "カメラ開始";
  $("msg").textContent = message || "カメラ停止中";
}

$("camera").onclick = () => {
  if (running) stopCamera();
  else startCamera();
};

// ===== ボタン =====
$("yomu").onclick = speak;
$("proc").onclick = () => {
  procVisible = !procVisible;
  render();
};
$("gear").onclick = () => {
  $("panel").hidden = !$("panel").hidden;
};
$("reset").onclick = () => {
  try { localStorage.removeItem("calcSettings"); } catch (e) {}
  location.reload();
};

// ===== 設定パネル =====
const ctrls = [
  ["sLayout", "layout", "text"],
  ["sFlip", "flip", "bool"],
  ["sVoice", "voice", "num"],
  ["sAuto", "autoSpeak", "bool"],
  ["sStop", "autoStop", "num"],
  ["sOrder", "order", "text"],
  ["sProc", "procOpen", "bool"],
  ["sScale", "scale", "num"],
  ["sBeep", "beep", "bool"]
];
ctrls.forEach(([id, key, type]) => {
  const el = $(id);
  if (type === "bool") el.checked = S[key];
  else el.value = S[key];
  el.addEventListener("input", () => {
    if (type === "bool") S[key] = el.checked;
    else if (type === "num") S[key] = Number(el.value);
    else S[key] = el.value;
    if (key === "procOpen") procVisible = S.procOpen;
    saveS();
    applyLayout();
    render();
  });
});

// ===== 起動時 =====
const p = new URLSearchParams(location.search);
if (p.has("a") && p.has("b")) {
  const a = Number(p.get("a"));
  const b = Number(p.get("b"));
  if (a >= 11 && a <= 19 && b >= 11 && b <= 19) setCard(a, b);
}
applyLayout();
render();