/* باطنة — أسئلة النورو : app engine */
(function () {
  "use strict";

  var D = window.NEURO || { topics: [], mcq: [], cases: [] };
  var byId = {}, topicById = {};
  D.mcq.forEach(function (q) { byId[q.i] = q; });
  D.topics.forEach(function (t) { topicById[t.id] = t; });

  var LS_WRONG = "neuro.wrong.v1";
  var LS_LAST = "neuro.last.v1";

  function readJSON(k, dflt) {
    try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? dflt : v; }
    catch (e) { return dflt; }
  }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var wrong = readJSON(LS_WRONG, {});
  function wrongIds() {
    return Object.keys(wrong).filter(function (k) { return byId[k]; });
  }
  function markWrong(id) {
    if (!wrong[id]) { wrong[id] = { ts: Date.now() }; writeJSON(LS_WRONG, wrong); }
  }
  function clearWrong(id) {
    if (wrong[id]) { delete wrong[id]; writeJSON(LS_WRONG, wrong); }
  }

  var view = document.getElementById("view");
  var bar = document.getElementById("bar");
  var prog = document.getElementById("prog");
  var toastEl = document.getElementById("toast");
  var toastT = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }

  /* ---------------- navigation ---------------- */
  var stack = [{ n: "home" }];

  function top() { return stack[stack.length - 1]; }
  function go(route) {
    stack.push(route);
    history.pushState({ d: stack.length }, "");
    render(true);
    window.scrollTo(0, 0);
  }
  function back() {
    if (stack.length > 1) history.back();
  }
  window.addEventListener("popstate", function () {
    if (stack.length > 1) { stack.pop(); render(true); }
  });

  /* edge-swipe back: drag in from either screen edge */
  (function () {
    var sx = 0, sy = 0, tracking = false, edge = 0;
    document.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      var t = e.touches[0], w = window.innerWidth;
      edge = (t.clientX < 26) ? 1 : (t.clientX > w - 26) ? 2 : 0;
      if (!edge) return;
      sx = t.clientX; sy = t.clientY; tracking = true;
    }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      if (!tracking) return;
      var t = e.touches[0];
      var dx = edge === 1 ? t.clientX - sx : sx - t.clientX;
      var dy = Math.abs(t.clientY - sy);
      if (dx > 70 && dy < 60) { tracking = false; back(); }
    }, { passive: true });
    document.addEventListener("touchend", function () { tracking = false; }, { passive: true });
  })();

  /* ---------------- shared bits ---------------- */
  function setBar(title, sub, opts) {
    opts = opts || {};
    var h = "";
    if (opts.back !== false && stack.length > 1) {
      h += '<button class="iconbtn" data-act="back" aria-label="رجوع">&#8592;</button>';
    }
    h += '<div><h1>' + esc(title) + "</h1>" + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + "</div>";
    if (opts.right) h += opts.right;
    bar.innerHTML = h;
  }
  function setProgress(cur, total) {
    if (!total) { prog.hidden = true; return; }
    prog.hidden = false;
    prog.querySelector("i").style.width = Math.round((cur / total) * 100) + "%";
  }

  /* ---------------- screens ---------------- */
  function screenHome() {
    setBar("باطنة", "أسئلة النورو", { back: false });
    setProgress(0, 0);
    var mc = D.mcq.length, cc = D.cases.length, wc = wrongIds().length;
    var h = '<div class="hero fade">'
      + "<h2>ذاكر النورو بالسؤال</h2>"
      + '<p>الأسئلة والحالات من ملفاتك انت.</p></div>';
    h += '<div class="tiles">';
    h += '<button class="tile" data-act="mcq">'
      + '<span class="txt"><span class="t">أسئلة اختيار من متعدد</span>'
      + '<span class="d">٤ اختيارات · الإجابة الصح وليه · نتيجة في الآخر</span></span>'
      + '<span class="count' + (mc ? "" : " zero") + '">' + mc + "</span></button>";
    h += '<button class="tile" data-act="cases">'
      + '<span class="txt"><span class="t">الحالات</span>'
      + '<span class="d">التشخيص · التحاليل · العلاج</span></span>'
      + '<span class="count' + (cc ? "" : " zero") + '">' + cc + "</span></button>";
    h += '<button class="tile' + (wc ? " warn" : "") + '" data-act="wrong">'
      + '<span class="txt"><span class="t">غلطاتي</span>'
      + '<span class="d">كل سؤال غلطت فيه بيتحفظ هنا</span></span>'
      + '<span class="count' + (wc ? "" : " zero") + '">' + wc + "</span></button>";
    h += "</div>";
    h += '<div class="muted" style="margin-top:28px;text-align:center;line-height:2">'
      + "المصدر: محاضرات النورو الثمانية وملف الحالات بتاعك.<br>الأبليكيشن شغال من غير نت بعد أول فتحة.</div>";
    view.innerHTML = h;
  }

  function screenMcqTopics() {
    setBar("أسئلة MCQ", "اختار موضوع أو ابدأ الكل");
    setProgress(0, 0);
    var h = '<button class="tile" data-act="start" data-topic="all" style="margin-top:6px">'
      + '<span class="badge">الكل</span><span class="txt"><span class="t">كل الأسئلة</span>'
      + '<span class="d">' + D.mcq.length + " سؤال بالترتيب</span></span>"
      + '<span class="chev">&#8250;</span></button>';
    h += '<div class="section-title">بالموضوع</div><div class="rows">';
    D.topics.forEach(function (t) {
      var n = D.mcq.filter(function (q) { return q.t === t.id; }).length;
      if (!n) return;
      h += '<button class="row" data-act="start" data-topic="' + t.id + '">'
        + '<span class="rt"><span class="rname">' + esc(t.name) + "</span>"
        + '<span class="rmeta">' + esc(t.ar) + "</span></span>"
        + '<span class="cnt">' + n + "</span></button>";
    });
    h += "</div>";
    view.innerHTML = h;
  }

  var run = null; /* current run state */

  function startRun(ids, mode) {
    if (!ids.length) { toast("مفيش أسئلة هنا"); return; }
    run = { ids: ids, i: 0, picked: null, right: 0, answers: [], mode: mode || "topic" };
    go({ n: "run" });
  }

  function screenRun() {
    var q = byId[run.ids[run.i]];
    var t = topicById[q.t] || { name: q.t, ar: "" };
    var total = run.ids.length;
    setBar("سؤال " + (run.i + 1) + " من " + total, t.name);
    setProgress(run.i + (run.picked === null ? 0 : 1), total);
    var h = '<div class="fade">';
    h += '<div class="qmeta"><span class="tag">' + esc(t.name) + "</span>"
      + (run.mode === "wrong" ? '<span class="tag soft">مراجعة غلطاتي</span>' : "")
      + (run.mode === "all" ? '<span class="tag soft">الكل</span>' : "") + "</div>";
    h += '<p class="qtext en">' + nl2br(q.q) + "</p>";
    h += '<div class="opts">';
    q.o.forEach(function (o, idx) {
      var cls = "opt";
      if (run.picked !== null) {
        if (idx === q.a) cls += " correct";
        else if (idx === run.picked) cls += " wrong";
        else cls += " dim";
      }
      h += '<button class="' + cls + '" data-act="pick" data-idx="' + idx + '"'
        + (run.picked !== null ? " disabled" : "") + ">"
        + '<span class="letter">' + "ABCD".charAt(idx) + "</span>"
        + '<span class="otext">' + esc(o) + "</span></button>";
    });
    h += "</div>";
    if (run.picked !== null) {
      var ok = run.picked === q.a;
      h += '<div class="verdict ' + (ok ? "ok" : "bad") + '">'
        + (ok ? "&#10003; صح" : "&#10007; غلط") + "</div>";
      h += '<div class="why"><span class="wl">ليه؟</span><div class="whytext">' + nl2br(q.w) + "</div></div>";
      h += '<button class="btn" data-act="next">'
        + (run.i + 1 < total ? "السؤال اللي بعده" : "شوف النتيجة") + "</button>";
    }
    h += '<div class="bottompad"></div></div>';
    view.innerHTML = h;
  }

  function pickAnswer(idx) {
    if (run.picked !== null) return;
    var q = byId[run.ids[run.i]];
    run.picked = idx;
    var ok = idx === q.a;
    if (ok) {
      run.right++;
      if (run.mode === "wrong" && wrong[q.i]) {
        clearWrong(q.i);
        toast("اتشال من غلطاتي");
      }
    } else {
      markWrong(q.i);
    }
    run.answers.push({ id: q.i, picked: idx, ok: ok });
    render(false);
  }

  function nextQuestion() {
    if (run.i + 1 < run.ids.length) {
      run.i++;
      run.picked = null;
      render(true);
      window.scrollTo(0, 0);
    } else {
      var total = run.ids.length, right = run.right;
      writeJSON(LS_LAST, { right: right, total: total, ts: Date.now() });
      go({ n: "result", right: right, total: total, wrongIds: run.answers.filter(function (a) { return !a.ok; }).map(function (a) { return a.id; }) });
    }
  }

  function screenResult(route) {
    setBar("النتيجة", null);
    setProgress(1, 1);
    var pct = route.total ? Math.round((route.right / route.total) * 100) : 0;
    var h = '<div class="score fade"><div class="big">' + route.right + " / " + route.total + "</div>"
      + '<div class="lbl">' + pct + "% صح</div></div>";
    if (route.wrongIds.length) {
      h += '<div class="card"><div class="muted" style="margin-bottom:8px">الأسئلة اللي غلطت فيها اتحفظت في غلطاتي:</div><div class="rows">';
      route.wrongIds.forEach(function (id) {
        var q = byId[id], t = topicById[q.t] || { name: "" };
        h += '<div class="row" style="cursor:default"><span class="rt"><span class="rname" style="font-weight:500">'
          + esc(q.q.length > 90 ? q.q.slice(0, 90) + "…" : q.q) + "</span>"
          + '<span class="rmeta">' + esc(t.name) + "</span></span></div>";
      });
      h += "</div></div>";
      h += '<button class="btn soft" data-act="wrong">راجع غلطاتي دلوقتي</button>';
    } else {
      h += '<div class="card"><div style="text-align:center;padding:6px 0">كلهم صح. تمام.</div></div>';
    }
    h += '<button class="btn" data-act="home">رجوع للرئيسية</button>';
    view.innerHTML = h;
  }

  function screenWrong() {
    setBar("غلطاتي", "الأسئلة اللي غلطت فيها");
    setProgress(0, 0);
    var ids = wrongIds();
    if (!ids.length) {
      view.innerHTML = '<div class="empty">لسه مفيش غلطات.<br>أي سؤال تغلط فيه في MCQ هيتحفظ هنا وتقدر تراجعه.</div>';
      return;
    }
    var h = '<button class="btn" data-act="redo">ابدأ مراجعة غلطاتي (' + ids.length + ")</button>";
    h += '<div class="section-title">الأسئلة</div><div class="rows">';
    ids.forEach(function (id) {
      var q = byId[id], t = topicById[q.t] || { name: "" };
      h += '<button class="row" data-act="openwrong" data-id="' + id + '">'
        + '<span class="rt"><span class="rname" style="font-weight:500" dir="auto">'
        + esc(q.q.length > 100 ? q.q.slice(0, 100) + "…" : q.q) + "</span>"
        + '<span class="rmeta">' + esc(t.name) + "</span></span>"
        + '<span class="chev">&#8250;</span></button>';
    });
    h += "</div>";
    h += '<button class="btn ghost" data-act="clearwrong" style="margin-top:18px">امسح غلطاتي كلها</button>';
    view.innerHTML = h;
  }

  function screenWrongItem(route) {
    var q = byId[route.id];
    var t = topicById[q.t] || { name: "" };
    setBar("سؤال من غلطاتي", t.name);
    setProgress(0, 0);
    var h = '<div class="fade"><div class="qmeta"><span class="tag">' + esc(t.name) + "</span></div>";
    h += '<p class="qtext en">' + nl2br(q.q) + "</p><div class=\"opts\">";
    q.o.forEach(function (o, idx) {
      var cls = "opt" + (idx === q.a ? " correct" : " dim");
      h += '<div class="' + cls + '"><span class="letter">' + "ABCD".charAt(idx) + "</span>"
        + '<span class="otext">' + esc(o) + "</span></div>";
    });
    h += "</div>";
    h += '<div class="why"><span class="wl">ليه؟</span><div class="whytext">' + nl2br(q.w) + "</div></div>";
    h += '<button class="btn soft" data-act="removewrong" data-id="' + q.i + '">شيلها من غلطاتي</button>';
    h += "</div>";
    view.innerHTML = h;
  }

  function screenCases() {
    setBar("الحالات", D.cases.length + " حالة");
    setProgress(0, 0);
    var h = '<div class="rows" style="margin-top:8px">';
    D.cases.forEach(function (c) {
      var t = topicById[c.t] || { name: "" };
      h += '<button class="row" data-act="opencase" data-id="' + c.i + '">'
        + '<span class="rt"><span class="rname">' + esc(c.title) + "</span>"
        + '<span class="rmeta">' + esc(c.sub || t.name) + " · " + c.asks.length + " أسئلة</span></span>"
        + '<span class="chev">&#8250;</span></button>';
    });
    h += "</div>";
    view.innerHTML = h;
  }

  var caseShown = 0;
  function screenCase(route) {
    var c = D.cases.filter(function (x) { return x.i === route.id; })[0];
    var t = topicById[c.t] || { name: "" };
    var parts = /^(Case [^-]+?)\s*-\s*(.*)$/.exec(c.title);
    var head = parts ? parts[1] : c.title, rest = parts ? parts[2] : "";
    setBar(head, t.name);
    setProgress(0, 0);
    caseShown = 0;
    var h = '<div class="fade"><div class="qmeta"><span class="tag">' + esc(t.name) + "</span></div>";
    if (rest) h += '<div class="caseh">' + esc(rest) + "</div>";
    h += '<div class="card"><div class="stem">' + nl2br(c.stem) + "</div></div>";
    h += '<div class="section-title">الأسئلة</div><div id="asks"></div></div>';
    view.innerHTML = h;
    renderAsks(c);
  }

  function renderAsks(c) {
    var box = document.getElementById("asks");
    if (!box) return;
    var h = "";
    for (var k = 0; k <= Math.min(caseShown, c.asks.length - 1); k++) {
      var a = c.asks[k];
      var open = k < caseShown;
      h += '<div class="card ask" style="padding:16px 18px"><div class="askhead">'
        + '<span class="num">' + (k + 1) + "</span>"
        + '<span class="askq en">' + nl2br(a.q) + "</span></div>";
      if (open) {
        h += '<div class="ansbox">' + nl2br(a.a) + "</div>";
        if (a.note) h += '<div class="note">' + nl2br(a.note) + "</div>";
      } else {
        h += '<button class="reveal" data-act="reveal">اعرض الإجابة</button>';
      }
      h += "</div>";
    }
    box.innerHTML = h;
  }

  /* ---------------- render ---------------- */
  function render(scroll) {
    var r = top();
    switch (r.n) {
      case "home": screenHome(); break;
      case "mcq": screenMcqTopics(); break;
      case "run": screenRun(); break;
      case "result": screenResult(r); break;
      case "wrong": screenWrong(); break;
      case "wrongItem": screenWrongItem(r); break;
      case "cases": screenCases(); break;
      case "case": screenCase(r); break;
      default: screenHome();
    }
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]");
    if (!el) return;
    var act = el.getAttribute("data-act");
    if (act === "back") { back(); return; }
    if (act === "mcq") { go({ n: "mcq" }); return; }
    if (act === "cases") { go({ n: "cases" }); return; }
    if (act === "wrong") { go({ n: "wrong" }); return; }
    if (act === "home") { stack = [{ n: "home" }]; history.pushState({ d: 1 }, ""); render(true); window.scrollTo(0, 0); return; }
    if (act === "start") {
      var tp = el.getAttribute("data-topic");
      var ids = D.mcq.filter(function (q) { return tp === "all" || q.t === tp; }).map(function (q) { return q.i; });
      startRun(ids, tp === "all" ? "all" : "topic");
      return;
    }
    if (act === "pick") { pickAnswer(parseInt(el.getAttribute("data-idx"), 10)); return; }
    if (act === "next") { nextQuestion(); return; }
    if (act === "redo") { startRun(wrongIds(), "wrong"); return; }
    if (act === "openwrong") { go({ n: "wrongItem", id: el.getAttribute("data-id") }); return; }
    if (act === "removewrong") {
      clearWrong(el.getAttribute("data-id"));
      toast("اتشالت من غلطاتي");
      back();
      return;
    }
    if (act === "clearwrong") {
      if (window.confirm("تمسح كل غلطاتي؟")) {
        wrong = {}; writeJSON(LS_WRONG, wrong); render(true); toast("اتمسحت");
      }
      return;
    }
    if (act === "opencase") { go({ n: "case", id: el.getAttribute("data-id") }); return; }
    if (act === "reveal") { caseShown++; renderAsks(D.cases.filter(function (x) { return x.i === top().id; })[0]); return; }
  });

  /* first paint + service worker */
  history.replaceState({ d: 1 }, "");
  render(true);
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
