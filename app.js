/* Batna — Internal Medicine : app engine */
(function () {
  "use strict";

  var D = window.NEURO || { topics: [], mcq: [], cases: [] };
  if (window.NEURO2) {
    var E = window.NEURO2;
    D.topics = D.topics.concat(E.topics || []);
    D.mcq = D.mcq.concat(E.mcq || []);
    D.cases = D.cases.concat(E.cases || []);
  }
  if (window.NEURO3) {
    var E3 = window.NEURO3;
    D.topics = D.topics.concat(E3.topics || []);
    D.mcq = D.mcq.concat(E3.mcq || []);
    D.cases = D.cases.concat(E3.cases || []);
  }
  if (window.NEURO4) {
    var E4 = window.NEURO4;
    D.topics = D.topics.concat(E4.topics || []);
    D.mcq = D.mcq.concat(E4.mcq || []);
    D.cases = D.cases.concat(E4.cases || []);
  }
  if (window.ECGCASES) { D.cases = D.cases.concat(window.ECGCASES); }
  var ESSAYS = window.ESSAYS || [];
  var EXAM = (window.NEURO2 && window.NEURO2.exam) || [];
  var EXAMTOPICS = (window.NEURO2 && window.NEURO2.examTopics) || [];
  var byId = {}, topicById = {};
  D.mcq.forEach(function (q) { byId[q.i] = q; });
  D.topics.forEach(function (t) { topicById[t.id] = t; });
  EXAM.forEach(function (q) { byId[q.i] = q; });
  EXAMTOPICS.forEach(function (t) { topicById[t.id] = t; });

  var BRANCH = { neuro: "Neuro", physical: "Physical", geriatric: "Geriatric", git: "GIT", hep: "Hepatology", card: "Cardiology", pulm: "Pulmonology", neph: "Nephrology", endo: "Endocrinology", imm: "Immunology", andro: "Andrology", hema: "Hematology", rheum: "Rheumatology" };
  function topicBranch(t) { return t.b || "neuro"; }
  function branchOf(c) { return c.b || "neuro"; }

  var LS_WRONG = "neuro.wrong.v1";
  var LS_LAST = "neuro.last.v1";

  function readJSON(k, dflt) {
    try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? dflt : v; }
    catch (e) { return dflt; }
  }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var LS_SEEN = "neuro.caseseen.v1";
  var LS_CURRENT = "neuro.casecurrent.v1";
  var caseSeen = readJSON(LS_SEEN, {});
  var caseCurrent = readJSON(LS_CURRENT, {});

  var wrong = readJSON(LS_WRONG, {});
  function wrongIds() { return Object.keys(wrong).filter(function (k) { return byId[k]; }); }
  function markWrong(id) { if (!wrong[id]) { wrong[id] = { ts: Date.now() }; writeJSON(LS_WRONG, wrong); } }
  function clearWrong(id) { if (wrong[id]) { delete wrong[id]; writeJSON(LS_WRONG, wrong); } }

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

  /* a "Hook: ..." line is shown as its own highlighted line, never as a numbered point */
  function splitHook(t) {
    t = String(t == null ? "" : t);
    if (/^Hook:/.test(t)) {
      var i = t.indexOf("\n");
      if (i < 0) return { hook: t.slice(5).trim(), rest: "" };
      return { hook: t.slice(5, i).trim(), rest: t.slice(i + 1) };
    }
    return { hook: "", rest: t };
  }
  function hookLine(h) {
    return h ? '<div class="hookline"><span class="hk">Hook</span>' + esc(h) + "</div>" : "";
  }

  /* display order for a question's options: a fresh shuffle every attempt */
  function shuffledOrder(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var t = a[j]; a[j] = a[k]; a[k] = t;
    }
    return a;
  }

  /* ---------------- navigation ---------------- */
  var stack = [{ n: "home" }];
  function top() { return stack[stack.length - 1]; }
  function go(route) {
    stack.push(route);
    history.pushState({ d: stack.length }, "");
    render(true);
    window.scrollTo(0, 0);
  }
  function back() { if (stack.length > 1) history.back(); }
  window.addEventListener("popstate", function () {
    if (stack.length > 1) { stack.pop(); render(true); }
  });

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
      h += '<button class="iconbtn" data-act="back" aria-label="Back">&#8592;</button>';
    }
    h += '<div><h1>' + esc(title) + "</h1>" + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + "</div>";
    bar.innerHTML = h;
  }
  function setProgress(cur, total) {
    if (!total) { prog.hidden = true; return; }
    prog.hidden = false;
    prog.querySelector("i").style.width = Math.round((cur / total) * 100) + "%";
  }

  /* ---------------- screens ---------------- */
  function screenHome() {
    setBar("Batna", "Internal medicine", { back: false });
    setProgress(0, 0);
    var mc = D.mcq.length, cc = D.cases.length, wc = wrongIds().length;
    var h = '<div class="hero fade"><h2>Revise by question</h2>'
      + "<p>Built from your own lecture files and case set.</p></div>";
    h += '<div class="tiles">';
    h += '<button class="tile" data-act="mcq">'
      + '<span class="txt"><span class="t">Multiple choice</span>'
      + '<span class="d">4 options · right answer and why · score at the end</span></span>'
      + '<span class="count' + (mc ? "" : " zero") + '">' + mc + "</span></button>";
    h += '<button class="tile" data-act="branches">'
      + '<span class="txt"><span class="t">Cases</span>'
      + '<span class="d">Diagnosis · investigations · treatment</span></span>'
      + '<span class="count' + (cc ? "" : " zero") + '">' + cc + "</span></button>";
    var ec = EXAM.length;
    h += '<button class="tile" data-act="exam">'
      + '<span class="txt"><span class="t">Past exam questions</span>'
      + '<span class="d">Real exam questions by specialty · answer and explanation</span></span>'
      + '<span class="count' + (ec ? "" : " zero") + '">' + ec + "</span></button>";
    var escn = ESSAYS.length;
    h += '<button class="tile" data-act="essay">'
      + '<span class="txt"><span class="t">Short essay questions</span>'
      + '<span class="d">Question, then the model answer as numbered points</span></span>'
      + '<span class="count' + (escn ? "" : " zero") + '">' + escn + "</span></button>";
    h += '<button class="tile' + (wc ? " warn" : "") + '" data-act="wrong">'
      + '<span class="txt"><span class="t">My mistakes</span>'
      + '<span class="d">Every question you get wrong is kept here</span></span>'
      + '<span class="count' + (wc ? "" : " zero") + '">' + wc + "</span></button>";
    h += "</div>";
    h += '<div class="muted" style="margin-top:28px;text-align:center;line-height:2">'
      + "Sources: your own files for every branch, the neuro lectures and case file, the physical medicine topics and questions, the geriatric topics with the short essay and capsule, the GIT topic list with the GIT capsule and case file, the hepatology capsule with its case file, and your past-exam question files.<br>Works offline after the first open.</div>";
    view.innerHTML = h;
  }

  function mcqBranches() {
    var seen = {}, out = [];
    D.topics.forEach(function (t) {
      var b = topicBranch(t);
      if (!seen[b]) { seen[b] = { id: b, name: BRANCH[b] || b, n: 0 }; out.push(seen[b]); }
      seen[b].n += D.mcq.filter(function (q) { return q.t === t.id; }).length;
    });
    return out;
  }

  function screenMcqBranches() {
    setBar("Multiple choice", "Pick a branch");
    setProgress(0, 0);
    var h = '<div class="rows" style="margin-top:8px">';
    mcqBranches().forEach(function (b) {
      if (!b.n) return;
      h += '<button class="row" data-act="mcqbranch" data-branch="' + b.id + '">'
        + '<span class="rt"><span class="rname">' + esc(b.name) + "</span>"
        + '<span class="rmeta">' + b.n + " questions</span></span>"
        + '<span class="chev">&#8250;</span></button>';
    });
    h += "</div>";
    view.innerHTML = h;
  }

  function screenMcqTopics(route) {
    var branch = route.branch || "neuro";
    var topics = D.topics.filter(function (t) { return topicBranch(t) === branch; });
    var total = D.mcq.filter(function (q) {
      return topics.some(function (t) { return t.id === q.t; });
    }).length;
    setBar(BRANCH[branch] || "Multiple choice", "Pick a topic or take them all");
    setProgress(0, 0);
    var h = '<button class="tile" data-act="start" data-topic="all" data-branch="' + branch + '" style="margin-top:6px">'
      + '<span class="txt"><span class="t">All questions</span>'
      + '<span class="d">' + total + " questions in order</span></span>"
      + '<span class="chev">&#8250;</span></button>';
    if (branch === "card") {
      var ecgn = D.cases.filter(function (c) { return branchOf(c) === "card"; }).length;
      if (ecgn) {
        h += '<div class="section-title">ECG</div><div class="rows">';
        h += '<button class="row" data-act="ecgstart" data-branch="card">'
          + '<span class="rt"><span class="rname">ECG cases</span>'
          + '<span class="rmeta">Read the strip, then answer</span></span>'
          + '<span class="cnt">' + ecgn + "</span></button></div>";
      }
    }
    h += '<div class="section-title">By topic</div><div class="rows">';
    topics.forEach(function (t) {
      var n = D.mcq.filter(function (q) { return q.t === t.id; }).length;
      if (!n) return;
      h += '<button class="row" data-act="start" data-topic="' + t.id + '">'
        + '<span class="rt"><span class="rname">' + esc(t.name) + "</span></span>"
        + '<span class="cnt">' + n + "</span></button>";
    });
    h += "</div>";
    view.innerHTML = h;
  }

  function screenExam() {
    setBar("Past exam questions", "Pick a specialty");
    setProgress(0, 0);
    var h = '<button class="tile" data-act="examstart" data-exam="all" style="margin-top:6px">'
      + '<span class="txt"><span class="t">All questions</span>'
      + '<span class="d">' + EXAM.length + " questions in order</span></span>"
      + '<span class="chev">&#8250;</span></button>';
    h += '<div class="section-title">By specialty</div><div class="rows">';
    EXAMTOPICS.forEach(function (t) {
      var n = EXAM.filter(function (q) { return q.t === t.id; }).length;
      if (!n) return;
      h += '<button class="row" data-act="examstart" data-exam="' + t.id + '">'
        + '<span class="rt"><span class="rname">' + esc(t.name) + "</span></span>"
        + '<span class="cnt">' + n + "</span></button>";
    });
    h += "</div>";
    view.innerHTML = h;
  }

  var run = null;

  function startRun(ids, mode) {
    if (!ids.length) { toast("Nothing here yet"); return; }
    var order = {}, correctAt = {};
    ids.forEach(function (id) {
      var q = byId[id];
      var p = shuffledOrder(q.o.length);
      order[id] = p;
      correctAt[id] = p.indexOf(q.a);
    });
    run = { ids: ids, i: 0, picked: null, right: 0, answers: [], mode: mode || "topic", order: order, correctAt: correctAt };
    go({ n: "run" });
  }

  function screenRun() {
    var q = byId[run.ids[run.i]];
    var t = topicById[q.t] || { name: q.t };
    var total = run.ids.length;
    setBar("Question " + (run.i + 1) + " of " + total, t.name);
    setProgress(run.i + (run.picked === null ? 0 : 1), total);
    var h = '<div class="fade">';
    h += '<div class="qmeta"><span class="tag">' + esc(t.name) + "</span>"
      + (run.mode === "wrong" ? '<span class="tag soft">Reviewing mistakes</span>' : "")
      + (run.mode === "all" ? '<span class="tag soft">All</span>' : "") + "</div>";
    h += '<p class="qtext en">' + nl2br(q.q) + "</p>";
    var order = run.order[q.i], correctAt = run.correctAt[q.i];
    h += '<div class="opts">';
    order.forEach(function (origIdx, pos) {
      var cls = "opt";
      if (run.picked !== null) {
        if (pos === correctAt) cls += " correct";
        else if (pos === run.picked) cls += " wrong";
        else cls += " dim";
      }
      h += '<button class="' + cls + '" data-act="pick" data-idx="' + pos + '"'
        + (run.picked !== null ? " disabled" : "") + ">"
        + '<span class="letter">' + "ABCD".charAt(pos) + "</span>"
        + '<span class="otext">' + esc(q.o[origIdx]) + "</span></button>";
    });
    h += "</div>";
    if (run.picked !== null) {
      var ok = run.picked === correctAt;
      h += '<div class="verdict ' + (ok ? "ok" : "bad") + '">'
        + (ok ? "&#10003; Correct" : "&#10007; Wrong") + "</div>";
      h += '<div class="why"><span class="wl">Why</span><div class="whytext">' + nl2br(q.w) + "</div></div>";
      h += '<button class="btn" data-act="next">'
        + (run.i + 1 < total ? "Next question" : "See score") + "</button>";
    }
    h += '<div class="bottompad"></div></div>';
    view.innerHTML = h;
  }

  function pickAnswer(idx) {
    if (run.picked !== null) return;
    var q = byId[run.ids[run.i]];
    run.picked = idx;
    var ok = idx === run.correctAt[q.i];
    if (ok) {
      run.right++;
      if (run.mode === "wrong" && wrong[q.i]) { clearWrong(q.i); toast("Removed from your mistakes"); }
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
      var firstId = run.ids[0];
      go({ n: "result", right: right, total: total, mode: run.mode,
        topic: run.mode === "topic" ? byId[firstId].t : null,
        wrongIds: run.answers.filter(function (a) { return !a.ok; }).map(function (a) { return a.id; }) });
    }
  }

  function branchTopicIds(branch) {
    return D.topics.filter(function (t) { return topicBranch(t) === branch; })
      .map(function (t) { return t.id; })
      .filter(function (id) { return D.mcq.some(function (q) { return q.t === id; }); });
  }

  function screenResult(route) {
    setBar("Score");
    setProgress(1, 1);
    var pct = route.total ? Math.round((route.right / route.total) * 100) : 0;
    var topicRun = route.mode === "topic" && route.topic && topicById[route.topic];
    var h = "";
    var nextTopicId = null, wrapToFirst = false, branchName = "";
    if (topicRun) {
      var br = topicBranch(topicById[route.topic]);
      branchName = BRANCH[br] || "";
      var order = branchTopicIds(br), at = order.indexOf(route.topic);
      if (at >= 0 && at + 1 < order.length) nextTopicId = order[at + 1];
      else if (at >= 0 && order.length > 1) { nextTopicId = order[0]; wrapToFirst = true; }
      h += '<div class="card fade"><div class="stem">You have finished ' + esc(topicById[route.topic].name) + ".</div>"
        + '<div class="sub" style="margin-top:6px">' + route.total + " questions · score " + route.right + " / " + route.total + " (" + pct + "%)</div></div>";
    }
    h += '<div class="score fade"><div class="big">' + route.right + " / " + route.total + "</div>"
      + '<div class="lbl">' + pct + "% correct</div></div>";
    if (route.wrongIds.length) {
      h += '<div class="card"><div class="muted" style="margin-bottom:8px">These went into My mistakes:</div><div class="rows">';
      route.wrongIds.forEach(function (id) {
        var q = byId[id], t = topicById[q.t] || { name: "" };
        h += '<div class="row" style="cursor:default"><span class="rt"><span class="rname" style="font-weight:500">'
          + esc(q.q.length > 90 ? q.q.slice(0, 90) + "..." : q.q) + "</span>"
          + '<span class="rmeta">' + esc(t.name) + "</span></span></div>";
      });
      h += "</div></div>";
      h += '<button class="btn soft" data-act="wrong">Review my mistakes</button>';
    } else {
      h += '<div class="card"><div style="text-align:center;padding:6px 0">All correct.</div></div>';
    }
    if (topicRun) {
      if (nextTopicId && !wrapToFirst) {
        h += '<button class="btn" data-act="nexttopic" data-topic="' + nextTopicId + '">Next topic: '
          + esc(topicById[nextTopicId].name) + "</button>";
      } else if (nextTopicId && wrapToFirst) {
        h += '<div class="card"><div class="muted">That was the last topic in ' + esc(branchName)
          + ". You have been through every topic in this branch.</div></div>"
          + '<button class="btn" data-act="nexttopic" data-topic="' + nextTopicId + '">Start again from '
          + esc(topicById[nextTopicId].name) + "</button>";
      }
    }
    h += '<button class="btn' + (topicRun ? " ghost" : "") + '" data-act="home">Back to home</button>';
    view.innerHTML = h;
  }

  function screenWrong() {
    setBar("My mistakes", "Questions you got wrong");
    setProgress(0, 0);
    var ids = wrongIds();
    if (!ids.length) {
      view.innerHTML = '<div class="empty">No mistakes yet.<br>Any question you get wrong in the MCQs is kept here.</div>';
      return;
    }
    var h = '<button class="btn" data-act="redo">Review mistakes (' + ids.length + ")</button>";
    h += '<div class="section-title">Questions</div><div class="rows">';
    ids.forEach(function (id) {
      var q = byId[id], t = topicById[q.t] || { name: "" };
      h += '<button class="row" data-act="openwrong" data-id="' + id + '">'
        + '<span class="rt"><span class="rname" style="font-weight:500">'
        + esc(q.q.length > 100 ? q.q.slice(0, 100) + "..." : q.q) + "</span>"
        + '<span class="rmeta">' + esc(t.name) + "</span></span>"
        + '<span class="chev">&#8250;</span></button>';
    });
    h += "</div>";
    h += '<button class="btn ghost" data-act="clearwrong" style="margin-top:18px">Clear all mistakes</button>';
    view.innerHTML = h;
  }

  function screenWrongItem(route) {
    var q = byId[route.id];
    var t = topicById[q.t] || { name: "" };
    setBar("My mistakes", t.name);
    setProgress(0, 0);
    if (!route.order) route.order = shuffledOrder(q.o.length);
    var order = route.order, correctAt = order.indexOf(q.a);
    var h = '<div class="fade"><div class="qmeta"><span class="tag">' + esc(t.name) + "</span></div>";
    h += '<p class="qtext en">' + nl2br(q.q) + '</p><div class="opts">';
    order.forEach(function (origIdx, pos) {
      var cls = "opt" + (pos === correctAt ? " correct" : " dim");
      h += '<div class="' + cls + '"><span class="letter">' + "ABCD".charAt(pos) + "</span>"
        + '<span class="otext">' + esc(q.o[origIdx]) + "</span></div>";
    });
    h += "</div>";
    h += '<div class="why"><span class="wl">Why</span><div class="whytext">' + nl2br(q.w) + "</div></div>";
    h += '<button class="btn soft" data-act="removewrong" data-id="' + q.i + '">Remove from my mistakes</button>';
    h += "</div>";
    view.innerHTML = h;
  }

  /* ---- short essay questions: one at a time, no repeats ---- */
  var LS_ESSAY = "neuro.essayseen.v1";
  var essaySeen = readJSON(LS_ESSAY, {});
  var essayOpen = {}, lastEssay = {};

  function essayGroups() {
    var seen = {}, out = [];
    ESSAYS.forEach(function (e) {
      if (!seen[e.b]) { seen[e.b] = { id: e.b, name: BRANCH[e.b] || e.b, n: 0 }; out.push(seen[e.b]); }
      seen[e.b].n++;
    });
    return out;
  }
  function essaysIn(group) {
    return ESSAYS.filter(function (e) { return group === "all" || e.b === group; });
  }
  function essaySeenList(group) {
    var pool = essaysIn(group), ids = essaySeen[group] || [];
    return ids.filter(function (id) { return pool.some(function (e) { return e.i === id; }); });
  }
  function markEssaySeen(group, id) {
    var ids = essaySeenList(group);
    if (ids.indexOf(id) < 0) ids.push(id);
    essaySeen[group] = ids;
    writeJSON(LS_ESSAY, essaySeen);
  }
  function pickNextEssay(group) {
    var pool = essaysIn(group);
    if (!pool.length) return null;
    var seen = essaySeenList(group);
    var left = pool.filter(function (e) { return seen.indexOf(e.i) < 0; });
    if (!left.length) return { done: true };
    var e = left[Math.floor(Math.random() * left.length)];
    markEssaySeen(group, e.i);
    return e;
  }
  function screenEssayGroups() {
    setBar("Short essay questions", "Pick a specialty");
    setProgress(0, 0);
    var h = '<button class="tile" data-act="essaygroup" data-group="all" style="margin-top:6px">'
      + '<span class="txt"><span class="t">All questions</span>'
      + '<span class="d">' + ESSAYS.length + " essays in random order</span></span>"
      + '<span class="chev">&#8250;</span></button>';
    h += '<div class="section-title">By specialty</div><div class="rows">';
    essayGroups().forEach(function (g) {
      h += '<button class="row" data-act="essaygroup" data-group="' + g.id + '">'
        + '<span class="rt"><span class="rname">' + esc(g.name) + "</span></span>"
        + '<span class="cnt">' + g.n + "</span></button>";
    });
    h += "</div>";
    view.innerHTML = h;
  }
  function screenEssay(route) {
    var group = route.group || "all";
    var e = pickNextEssay(group);
    setBar("Short essay questions", group === "all" ? "All specialties" : (BRANCH[group] || ""));
    setProgress(0, 0);
    if (!e) { view.innerHTML = '<div class="empty">No essay questions here yet.</div>'; return; }
    if (e.done) {
      var nm = group === "all" ? "all the essay questions" : ("every essay question in " + (BRANCH[group] || "this specialty"));
      view.innerHTML = '<div class="fade"><div class="card"><div class="stem">You have finished ' + esc(nm) + ".</div>"
        + '<div class="sub" style="margin-top:8px">' + essaysIn(group).length + " essay questions done this round.</div></div>"
        + '<button class="btn" data-act="essaynewround" data-group="' + group + '">Start a new round</button>'
        + '<button class="btn ghost" data-act="essayleave">Leave</button></div>';
      return;
    }
    lastEssay[group] = e;
    var h = '<div class="fade"><div class="card"><div class="qtext en">' + nl2br(e.q) + "</div></div>";
    h += '<div id="eans"></div></div>';
    view.innerHTML = h;
    renderEssayAnswer(e, group);
  }
  function renderEssayAnswer(e, group) {
    var box = document.getElementById("eans");
    if (!box || !e) return;
    var h = "";
    if (!essayOpen[e.i]) {
      h = '<button class="reveal" data-act="essayreveal">Show model answer</button>';
    } else {
      // tap the model answer to put it away again
      h = '<div class="card" data-act="essayhide" style="cursor:pointer"><div class="muted" style="margin-bottom:8px">Model answer</div><div class="rows">';
      var hooks = [], pts = [];
      e.pts.forEach(function (p) {
        var sp = splitHook(p);
        if (sp.hook) hooks.push(sp.hook);
        if (sp.rest) pts.push(sp.rest);
      });
      hooks.forEach(function (hk) { h += hookLine(hk); });
      pts.forEach(function (p, k) {
        h += '<div class="row" style="cursor:default;align-items:flex-start">'
          + '<span class="num" style="margin-right:10px">' + (k + 1) + "</span>"
          + '<span class="rt"><span class="rname" style="font-weight:400;white-space:normal;line-height:1.5">' + esc(p) + "</span></span></div>";
      });
      h += "</div></div>";
    }
    h += '<button class="btn" data-act="essaynext" data-group="' + group + '">Next essay question</button>';
    box.innerHTML = h;
  }

  /* ---- cases: branch first, then one random case at a time, no titles ---- */
  function branches() {
    var seen = {}, out = [];
    D.cases.forEach(function (c) {
      var b = branchOf(c);
      if (!seen[b]) { seen[b] = { id: b, name: BRANCH[b] || b, n: 0 }; out.push(seen[b]); }
      seen[b].n++;
    });
    return out;
  }

  function screenBranches() {
    setBar("Cases", "Pick a branch");
    setProgress(0, 0);
    var h = '<div class="rows" style="margin-top:8px">';
    branches().forEach(function (b) {
      h += '<button class="row" data-act="opencase" data-branch="' + b.id + '">'
        + '<span class="rt"><span class="rname">' + esc(b.name) + "</span>"
        + '<span class="rmeta">' + b.n + " cases</span></span>"
        + '<span class="chev">&#8250;</span></button>';
    });
    h += "</div>";
    view.innerHTML = h;
  }

  var lastCase = {};

  function casesIn(branch) {
    return D.cases.filter(function (c) { return branchOf(c) === branch; });
  }

  function seenList(branch) {
    var pool = casesIn(branch), ids = caseSeen[branch] || [];
    // drop ids that no longer exist, so a shrinking set cannot block the round
    return ids.filter(function (id) {
      return pool.some(function (c) { return c.i === id; });
    });
  }

  function markCaseSeen(branch, id) {
    var ids = seenList(branch);
    if (ids.indexOf(id) < 0) ids.push(id);
    caseSeen[branch] = ids;
    writeJSON(LS_SEEN, caseSeen);
  }

  function resetCaseRound(branch) {
    caseSeen[branch] = [];
    writeJSON(LS_SEEN, caseSeen);
  }

  // the case he was in the middle of, if any, otherwise a fresh one from the round
  function pickNextCase(branch) {
    var pool = casesIn(branch);
    if (!pool.length) return null;
    var curId = caseCurrent[branch];
    if (curId) {
      var cur = pool.filter(function (c) { return c.i === curId; })[0];
      if (cur) return cur;
    }
    var seen = seenList(branch);
    var left = pool.filter(function (c) { return seen.indexOf(c.i) < 0; });
    if (!left.length) return { done: true };
    var c = left[Math.floor(Math.random() * left.length)];
    caseCurrent[branch] = c.i;
    writeJSON(LS_CURRENT, caseCurrent);
    return c;
  }

  // which case in the round he is looking at: no entry means the live case,
  // an id from the round's finished list means he has stepped back to it
  var caseView = {}, caseOpen = {}, caseOnScreen = {};

  function viewIndex(branch) {
    var id = caseView[branch];
    if (!id) return -1;
    return seenList(branch).indexOf(id);
  }

  // only called when he actually finishes a case, which is what advances the round
  function finishCase(branch, id) {
    if (id) {
      markCaseSeen(branch, id);
      delete caseOpen[id];
    }
    delete caseCurrent[branch];
    writeJSON(LS_CURRENT, caseCurrent);
  }

  // arrows: left moves on to the next case, right steps back to the previous one
  function caseArrows(branch, canPrev, canNext) {
    var h = '<div class="casearrows">';
    h += canNext
      ? '<button class="arw" data-act="nextcase" data-branch="' + branch + '" aria-label="Next case">&#8592;</button>'
      : '<span class="arw gap"></span>';
    h += canPrev
      ? '<button class="arw" data-act="prevcase" data-branch="' + branch + '" aria-label="Previous case">&#8594;</button>'
      : '<span class="arw gap"></span>';
    return h + "</div>";
  }

  function caseCard(c) {
    var h = '<div class="card"><div class="stem">' + nl2br(c.stem) + "</div></div>";
    if (c.img && window.ECGIMG && window.ECGIMG[c.img]) {
      h += '<div class="card" style="padding:8px"><img class="ecgimg" src="' + window.ECGIMG[c.img] + '" alt="ECG trace"></div>';
    }
    return h;
  }

  // a case already done this round, opened again with every answer showing
  function screenCaseEarlier(branch, seq, vi) {
    var pool = casesIn(branch), tot = pool.length, id = seq[vi];
    var c = pool.filter(function (x) { return x.i === id; })[0];
    setBar("Case " + (vi + 1) + " of " + tot, (BRANCH[branch] || "") + " \u00b7 earlier case");
    setProgress(0, 0);
    var h = '<div class="fade">';
    if (!c) {
      view.innerHTML = h + '<div class="card"><div class="stem">That case is not in this branch any more.</div></div>'
        + caseArrows(branch, vi > 0, true) + "</div>";
      return;
    }
    h += caseCard(c);
    h += '<div class="sub" style="margin:2px 0 12px">Already done this round. Nothing here counts again.</div>';
    // its answers start open, and tapping one puts it away like anywhere else
    if (!caseOpen[id]) {
      var m = {};
      for (var q = 0; q < c.asks.length; q++) m[q] = true;
      caseOpen[id] = m;
    }
    caseOnScreen[branch] = id;
    h += asksHtml(c);
    h += caseArrows(branch, vi > 0, true) + "</div>";
    view.innerHTML = h;
  }

  function screenCase(route) {
    var branch = route.branch;
    var seq = seenList(branch), vi = viewIndex(branch);
    if (vi >= 0) { screenCaseEarlier(branch, seq, vi); return; }
    var c = pickNextCase(branch);
    if (!c) { view.innerHTML = '<div class="empty">No cases in this branch yet.</div>'; return; }
    if (c.done) {
      setBar("Cases", BRANCH[branch] || "");
      setProgress(0, 0);
      var done = '<div class="fade"><div class="card"><div class="stem">You have finished all the cases in '
        + esc(BRANCH[branch] || "this branch") + ".</div>"
        + '<div class="sub" style="margin-top:8px">' + casesIn(branch).length
        + " cases done this round.</div></div>"
        + (seq.length ? caseArrows(branch, true, false) : "")
        + '<button class="btn" data-act="newround" data-branch="' + branch + '">Start a new round</button>'
        + '<button class="btn ghost" data-act="leavecases">Leave cases</button></div>';
      view.innerHTML = done;
      return;
    }
    lastCase[branch] = c.i;
    caseOnScreen[branch] = c.i;
    var roundTot = casesIn(branch).length;
    var roundPos = Math.min(seq.length + 1, roundTot);
    setBar("Case " + roundPos + " of " + roundTot, BRANCH[branchOf(c)] || "");
    setProgress(0, 0);
    view.innerHTML = '<div class="fade">' + caseCard(c) + '<div id="asks"></div></div>';
    renderAsks(c);
  }

  // every question of the case is on screen from the start, each with its own toggle
  function asksHtml(c) {
    var op = caseOpen[c.i] || {}, h = "";
    for (var k = 0; k < c.asks.length; k++) {
      var a = c.asks[k];
      h += '<div class="card ask" style="padding:16px 18px"><div class="askhead">'
        + '<span class="num">' + (k + 1) + "</span>"
        + '<span class="askq en">' + nl2br(a.q) + "</span></div>";
      if (op[k]) {
        // tap the answer to put it away again
        var ah = splitHook(a.a);
        h += '<div class="ansbox tappable" data-act="hideans" data-k="' + k + '">'
          + hookLine(ah.hook) + nl2br(ah.rest) + "</div>";
        if (a.note) h += '<div class="note">' + nl2br(a.note) + "</div>";
      } else {
        h += '<button class="reveal" data-act="reveal" data-k="' + k + '">Show answer</button>';
      }
      h += "</div>";
    }
    return h;
  }

  function renderAsks(c) {
    var box = document.getElementById("asks");
    if (!box) return;
    var cb = branchOf(c);
    box.innerHTML = asksHtml(c) + caseArrows(cb, seenList(cb).length > 0, true);
  }

  /* ---------------- render ---------------- */
  function render() {
    var r = top();
    switch (r.n) {
      case "home": screenHome(); break;
      case "mcqbranches": screenMcqBranches(); break;
      case "mcq": screenMcqTopics(r); break;
      case "run": screenRun(); break;
      case "result": screenResult(r); break;
      case "exam": screenExam(); break;
      case "wrong": screenWrong(); break;
      case "wrongItem": screenWrongItem(r); break;
      case "essayGroups": screenEssayGroups(); break;
      case "essay": screenEssay(r); break;
      case "branches": screenBranches(); break;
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
    if (act === "mcq") { go({ n: "mcqbranches" }); return; }
    if (act === "mcqbranch") { go({ n: "mcq", branch: el.getAttribute("data-branch") }); return; }
    if (act === "branches") { go({ n: "branches" }); return; }
    if (act === "exam") { go({ n: "exam" }); return; }
    if (act === "examstart") {
      var ex = el.getAttribute("data-exam");
      var exids = EXAM.filter(function (q) { return ex === "all" || q.t === ex; }).map(function (q) { return q.i; });
      startRun(exids, ex === "all" ? "all" : "exam");
      return;
    }
    if (act === "wrong") { go({ n: "wrong" }); return; }
    if (act === "home") { stack = [{ n: "home" }]; history.pushState({ d: 1 }, ""); render(); window.scrollTo(0, 0); return; }
    if (act === "start") {
      var tp = el.getAttribute("data-topic");
      var br = el.getAttribute("data-branch");
      var allowed = null;
      if (tp === "all" && br) {
        var bt = D.topics.filter(function (t) { return topicBranch(t) === br; }).map(function (t) { return t.id; });
        allowed = bt;
      }
      var ids = D.mcq.filter(function (q) {
        if (tp !== "all") return q.t === tp;
        return allowed ? allowed.indexOf(q.t) >= 0 : true;
      }).map(function (q) { return q.i; });
      startRun(ids, tp === "all" ? "all" : "topic");
      return;
    }
    if (act === "pick") { pickAnswer(parseInt(el.getAttribute("data-idx"), 10)); return; }
    if (act === "next") { nextQuestion(); return; }
    if (act === "redo") { startRun(wrongIds(), "wrong"); return; }
    if (act === "nexttopic") {
      var nt = el.getAttribute("data-topic");
      startRun(D.mcq.filter(function (q) { return q.t === nt; }).map(function (q) { return q.i; }), "topic");
      return;
    }
    if (act === "openwrong") { go({ n: "wrongItem", id: el.getAttribute("data-id") }); return; }
    if (act === "removewrong") { clearWrong(el.getAttribute("data-id")); toast("Removed from your mistakes"); back(); return; }
    if (act === "clearwrong") {
      if (window.confirm("Clear all your mistakes?")) { wrong = {}; writeJSON(LS_WRONG, wrong); render(); toast("Cleared"); }
      return;
    }
    if (act === "essay") { go({ n: "essayGroups" }); return; }
    if (act === "essaygroup") { go({ n: "essay", group: el.getAttribute("data-group") }); return; }
    if (act === "essayreveal") {
      var le = lastEssay[top().group];
      if (le) essayOpen[le.i] = true;
      renderEssayAnswer(le, top().group);
      return;
    }
    if (act === "essayhide") {
      var le2 = lastEssay[top().group];
      if (le2) delete essayOpen[le2.i];
      renderEssayAnswer(le2, top().group);
      return;
    }
    if (act === "essaynext") { stack.pop(); go({ n: "essay", group: el.getAttribute("data-group") }); return; }
    if (act === "essaynewround") {
      var eg = el.getAttribute("data-group");
      essaySeen[eg] = [];
      writeJSON(LS_ESSAY, essaySeen);
      stack.pop();
      go({ n: "essay", group: eg });
      return;
    }
    if (act === "essayleave") { stack = [{ n: "home" }]; history.pushState({ d: 1 }, ""); render(); window.scrollTo(0, 0); return; }
    if (act === "opencase" || act === "ecgstart") {
      var ob = el.getAttribute("data-branch");
      delete caseView[ob];
      go({ n: "case", branch: ob });
      return;
    }
    if (act === "newround") {
      var nr = el.getAttribute("data-branch");
      resetCaseRound(nr);
      delete caseCurrent[nr];
      writeJSON(LS_CURRENT, caseCurrent);
      delete caseView[nr];
      stack.pop();
      go({ n: "case", branch: nr });
      return;
    }
    if (act === "leavecases") { stack = [{ n: "home" }]; history.pushState({ d: 1 }, ""); render(); window.scrollTo(0, 0); return; }
    if (act === "prevcase") {
      var pbr = el.getAttribute("data-branch");
      var pseq = seenList(pbr), pix = viewIndex(pbr);
      if (pix > 0) caseView[pbr] = pseq[pix - 1];
      else if (pix < 0 && pseq.length) caseView[pbr] = pseq[pseq.length - 1];
      else return;
      render(); window.scrollTo(0, 0);
      return;
    }
    if (act === "nextcase") {
      var br = el.getAttribute("data-branch");
      var nseq = seenList(br), nix = viewIndex(br);
      if (nix >= 0) {
        if (nix + 1 < nseq.length) caseView[br] = nseq[nix + 1];
        else delete caseView[br];
      } else {
        finishCase(br, lastCase[br]);
      }
      render(); window.scrollTo(0, 0);
      return;
    }
    if (act === "reveal" || act === "hideans") {
      var tbr = top().branch, cid = caseOnScreen[tbr];
      var cc = D.cases.filter(function (x) { return x.i === cid; })[0];
      if (!cc) return;
      var kk = parseInt(el.getAttribute("data-k"), 10) || 0;
      if (act === "reveal") {
        (caseOpen[cid] || (caseOpen[cid] = {}))[kk] = true;
      } else if (caseOpen[cid]) {
        delete caseOpen[cid][kk];
      }
      if (viewIndex(tbr) >= 0) render();
      else renderAsks(cc);
      return;
    }
  });

  history.replaceState({ d: 1 }, "");
  render();
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
