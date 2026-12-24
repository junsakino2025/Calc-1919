// ===== 開発側で調整する値 =====
const CONFIG = {
  title: "速算カード",        // ヘッダー: 商品タイトル
  maker: "（製作元）",        // フッター: 製作元
  version: "v0.7",            // 版
  range: [11, 19],            // 対象の数(この範囲のカードだけ受け付ける)
  pcWidth: 1000,              // この幅以上は、上下配置に固定する(自動のとき)
  scanMs: 200,                // 読み取りの間隔(ミリ秒)
  rescanMs: 1000,             // QRが映らない状態がこの時間続くと、同じカードを再読み取りできる
  panelCamera: "pause",       // 設定画面を開いた時のカメラ: pause / stop / keep
  font: "sans",               // 数字のフォントの初期値(下のFONTSのid)
  fit: { step: 0.06, min: 0.4, maxSteps: 20 }, // 文字が箱に収まらない時の自動縮小
  beep: { hz: 880, sec: 0.12, gain: 0.1 },
  voice: {
    times: "かける",
    is: "は",
    sep: "。",
    plus: "たす",
    total: "simple"           // [説明]の合計の読み方: none(読まない) / simple(合計は288) / formula(48たす240は288)
  },
  text: {
    holder: "ここにカメラ映像が出ます",
    tab1: "解答",
    tab2: "説明",
    tab3: "筆算",
    hdrShort: "短く書くと…",   // [筆算]左の見出し
    hdrLong: "詳しく書くと…",  // [筆算]右の見出し
    signMul: "×",
    signEq: "＝",
    signArrow: "→",
    unknown: "？",
    lab1: "1のまとまり",
    lab10: "10のまとまり",
    labTotal: "合計",
    camStart: "カメラ開始",
    camStop: "カメラ停止",
    camOff: "停止中",
    camOn: "読み取り中",
    camPaused: "一時停止中",
    autoStopped: "自動停止しました",
    unsupported: "この端末は非対応です(Android/Chrome用)",
    read: "読み上げ"
  }
};
const T = CONFIG.text;
const STORE_KEY = "calc1919_ans_android";

// 開発用の設定を出す(URLの末尾に ?dev=1 を付けて開く)
const DEV = new URLSearchParams(location.search).has("dev");

// ===== 数字のフォントの候補: [id, 設定画面の名前, CSSのfont-family] =====
const FONTS = [
  ["sans", "通常", "sans-serif"],
  ["mono", "等幅", 'ui-monospace, "Courier New", monospace'],
  ["system", "システム標準", "system-ui, sans-serif"]
];

// ===== ユーザー設定の定義(ここを書き換えると設定画面に反映される) =====
const SCALES = [1.0, 1.2, 1.4];              // 文字の大きさの段階
const SCALE_NAMES = ["標準", "大", "特大"];
const SETTING_DEFS = [
  { key: "layout", label: "配置", type: "select",
    options: [["auto", "自動"], ["v", "上下"], ["h", "左右"]] },
  { key: "flip", label: "カメラ位置を反転(上↔下、左↔右)", type: "check" },
  { key: "cam", label: "カメラ枠の大きさ", type: "select",
    options: [[30, "小 (30%)"], [40, "中 (40%)"], [50, "大 (50%)"]] },
  { key: "txt", label: "文字の大きさ", type: "step" },
  { key: "calcOrder", label: "計算順序", type: "select",
    options: [["1-10", "1のまとまり → 10のまとまり"],
              ["10-1", "10のまとまり → 1のまとまり"]] },
  { key: "autoSpeak", label: "読み取り後に自動で読み上げ", type: "check" },
  { key: "beep", label: "読み取り音", type: "check" },
  { key: "autoStop", label: "自動停止", type: "select",
    options: [[0, "しない"], [30, "30秒"], [60, "1分"], [120, "2分"], [300, "5分"]] },
  // ---- 開発用(?dev=1 の時だけ表示) ----
  { key: "font", label: "[開発] 数字のフォント", type: "select", dev: true,
    options: FONTS.map((f) => [f[0], f[1]]) },
  { key: "voiceTotal", label: "[開発] 説明の合計の読み方", type: "select", dev: true,
    options: [["none", "読まない"], ["simple", "合計は288"], ["formula", "48たす240は288"]] }
];
const DEFAULT = {
  layout: "auto", flip: false, cam: 40, txt: 0, calcOrder: "1-10",
  autoSpeak: false, beep: true, autoStop: 60,
  font: CONFIG.font, voiceTotal: CONFIG.voice.total
};

// ===== 設定の読み込みと保存 =====
let S = Object.assign({}, DEFAULT);
try {
  Object.assign(S, JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
} catch (e) {}
function saveS() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
}
const $ = (id) => document.getElementById(id);