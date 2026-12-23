// ===== 開発側で調整する値 =====
const CONFIG = {
  title: "速算カード",        // ヘッダー: 商品タイトル
  maker: "（製作元）",        // フッター: 製作元
  version: "v0.6",            // 版
  range: [11, 19],            // 対象の数(この範囲のカードだけ受け付ける)
  pcWidth: 1000,              // この幅以上は、上下配置に固定する(自動のとき)
  scanMs: 200,                // 読み取りの間隔(ミリ秒)
  rescanMs: 1000,             // QRが映らない状態がこの時間続くと、同じカードを再読み取りできる
  panelCamera: "pause",       // 設定画面を開いた時のカメラ: pause / stop / keep
  fit: { step: 0.06, min: 0.5, maxSteps: 15 }, // 文字が箱に収まらない時の自動縮小
  beep: { hz: 880, sec: 0.12, gain: 0.1 },
  voice: { times: "かける", is: "は", sep: "。" }, // 読み上げの言い回し
  text: {
    holder: "ここにカメラ映像が出ます",
    tab1: "解答",
    tab2: "説明",
    tab3: "筆算",
    signMul: "×",
    signEq: "＝",
    signArrow: "→",
    unknown: "？",
    lab1: "1のまとまり",
    lab10: "10のまとまり",
    labAns: "答え",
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
    options: [[0, "しない"], [30, "30秒"], [60, "1分"], [120, "2分"], [300, "5分"]] }
];
const DEFAULT = {
  layout: "auto", flip: false, cam: 40, txt: 0, calcOrder: "1-10",
  autoSpeak: false, beep: true, autoStop: 60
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