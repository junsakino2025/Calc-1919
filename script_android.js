// ===== 設定 =====
// 音声モード
// 0: 式と答え / 1: +10のまとまり / 2: +1のまとまり
// 3: +10→1 / 4: +1→10
const VOICE_MODE = 0;
// カメラで読み取った時に自動で読み上げるか
const AUTO_SPEAK = false;

// ===== 状態 =====
let ok = false;
let voiceText = "";
let lastKey = "";

// ===== 表示 =====
function show(id, text) {
  document.getElementById(id).textContent = text;
}

function showCard(a, b) {
  ok = a >= 11 && a <= 19 && b >= 11 && b <= 19;
  if (!ok) {
    show("shiki", "[11～19の数A] × [11～19の数B]");
    show("kotae", "= [？？？]");
    show("juu", "");
    show("ichi", "");
    voiceText = "";
    return;
  }
  const x = a % 10;
  const y = b % 10;
  const ichi = x * y;
  const juu = (10 + x + y) * 10;
  const ans = a * b;
  show("shiki", a + " × " + b);
  show("kotae", "= " + ans);
  show("juu", "(10のまとまり) = (10+" + x + "+" + y + ")×10 = " + juu);
  show("ichi", "(1のまとまり) = " + x + "×" + y + " = " + ichi);
  voiceText = makeText(a, b, ans, juu, ichi);
}

// ===== 音声 =====
function makeText(a, b, ans, juu, ichi) {
  const base = a + "かける" + b + "は" + ans;
  const j = "。10のまとまりは" + juu;
  const i = "。1のまとまりは" + ichi;
  if (VOICE_MODE === 1) return base + j;
  if (VOICE_MODE === 2) return base + i;
  if (VOICE_MODE === 3) return base + j + i;
  if (VOICE_MODE === 4) return base + i + j;
  return base;
}

function speak() {
  if (!ok) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(voiceText);
  u.lang = "ja-JP";
  speechSynthesis.speak(u);
}

document.getElementById("yomu").onclick = speak;

// ===== 初期表示 =====
showCard(NaN, NaN);

// ===== カメラ(BarcodeDetector) =====
// function onScan(text) {
//   try {
//     const q = new URL(text).searchParams;
//     const a = Number(q.get("a"));
//     const b = Number(q.get("b"));
//     const key = a + "x" + b;
//     if (key === lastKey) return;
//     lastKey = key;
//     showCard(a, b);
//     if (AUTO_SPEAK) speak();
//   } catch (e) {
//     // URLではないQRは無視する
//   }
// } (2026_1220_20:35)差し替え。//

// ===== カメラ(BarcodeDetector) =====
function onScan(text) {
  const msg = document.getElementById("msg");
  msg.textContent = "読取: " + text;
  try {
    const q = new URL(text).searchParams;
    const a = Number(q.get("a"));
    const b = Number(q.get("b"));
    const key = a + "x" + b;
    if (key === lastKey) return;
    lastKey = key;
    showCard(a, b);
    if (AUTO_SPEAK) speak();
  } catch (e) {
    msg.textContent = "解析エラー: " + e.message + " / " + text;
  }
}

let started = false;

document.getElementById("camera").onclick = async () => {
  if (started) return;
  const msg = document.getElementById("msg");
  if (!("BarcodeDetector" in window)) {
    msg.textContent = "この端末は非対応です(Android/Chrome用)";
    return;
  }
  try {
    const det = new BarcodeDetector({ formats: ["qr_code"] });
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "environment",
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });
    const v = document.getElementById("video");
    v.srcObject = stream;
    await v.play();
    started = true;
    msg.textContent = "読み取り中";
    setInterval(async () => {
      try {
        const r = await det.detect(v);
        if (r.length > 0) onScan(r[0].rawValue);
      } catch (e) {}
    }, 200);
  } catch (e) {
    msg.textContent = "エラー: " + e.message;
  }
};