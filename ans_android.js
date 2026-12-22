// ===== 開発側で調整する値 =====
const CONFIG = {
  title: "速算カード",        // ヘッダー: 商品タイトル
  maker: "（製作元）",        // フッター: 製作元
  version: "v0.4",            // 版
  range: [11, 19],            // 対象の数(この範囲のカードだけ受け付ける)
  pcWidth: 1000,              // この幅以上は、上下配置に固定する(自動のとき)
  scanMs: 200,                // 読み取りの間隔(ミリ秒)
  rescanMs: 1000,             // QRが映らない状態がこの時間続くと、同じカードを再読み取りできる
  panelCamera: "pause",       // 設定画面を開いた時のカメラ: pause(一時停止して再開) / stop(停止) / keep(そのまま)
  beep: { hz: 880, sec: 0.12, gain: 0.1 },
  text: {
    holder: "ここにカメラ映像が出ます",
    idleExpr: "読み取った式を表示します",
    idleAns: "= ？？？",
    camStart: "カメラ開始",
    camStop: "カメラ停止",
    camOff: "停止中",
    camOn: "読み取り中",
    camPaused: "一時停止中",
    autoStopped: "自動停止しました",
    unsupported: "この端末は非対応です(Android/Chrome用)",
    procShow: "▼計算過程",
    procHide: "▲非表示",
    read: "読み上げ"
  }
};
const T = CONFIG.text;
const STORE_KEY = "calc1919_ans_android";

// ===== ユーザー設定の定義(ここを書き換えると設定画面に反映される) =====
const SCALES = [0.7, 0.85, 1, 1.2, 1.4, 1.7, 2.0]; // 文字の大きさの段階
const SETTING_DEFS = [
  { key: "layout", label: "配置", type: "select",
    options: [["auto", "自動"], ["v", "上下"], ["h", "左右"]] },
  { key: "flip", label: "カメラ位置を反転(上↔下、左↔右)", type: "check" },
  { key: "cam", label: "カメラ枠の大きさ", type: "select",
    options: [[30, "小 (30%)"], [40, "中 (40%)"], [50, "大 (50%)"]] },
  { key: "scale", label: "文字の大きさ", type: "step" },
  { key: "voice", label: "音声の内容", type: "select",
    options: [[0, "0: 式と答え"], [1, "1: +10のまとまり"], [2, "2: +1のまとまり"],
              [3, "3: +10→1"], [4, "4: +1→10"]] },
  { key: "autoSpeak", label: "読み取り後に自動で読み上げ", type: "check" },
  { key: "beep", label: "読み取り音", type: "check" },
  { key: "order", label: "まとまりの表示順", type: "select",
    options: [["10-1", "10→1"], ["1-10", "1→10"]] },
  { key: "procOpen", label: "計算過程を最初から表示", type: "check" },
  { key: "autoStop", label: "自動停止", type: "select",
    options: [[0, "しない"], [30, "30秒"], [60, "1分"], [120, "2分"], [300, "5分"]] }
];
const DEFAULT = {
  layout: "auto", flip: false, cam: 40, scale: 2, voice: 0,
  autoSpeak: false, beep: true, order: "10-1", procOpen: false, autoStop: 60
};

let S = Object.assign({}, DEFAULT);
try {
  Object.assign(S, JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
} catch (e) {}
function saveS() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
}
const $ = (id) => document.getElementById(id);

// ===== 状態 =====
let cur = null;
let procVisible = S.procOpen;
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

function inRange(n) {
  return n >= CONFIG.range[0] && n <= CONFIG.range[1];
}

// ===== 配置 =====
function applyLayout() {
  const w = innerWidth;
  const h = innerHeight;
  let horizontal;
  if (S.layout === "h") horizontal = true;
  else if (S.layout === "v") horizontal = false;
  else horizontal = w > h && w < CONFIG.pcWidth;
  document.body.classList.toggle("h", horizontal);
  document.body.classList.toggle("flip", S.flip);
  const root = document.documentElement.style;
  root.setProperty("--scale", SCALES[S.scale] || 1);
  root.setProperty("--cam", S.cam + "%");
}
addEventListener("resize", applyLayout);

// ===== 表示 =====
function put(id, text, placeholder) {
  const e = $(id);
  e.textContent = text;
  e.classList.toggle("ph", !!placeholder);
}

function render() {
  if (!cur) {
    put("shiki", T.idleExpr, true);
    put("kotae", T.idleAns, true);
    $("procBox").innerHTML = "";
  } else {
    put("shiki", cur.a + " × " + cur.b, false);
    put("kotae", "= " + cur.ans, false);
    const l10 = "(10のまとまり) = (10+" + cur.x + "+" + cur.y + ")×10 = " + cur.juu;
    const l1 = "(1のまとまり) = " + cur.x + "×" + cur.y + " = " + cur.ichi;
    const lines = S.order === "1-10" ? [l1, l10] : [l10, l1];
    $("procBox").innerHTML = lines.map((t) => "<p>" + t + "</p>").join("");
  }
  $("procBox").hidden = !(procVisible && cur);
  $("proc").textContent = procVisible ? T.procHide : T.procShow;
  $("proc").disabled = !cur;
  $("yomu").disabled = !cur;
}

function setCard(a, b) {
  const x = a % 10;
  const y = b % 10;
  cur = { a: a, b: b, x: x, y: y, ans: a * b, ichi: x * y, juu: (10 + x + y) * 10 };
  render();
}

// ===== 音声・音 =====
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
    o.frequency.value = CONFIG.beep.hz;
    g.gain.value = CONFIG.beep.gain;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + CONFIG.beep.sec);
  } catch (e) {}
}

// ===== カメラ =====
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
        if (S.autoSpeak) speak();
      }
    } else {
      const idle = now - lastSeen;
      if (idle > CONFIG.rescanMs) lastKey = "";
      if (S.autoStop > 0 && idle > S.autoStop * 1000) stopCamera(T.autoStopped);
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

// ===== ボタン =====
$("yomu").onclick = speak;
$("proc").onclick = () => {
  procVisible = !procVisible;
  render();
};

// ===== 設定画面(全画面) =====
function changed(key) {
  if (key === "procOpen") procVisible = S.procOpen;
  saveS();
  applyLayout();
  render();
}

function buildPanel() {
  const body = $("panelBody");
  body.innerHTML = "";
  SETTING_DEFS.forEach((d) => {
    const row = document.createElement("div");
    row.className = "row";
    if (d.type === "check") {
      const lab = document.createElement("label");
      lab.className = "chk";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = S[d.key];
      cb.onchange = () => { S[d.key] = cb.checked; changed(d.key); };
      lab.append(cb, document.createTextNode(d.label));
      row.append(lab);
    } else {
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = d.label;
      row.append(name);
      if (d.type === "select") {
        const sel = document.createElement("select");
        d.options.forEach(([v, t]) => {
          const o = document.createElement("option");
          o.value = v;
          o.textContent = t;
          sel.append(o);
        });
        sel.value = S[d.key];
        const isNum = typeof DEFAULT[d.key] === "number";
        sel.onchange = () => {
          S[d.key] = isNum ? Number(sel.value) : sel.value;
          changed(d.key);
        };
        row.append(sel);
      } else if (d.type === "step") {
        const box = document.createElement("div");
        box.className = "step";
        const minus = document.createElement("button");
        minus.textContent = "－";
        const label = document.createElement("span");
        const plus = document.createElement("button");
        plus.textContent = "＋";
        const show = () => {
          const n = S[d.key] + 1;
          label.textContent = "●".repeat(n) + "○".repeat(SCALES.length - n) + "  " + n + "/" + SCALES.length;
        };
        minus.onclick = () => {
          if (S[d.key] > 0) { S[d.key]--; show(); changed(d.key); }
        };
        plus.onclick = () => {
          if (S[d.key] < SCALES.length - 1) { S[d.key]++; show(); changed(d.key); }
        };
        show();
        box.append(minus, label, plus);
        row.append(box);
      }
    }
    body.append(row);
  });
  const reset = document.createElement("button");
  reset.textContent = "設定を初期化";
  reset.onclick = () => {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    location.reload();
  };
  const ver = document.createElement("p");
  ver.className = "ver";
  ver.textContent = "版: ans_android " + CONFIG.version;
  body.append(reset, ver);
}

$("gear").onclick = () => {
  buildPanel();
  $("panel").hidden = false;
  if (running) {
    if (CONFIG.panelCamera === "pause") {
      paused = true;
      $("msg").textContent = T.camPaused;
    } else if (CONFIG.panelCamera === "stop") {
      stopCamera();
    }
  }
};
$("close").onclick = () => {
  $("panel").hidden = true;
  if (paused) {
    paused = false;
    lastSeen = Date.now();
    lastKey = "";
    $("msg").textContent = T.camOn;
  }
};

// ===== 起動時 =====
$("title").textContent = CONFIG.title;
$("credit").textContent = CONFIG.maker + " / " + CONFIG.title + " " + CONFIG.version;
$("holder").textContent = T.holder;
$("camera").textContent = T.camStart;
$("msg").textContent = T.camOff;
$("yomu").title = T.read;
$("yomu").setAttribute("aria-label", T.read);

const p = new URLSearchParams(location.search);
if (p.has("a") && p.has("b")) {
  const a = Number(p.get("a"));
  const b = Number(p.get("b"));
  if (inRange(a) && inRange(b)) setCard(a, b);
}
applyLayout();
render();