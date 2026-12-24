// ===== 状態 =====
let cur = null;   // 今のカード(calcの結果)
let tab = 0;      // 0: 解答 / 1: 説明 / 2: 筆算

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
  root.setProperty("--scale", SCALES[S.txt] || 1);
  root.setProperty("--cam", S.cam + "%");
  root.setProperty("--font-num", (FONTS.find((f) => f[0] === S.font) || FONTS[0])[2]);
  fit();
}
addEventListener("resize", applyLayout);

// 文字が箱に収まらない時は、自動で少し小さくする
// 同じグループ(data-group)の箱は、一番小さい縮小率にそろえる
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

// 解答タブ: 問題2行と答え1行(読み込み前は、薄い「？」)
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

// 筆算タブ(左): 簡易表示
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

// 筆算タブ(右): 詳細表示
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

// 説明タブ: まとまりの式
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

// ===== 表示 =====
function showTab() {
  ["pane1", "pane2", "pane3"].forEach((id, i) => $(id).classList.toggle("on", tab === i));
  ["tab1", "tab2", "tab3"].forEach((id, i) => $(id).classList.toggle("on", tab === i));
}

function render() {
  $("hissan3").innerHTML = hissan3(cur);
  $("setsumei").innerHTML = cur ? setsumeiHtml(cur) : "";
  $("hissanS").innerHTML = cur ? hissanSimple(cur) : "";
  $("hissanD").innerHTML = cur ? hissanDetail(cur) : "";
  ["tab2", "tab3", "yomu1", "yomu2"].forEach((id) => { $(id).disabled = !cur; });
  if (!cur) tab = 0;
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
$("tab3").onclick = () => { tab = 2; showTab(); };

// ===== 診断表示(開発用) =====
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
    "\n表示箱 " + size("panes") +
    "\n縮小率 " + fits.join(", ") +
    "\nページ高さ " + de.scrollHeight + " / " + de.clientHeight + "  scrollY=" + scrollY
  );
}

// ===== 設定画面(全画面) =====
function changed() {
  saveS();
  applyLayout();
  render();
}

function buildPanel() {
  const body = $("panelBody");
  body.innerHTML = "";
  SETTING_DEFS.filter((d) => !d.dev || DEV).forEach((d) => {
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
  if (DEV) {
    const pre = document.createElement("pre");
    pre.className = "diag";
    pre.textContent = diagText();
    body.append(pre);
  }
}

$("gear").onclick = () => {
  buildPanel();
  $("panel").hidden = false;
  onPanelOpen();   // ans_camera.js
};
$("close").onclick = () => {
  $("panel").hidden = true;
  onPanelClose();  // ans_camera.js
  if (DEV) {
    $("msg").textContent = diagText().split("\n").slice(3, 5).join(" / ");
  }
};

// ===== 起動時 =====
$("title").textContent = CONFIG.title;
$("credit").textContent = CONFIG.maker + " / " + CONFIG.title + " " + CONFIG.version;
$("tab1").textContent = T.tab1;
$("tab2").textContent = T.tab2;
$("tab3").textContent = T.tab3;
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