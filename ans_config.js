// ===== 開発側で調整する値 =====
const CONFIG = {
  title: "速算カード",        // ヘッダー: 商品タイトル
  maker: "（製作元）",        // フッター: 製作元
  version: "v0.9",            // 版
  range: [11, 19],            // 対象の数(この範囲のカードだけ受け付ける)
  pcWidth: 1000,              // この幅以上は、上下配置に固定する(自動のとき)
  scanMs: 200,                // 読み取りの間隔(ミリ秒)
  rescanMs: 1000,             // QRが映らない状態がこの時間続くと、同じカードを再読み取りできる
  panelCamera: "pause",       // 設定画面と「詳しい計算の説明」を開いた時のカメラ: pause / stop / keep
  font: "sans",               // 数字のフォントの初期値(下のFONTSのid)
  fit: { step: 0.06, min: 0.4, maxSteps: 20 }, // 文字が箱に収まらない時の自動縮小
  beep: { hz: 880, sec: 0.12, gain: 0.1 },
  voice: {
    times: "かける",
    is: "は",
    sep: "。",
    plus: "たす",
    total: "simple"           // 計算手順の合計の読み方: none(読まない) / simple(合計は288) / formula(48たす240は288)
  },
  text: {
    holder: "ここにカメラ映像が出ます",
    tabAns: "解答",
    tabHS: "筆算(簡略版)",
    tabHD: "筆算(詳細版)",
    btnDetail: "詳しい計算の説明",
    close: "閉じる",
    settings: "設定",
    hdrShort: "短く書くと…",   // 詳しい計算の層: 筆算の左の見出し(空にすると消える)
    hdrLong: "詳しく書くと…",  // 詳しい計算の層: 筆算の右の見出し(空にすると消える)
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
    camOn: "QRコード探索中",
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

// ===== 設定画面のタブ(flexは幅の比) =====
const SETTING_TABS = [
  { id: "view", name: "配置/撮影", flex: 2 },
  { id: "text", name: "文字/音声", flex: 2 },
  { id: "info", name: "詳細情報", flex: 1 }
];

// ===== ユーザー設定の定義(tab: 入るタブ、hint: 補足の1行) =====
const SCALES = [1.0, 1.2, 1.4];              // 文字の大きさの段階
const SCALE_NAMES = ["標準", "大", "特大"];
const SETTING_DEFS = [
  { key: "layout", tab: "view", label: "配置", type: "select",
    hint: "画面の向きに合わせるか、固定するか",
    options: [["auto", "自動"], ["v", "上下"], ["h", "左右"]] },
  { key: "flip", tab: "view", label: "カメラ位置を反転(上↔下、左↔右)", type: "check",
    hint: "カメラ枠と答えの欄の並びを、入れ替える" },
  { key: "cam", tab: "view", label: "カメラ枠の大きさ", type: "select",
    hint: "画面に対するカメラ枠の割合",
    options: [[30, "小 (30%)"], [40, "中 (40%)"], [50, "大 (50%)"]] },
  { key: "autoStop", tab: "view", label: "自動停止", type: "select",
    hint: "カードを映さない時間が続くと、カメラを止める",
    options: [[0, "しない"], [30, "30秒"], [60, "1分"], [120, "2分"], [300, "5分"]] },
  { key: "detailOrder", tab: "view", label: "詳細の並び", type: "select",
    hint: "詳しい計算の説明で、上(左)に出す方",
    options: [["steps", "計算手順 → 筆算"], ["hissan", "筆算 → 計算手順"]] },

  { key: "txt", tab: "text", label: "文字の大きさ", type: "step",
    hint: "式と答え、詳しい説明の文字の大きさ" },
  { key: "calcOrder", tab: "text", label: "計算順序", type: "select",
    hint: "筆算、計算手順、読み上げの順序",
    options: [["1-10", "1のまとまり → 10のまとまり"],
              ["10-1", "10のまとまり → 1のまとまり"]] },
  { key: "hissanTab", tab: "text", label: "筆算タブの表示", type: "select",
    hint: "解答欄の[筆算]タブに出す表示",
    options: [["simple", "簡略版"], ["detail", "詳細版"]] },
  { key: "beep", tab: "text", label: "読み取り音", type: "check",
    hint: "カードを読み取った時に、短い音を鳴らす" },
  { key: "autoSpeak", tab: "text", label: "読み取り後に自動で読み上げ", type: "check",
    hint: "読み取った直後に、式と答えを読み上げる" },

  // ---- 開発用(?dev=1 の時だけ表示。詳細情報のタブに出る) ----
  { key: "font", tab: "info", dev: true, label: "[開発] 数字のフォント", type: "select",
    hint: "数字のフォントを、比べる",
    options: FONTS.map((f) => [f[0], f[1]]) },
  { key: "voiceTotal", tab: "info", dev: true, label: "[開発] 計算手順の合計の読み方", type: "select",
    hint: "計算手順の再生で、合計をどう読むか",
    options: [["none", "読まない"], ["simple", "合計は288"], ["formula", "48たす240は288"]] }
];
const DEFAULT = {
  layout: "auto", flip: false, cam: 40, autoStop: 60, detailOrder: "steps",
  txt: 0, calcOrder: "1-10", hissanTab: "simple", beep: true, autoSpeak: false,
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