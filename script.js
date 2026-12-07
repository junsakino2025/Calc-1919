// ===== 設定 =====
// 音声モード
// 0: 式と答え / 1: +10のまとまり / 2: +1のまとまり
// 3: +10→1 / 4: +1→10
const VOICE_MODE = 1;

// ===== 値の取得 =====
const p = new URLSearchParams(location.search);
const a = Number(p.get("a"));
const b = Number(p.get("b"));
const ok = a >= 11 && a <= 19 && b >= 11 && b <= 19;

// ===== 計算 =====
const x = a % 10;
const y = b % 10;
const ichi = x * y;
const juu = (10 + x + y) * 10;
const ans = a * b;

// ===== 表示 =====
if (ok) {
  show("shiki", a + " × " + b);
  show("kotae", "= " + ans);
  show("juu", "(10のまとまり) = (10+" + x + "+" + y + ")×10 = " + juu);
  show("ichi", "(1のまとまり) = " + x + "×" + y + " = " + ichi);
} else {
  show("shiki", "[11～19の数A] × [11～19の数B]");
  show("kotae", "= [？？？]");
  show("juu", "");
  show("ichi", "");
}

function show(id, text) {
  document.getElementById(id).textContent = text;
}

// ===== 音声 =====
function makeText() {
  const base = a + "かける" + b + "は" + ans;
  const j = "。10のまとまりは" + juu;
  const i = "。1のまとまりは" + ichi;
  if (VOICE_MODE === 1) return base + j;
  if (VOICE_MODE === 2) return base + i;
  if (VOICE_MODE === 3) return base + j + i;
  if (VOICE_MODE === 4) return base + i + j;
  return base;
}

document.getElementById("yomu").onclick = () => {
  if (!ok) return;
  const u = new SpeechSynthesisUtterance(makeText());
  u.lang = "ja-JP";
  speechSynthesis.speak(u);
};