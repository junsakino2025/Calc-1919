// ===== 状態 =====
let cur = null;                    // 今のカード(calcの結果)
let tab = 0;                       // 解答欄のタブ: 0=解答 / 1=筆算
let ptab = SETTING_TABS[0].id;     // 設定画面で開いているタブ

// ===== 配置 =====
function devValue(d) {
  return S.dev[d.key] !== undefined ? S.dev[d.key] : d.def;
}

function applyLayout() {
  const w = innerWidth;
  const h = innerHeight;
  let horizontal;
  if (S.layout === "h") horizontal = true;
  else if (S.layout === "v") horizontal = false;
  else horizontal = w > h && w < CONFIG.pcWidth;
  document.body.classList.toggle("h", horizontal);
  document.body.classList.toggle("flip", S.flip);
  document.body.classList.toggle("dh", S.detailOrder === "hissan");
  const root = document.documentElement.style;
  root.setProperty("--scale", SCALES[S.txt] || 1);
  root.setProperty("--cam", S.cam + "%");
  root.setProperty("--font-num", (FONTS.find((f) => f[0] === S.font) || FONTS[0])[2]);
  DEV_ADJUST.forEach((d) => {
    const v = devValue(d);
    root.setProperty(d.v, d.css ? d.css(v) : String(v) + (d.unit || ""));
  });
  fit();
}
addEventListener("resize", applyLayout);

// 文字が箱に収まらない時は、自動で少し小さくする
// 同じグループ(data-group)の箱は、一番小さい縮小率にそろえる
// 表示されていない箱(閉じている層の中)は、開いた時に測る
function fitOne(el) {
  const w = el.firstElementChild;
  let f = 1;
  el.style.setProperty("--fit", f);
  for (let i = 0; i < CONFIG.fit.maxSteps; i++) {
    const over = w.scrollWidth > el.clientWidth + 1 || w.offsetHeight > el.clientHeight + 1;
    if (!over) break;
    f = Math.max(CONFIG.fit.min, f - CONFIG.fit.step);
    el.style.setProperty("--fit", f);
    if (f <= CONFIG.fit.min) break;
  }
  return f;
}
function fit() {
  const groups = {};
  document.querySelectorAll(".fz").forEach((el) => {
    if (!el.clientWidth) return;
    const g = el.dataset.group || "x";
    (groups[g] = groups[g] || []).push(el);
  });
  Object.keys(groups).forEach((g) => {
    const els = groups[g];
    const f = Math.min.apply(null, els.map(fitOne));
    els.forEach((el) => el.style.setProperty("--fit", f));
  });
}

// ===== 筆算の部品(桁ごとのマス目) =====
// 1行 = 記号 / 百 / 十 / 一 の4マス
function cl(text, cls) {
  return '<span class="c' + (cls ? " " + cls : "") + '">' + text + "</span>";
}
function row(sign, h, t, o, cls) {
  return cl(sign, cls) + cl(h, cls) + cl(t, cls) + cl(o, cls);
}
function line() {
  return '<span class="ln"></span>';
}

// 解答: 問題2行と答え1行(読み込み前は、薄い「？」)
function hissan3(c) {
  const ph = !c;
  const f = ph ? "faint" : "";
  const q = T.unknown;
  const d = (n, p) => (ph ? q : digit(n, p));
  return (
    row("", "", d(c && c.a, 1), d(c && c.a, 0), f) +
    row(T.signMul, "", d(c && c.b, 1), d(c && c.b, 0), f) +
    line() +
    row(T.signEq, d(c && c.ans, 2), d(c && c.ans, 1), d(c && c.ans, 0), f)
  );
}

// 筆算: 簡易表示(簡略版)
function hissanSimple(c) {
  const r1 =
    cl("") + cl("") + cl(digit(c.ichi, 1), "carry faint") + cl(digit(c.ichi, 0));
  const r10 = row("", digit(c.juu10, 1), digit(c.juu10, 0), "", "faint");
  const mid = S.calcOrder === "10-1" ? r10 + r1 : r1 + r10;
  return (
    row("", "", digit(c.a, 1), digit(c.a, 0)) +
    row(T.signMul, "", digit(c.b, 1), digit(c.b, 0)) +
    line() +
    mid +
    line() +
    row(T.signArrow, digit(c.ans, 2), digit(c.ans, 1), digit(c.ans, 0))
  );
}

// 筆算: 詳細表示(詳細版)
function hissanDetail(c) {
  const r1 = row("", "", digit(c.ichi, 1), digit(c.ichi, 0));
  const r10 = row("", digit(c.juu, 2), digit(c.juu, 1), digit(c.juu, 0));
  const mid = S.calcOrder === "10-1" ? r10 + r1 : r1 + r10;
  return (
    row("", "", digit(c.a, 1), digit(c.a, 0)) +
    row(T.signMul, "", digit(c.b, 1), digit(c.b, 0)) +
    line() +
    mid +
    line() +
    row(T.signEq, digit(c.ans, 2), digit(c.ans, 1), digit(c.ans, 0))
  );
}

// 計算手順: まとまりの式
function block(title, formula) {
  return '<div class="blk"><div class="t">' + title + '</div><div class="f">' + formula + "</div></div>";
}
function setsumeiHtml(c) {
  const b1 = block(T.lab1, c.x + T.signMul + c.y + T.signEq + c.ichi);
  const b10 = block(
    T.lab10,
    "(10+" + c.x + "+" + c.y + ")" + T.signMul + "10" + T.signEq + c.juu
  );
  const first10 = S.calcOrder === "10-1";
  const parts = first10 ? [c.juu, c.ichi] : [c.ichi, c.juu];
  const total = block(T.labTotal, parts[0] + "+" + parts[1] + T.signEq + c.ans);
  return (first10 ? b10 + b1 : b1 + b10) + total;
}

// ===== 音声 =====
function answerVoice() {
  const v = CONFIG.voice;
  return cur.a + v.times + cur.b + v.is + cur.ans;
}
// 読む順番は、表示と同じ「計算順序」の設定に従う
function setsumeiVoice() {
  const v = CONFIG.voice;
  const first10 = S.calcOrder === "10-1";
  const p1 = T.lab1 + v.is + cur.ichi;
  const p10 = T.lab10 + v.is + cur.juu;
  const parts = first10 ? [p10, p1] : [p1, p10];
  if (S.voiceTotal === "simple") {
    parts.push(T.labTotal + v.is + cur.ans);
  } else if (S.voiceTotal === "formula") {
    const n = first10 ? [cur.juu, cur.ichi] : [cur.ichi, cur.juu];
    parts.push(n[0] + v.plus + n[1] + v.is + cur.ans);
  }
  return parts.join(v.sep) + v.sep;
}
function speak(text) {
  if (!cur) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  speechSynthesis.speak(u);
}
function speakAnswer() {
  if (cur) speak(answerVoice());
}
$("yomu1").onclick = speakAnswer;
$("yomu2").onclick = () => { if (cur) speak(setsumeiVoice()); };

// 自動音声のスイッチ(設定画面の「自動読み上げ」と連動)
function updateSwc() {
  $("swcOff").classList.toggle("on", !S.autoSpeak);
  $("swcOn").classList.toggle("on", !!S.autoSpeak);
}
$("swcOff").onclick = () => { S.autoSpeak = false; saveS(); updateSwc(); };
$("swcOn").onclick = () => { S.autoSpeak = true; saveS(); updateSwc(); };

// ===== 表示 =====
function showTab() {
  $("pane1").classList.toggle("on", tab === 0);
  $("pane2").classList.toggle("on", tab === 1);
  $("tab1").classList.toggle("on", tab === 0);
  $("tab2").classList.toggle("on", tab === 1);
}

function render() {
  const detail = S.hissanTab === "detail";
  $("hissan3").innerHTML = hissan3(cur);
  $("hissanTab").innerHTML = cur ? (detail ? hissanDetail(cur) : hissanSimple(cur)) : "";
  $("tab2").textContent = detail ? T.tabHD : T.tabHS;
  $("setsumei").innerHTML = cur ? setsumeiHtml(cur) : "";
  $("hissanS").innerHTML = cur ? hissanSimple(cur) : "";
  $("hissanD").innerHTML = cur ? hissanDetail(cur) : "";
  ["tab2", "btnDetail", "yomu1", "yomu2"].forEach((id) => { $(id).disabled = !cur; });
  if (!cur) tab = 0;
  updateSwc();
  showTab();
  fit();
}

function setCard(a, b) {
  cur = calc(a, b);
  tab = 0; // 読み取り直後は、必ず「解答」のタブ
  render();
}

$("tab1").onclick = () => { tab = 0; showTab(); };
$("tab2").onclick = () => { tab = 1; showTab(); };

// ===== 計算手順(手前に出る層) =====
function openDetail() {
  if (!cur) return;
  $("detail").hidden = false;
  onPanelOpen();   // ans_camera.js(カメラを一時停止)
  fit();
  requestAnimationFrame(fit);
}
function closeDetail() {
  $("detail").hidden = true;
  onPanelClose();  // ans_camera.js(カメラを再開)
}
$("btnDetail").onclick = openDetail;
$("detailClose").onclick = closeDetail;
$("detailClose2").onclick = closeDetail;

// ===== 診断表示と、決めた値の一覧(開発用) =====
function diagText() {
  const size = (id) => $(id).clientWidth + "x" + $(id).clientHeight;
  const fits = Array.prototype.map.call(
    document.querySelectorAll(".fz"),
    (e) => (e.dataset.group || "?") + "=" + Number(e.style.getPropertyValue("--fit") || 1).toFixed(2)
  );
  const de = document.documentElement;
  return (
    "画面 " + innerWidth + "x" + innerHeight +
    "\nアプリ " + size("app") +
    "\n解答の欄 " + size("ansBox") +
    "\n縮小率 " + fits.join(", ") +
    "\nページ高さ " + de.scrollHeight + " / " + de.clientHeight + "  scrollY=" + scrollY
  );
}
function devValuesText() {
  return DEV_ADJUST.map((d) => d.v + ": " + devValue(d) + (d.unit || "")).join("\n");
}

// ===== 設定画面(全画面、タブ付き) =====
function changed() {
  saveS();
  applyLayout();
  render();
}

function addHint(parent, text) {
  if (!text) return;
  const h = document.createElement("div");
  h.className = "hint";
  h.textContent = text;
  parent.append(h);
}

// 通常の設定項目の1行
function makeRow(d) {
  const row = document.createElement("div");
  row.className = "row";
  if (d.type === "check") {
    const lab = document.createElement("label");
    lab.className = "chk";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = S[d.key];
    cb.onchange = () => { S[d.key] = cb.checked; changed(); };
    lab.append(cb, document.createTextNode(d.label));
    row.append(lab);
    addHint(row, d.hint);
    return row;
  }
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = d.label;
  row.append(name);
  addHint(row, d.hint);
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
      changed();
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
      label.textContent = "●".repeat(n) + "○".repeat(SCALES.length - n) +
        "  " + n + "/" + SCALES.length + " " + (SCALE_NAMES[n - 1] || "");
    };
    minus.onclick = () => {
      if (S[d.key] > 0) { S[d.key]--; show(); changed(); }
    };
    plus.onclick = () => {
      if (S[d.key] < SCALES.length - 1) { S[d.key]++; show(); changed(); }
    };
    show();
    box.append(minus, label, plus);
    row.append(box);
  }
  return row;
}

// 開発用の調整の1行(「－」「＋」で数値を変える)
function devRow(d) {
  const row = document.createElement("div");
  row.className = "row";
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = d.label;
  row.append(name);
  addHint(row, d.v + " / 初期値 " + d.def + (d.unit || ""));
  const box = document.createElement("div");
  box.className = "step";
  const minus = document.createElement("button");
  minus.textContent = "－";
  const val = document.createElement("span");
  const plus = document.createElement("button");
  plus.textContent = "＋";
  const show = () => { val.textContent = devValue(d) + (d.unit || ""); };
  const set = (v) => {
    S.dev[d.key] = Math.min(d.max, Math.max(d.min, Math.round(v * 100) / 100));
    show();
    changed();
  };
  minus.onclick = () => set(devValue(d) - d.step);
  plus.onclick = () => set(devValue(d) + d.step);
  show();
  box.append(minus, val, plus);
  row.append(box);
  return row;
}

function buildPanel() {
  // タブ(幅の比は SETTING_TABS の flex)
  const tabs = $("panelTabs");
  tabs.innerHTML = "";
  SETTING_TABS.forEach((t) => {
    const b = document.createElement("button");
    b.className = "ptab" + (t.id === ptab ? " on" : "");
    b.style.flex = String(t.flex);
    b.textContent = t.name;
    b.onclick = () => { ptab = t.id; buildPanel(); };
    tabs.append(b);
  });

  // 中身
  const body = $("panelBody");
  body.innerHTML = "";
  SETTING_DEFS.filter((d) => d.tab === ptab && !d.dev).forEach((d) => body.append(makeRow(d)));

  // 詳細情報のタブ: 版、初期化、開発用の調整
  if (ptab === "info") {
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

    const sec = document.createElement("div");
    sec.className = "sec";
    sec.textContent = "開発用の調整(完成時に削除)";
    body.append(sec);
    SETTING_DEFS.filter((d) => d.dev).forEach((d) => body.append(makeRow(d)));
    DEV_ADJUST.forEach((d) => body.append(devRow(d)));

    const devReset = document.createElement("button");
    devReset.textContent = "開発用を初期値に戻す";
    devReset.onclick = () => { S.dev = {}; changed(); buildPanel(); };
    body.append(devReset);

    const t1 = document.createElement("div");
    t1.className = "sec";
    t1.textContent = "今の値(CSSに反映する値)";
    const pre1 = document.createElement("pre");
    pre1.className = "diag";
    pre1.textContent = devValuesText();
    const t2 = document.createElement("div");
    t2.className = "sec";
    t2.textContent = "診断";
    const pre2 = document.createElement("pre");
    pre2.className = "diag";
    pre2.textContent = diagText();
    body.append(t1, pre1, t2, pre2);
  }
}

function openPanel() {
  buildPanel();
  $("panel").hidden = false;
  onPanelOpen();   // ans_camera.js
}
function closePanel() {
  $("panel").hidden = true;
  onPanelClose();  // ans_camera.js
}
$("gear").onclick = openPanel;
$("close").onclick = closePanel;
$("close2").onclick = closePanel;

// ===== 起動時 =====
$("title").textContent = CONFIG.title;
$("credit").textContent = CONFIG.maker + " / " + CONFIG.title + " " + CONFIG.version;
$("tab1").textContent = T.tabAns;
$("btnDetail").textContent = T.btnDetail;
$("swcCap").textContent = T.autoVoice;
$("swcOff").textContent = T.swcOff;
$("swcOn").textContent = T.swcOn;
["detailClose", "detailClose2", "close", "close2"].forEach((id) => { $(id).textContent = T.close; });
$("panelTitle").textContent = T.settings;
$("hdrS").textContent = T.hdrShort;
$("hdrD").textContent = T.hdrLong;
$("yomu1").title = T.read;
$("yomu2").title = T.read;

const p = new URLSearchParams(location.search);
if (p.has("a") && p.has("b")) {
  const a = Number(p.get("a"));
  const b = Number(p.get("b"));
  if (inRange(a) && inRange(b)) setCard(a, b);
}
applyLayout();
render();
addEventListener("load", fit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);