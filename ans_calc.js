// ===== 計算の部品(11〜19どうしの掛け算用) =====
// 別の商品(例: 11〜19×2〜9)では、このファイルを差し替える

// 範囲の確認
function inRange(n) {
  return n >= CONFIG.range[0] && n <= CONFIG.range[1];
}

// 計算結果をまとめて返す
//   ichi  : 1のまとまり (例: 6×8 = 48)
//   juu10 : 10のまとまりを10で割った値 (例: 10+6+8 = 24)
//   juu   : 10のまとまり (例: 24×10 = 240)
function calc(a, b) {
  const x = a % 10;
  const y = b % 10;
  const juu10 = 10 + x + y;
  return {
    a: a, b: b, x: x, y: y,
    ans: a * b,
    ichi: x * y,
    juu10: juu10,
    juu: juu10 * 10
  };
}

// 数 n の p桁目(0: 一の位、1: 十の位、2: 百の位)を、文字で返す
// その桁がない(先頭より上の)場合は、空の文字を返す
function digit(n, p) {
  if (p > 0 && n < Math.pow(10, p)) return "";
  return String(Math.floor(n / Math.pow(10, p)) % 10);
}