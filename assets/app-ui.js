/* =====================================================================
   app-ui.js — 界面装配层（v1.5 P0）
   作品层、平台发布记录、平台贡献环、发布日历、单条体检卡、归并审计
   ===================================================================== */
(function () {
  "use strict";

  const T = window.T;
  const S = T.state;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const RV = {
    green: "#07C160", greenDeep: "#059669", orange: "#D97706",
    ink: "#0F172A", ink3: "#64748B", line: "#E5E9F0"
  };

  const stageCv = $("#stageCv");
  const stageBody = $("#stageBody");
  const sideBody = $("#sideBody");
  const kpiCol = $("#kpiCol");
  const rankBody = $("#rankBody");
  const geneTags = $("#geneTags");
  const toastEl = $("#toast");
  const PRISTINE = (function () {
    try {
      return JSON.parse(JSON.stringify({
        works: T.D.works, videos: T.D.videos, snapshots: T.D.snapshots
      }));
    } catch (e) { return null; }
  })();

  const PLATFORM_NOTE = "播放按平台并列，不做跨平台求和";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function dot(platform, cls) {
    return `<i class="dot ${cls || ""}" style="background:${T.platformColor(platform)}"></i>`;
  }

  function chip(platform) {
    return `<span class="pchip">${dot(platform)}${esc(T.platformName(platform))}</span>`;
  }

  function byId(id) {
    return T.postById(id) || T.workById(id);
  }

  function toast(msg, kind) {
    toastEl.textContent = msg;
    toastEl.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toastEl.className = "toast"; }, 2600);
  }

  function animateNum(el, value, fmt) {
    if (!el) return;
    const from = parseFloat(el.getAttribute("data-v") || "0") || 0;
    el.setAttribute("data-v", String(value));
    const t0 = performance.now();
    const dur = 640;
    function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (value - from) * e);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ */
  /* KPI 仪表列：播放按平台分行，绝不出现跨平台总和                       */
  /* ------------------------------------------------------------------ */

  const KPIS = [
    { key: "c2", label: "2 秒跳出率", short: "2s", better: 0, fmt: (v) => T.fmtPct(v), hint: "越低越好" },
    { key: "c5", label: "5 秒完播率", short: "5s", better: 1, fmt: (v) => T.fmtPct(v), hint: "越高越好" },
    { key: "comp", label: "完播率", short: "完播", better: 1, fmt: (v) => T.fmtPct(v), hint: "越高越好" },
    { key: "inter", label: "互动率", short: "互动", better: 1, fmt: (v) => T.fmtPct(v), hint: "越高越好" },
    { key: "sub10k", label: "涨粉 / 万播", short: "涨粉", better: 1, fmt: (v) => T.fmtNum(v), hint: "越高越好" }
  ];

  function buildKpiCol() {
    if (!kpiCol) return;
    kpiCol.innerHTML = `
      <div class="panel kpi platform-kpi" id="kpiPlatform">
        <div class="kpi-top">
          <span class="kpi-label">播放</span>
          <span class="pill">按平台</span>
        </div>
        <div class="plat-rows" id="platRows"></div>
        <div class="kpi-foot">
          <span class="delta flat">分平台并列</span>
          <span class="platform-note" id="platNote">—</span>
        </div>
        <div class="coverage" id="cal">—</div>
      </div>` +
      KPIS.map((d) => `
      <div class="panel kpi" data-k="${d.key}">
        <div class="kpi-top">
          <span class="kpi-label">${d.label}</span>
          <span class="kpi-badge" id="badge-${d.key}">—</span>
        </div>
        <div class="kpi-val" id="kpiVal-${d.key}">0</div>
        <div class="kpi-foot">
          <span class="delta flat" id="kpiDelta-${d.key}">—</span>
          <span class="hint-inline">${d.hint}</span>
        </div>
        <svg class="spark" id="spark-${d.key}" viewBox="0 0 100 30" preserveAspectRatio="none"></svg>
      </div>`).join("");
  }

  function sparkSVG(vals, color) {
    if (!vals || vals.length < 2) return "";
    const mn = Math.min.apply(null, vals);
    const mx = Math.max.apply(null, vals);
    const span = mx - mn || 1;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 100},${28 - ((v - mn) / span) * 24}`).join(" ");
    return `<polygon points="0,30 ${pts} 100,30" fill="${color}" opacity="0.08"></polygon>
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.4" opacity="0.55"></polyline>`;
  }

  function bucketFrom(list) {
    if (S.range === "all") {
      const min = Math.min.apply(null, list.map((v) => Number(v.t) || T.NOW).concat([T.NOW]));
      return min - 86400;
    }
    return T.NOW - Number(S.range) * 86400;
  }

  function renderKpi(list) {
    const mainList = T.currentWorks().map((w) => (w.main ? T.postAt(w.main, S.point) : null)).filter((v) => v && v.hasStat);
    const a = T.agg(mainList);
    const prev = T.prevList(mainList);
    const pa = prev && prev.length ? T.agg(prev) : null;
    const ref = {
      c2: T.base.c2, c5: T.base.c5, comp: T.base.comp,
      inter: T.base.interNr, sub10k: T.base.sub10k
    };

    // 平台播放分行
    const rows = T.platformBreakdown(T.currentWorks());
    const platRows = $("#platRows");
    if (platRows) {
      platRows.innerHTML = rows.map((r) => `
        <div class="plat-row" title="${PLATFORM_NOTE}">
          ${dot(r.key)}
          <span class="plat-name">${esc(T.platformName(r.key))}</span>
          <b class="plat-val">${T.fmtNum(r.views)}</b>
          <em>${r.posts} 条</em>
        </div>`).join("") || `<div class="empty-mini">当前筛选没有发布记录</div>`;
    }
    const note = $("#platNote");
    if (note) note.textContent = `${T.currentWorks().length} 个作品 · ${T.videos.length} 条发布记录`;

    KPIS.forEach((d) => {
      const valEl = $("#kpiVal-" + d.key);
      const bEl = $("#badge-" + d.key);
      const dEl = $("#kpiDelta-" + d.key);
      const spEl = $("#spark-" + d.key);
      const v = a[d.key];
      if (!T.isNum(v)) {
        if (valEl) valEl.textContent = "—";
        if (bEl) { bEl.textContent = "—"; bEl.className = "kpi-badge"; }
        if (dEl) dEl.textContent = "样本不足";
        if (spEl) spEl.innerHTML = "";
        return;
      }
      const pv = pa && T.isNum(pa[d.key]) ? pa[d.key] : null;
      const bv = T.isNum(ref[d.key]) ? ref[d.key] : null;
      const delta = pv == null ? (bv == null ? null : v - bv) : v - pv;
      animateNum(valEl, v, d.fmt);
      if (bEl) { bEl.textContent = d.fmt(v); bEl.className = "kpi-badge"; }
      if (dEl) {
        const scaled = d.key === "sub10k" ? delta : delta * 100;
        const txt = delta == null ? "对比基准不足" :
          (delta >= 0 ? "▲ +" : "▼ ") + (d.key === "sub10k" ? scaled.toFixed(1) : scaled.toFixed(1) + " pp");
        dEl.textContent = txt + (pv == null ? " · 对基准" : " · 环比");
        dEl.className = "delta " + (delta == null ? "flat" : (delta > 0 ? (d.better ? "up" : "warn") : (d.better ? "warn" : "up")));
      }
      if (spEl) spEl.innerHTML = sparkSVG(T.bucketSeries(mainList, d.key, bucketFrom(mainList), T.NOW), RV.green);
    });

    // 覆盖率
    const cal = $("#cal");
    if (cal) {
      const all = T.currentWorks();
      cal.textContent = `作品 ${all.length} 个 / 发布 ${T.videos.length} 条 / ${rows.filter((r) => r.posts > 0).length} 个平台有数据`;
    }
  }

  /* ------------------------------------------------------------------ */
  /* 3D 舞台                                                            */
  /* ------------------------------------------------------------------ */

  const TITLES = {
    A: "作品能量柱矩阵",
    B: "流量转化漏斗",
    C: "爆款象限分布"
  };

  function stageTitles() {
    const list = T.currentList();
    if (S.view === "A") {
      return S.dim === "platform"
        ? `VIEW A · 作品能量柱 · 按平台 · ${list.length} 条发布记录`
        : `VIEW A · 作品能量柱 · 按作品 · ${T.currentWorks().length} 个作品`;
    }
    return S.view === "B" ? "VIEW B · 流量转化漏斗" : "VIEW C · 爆款象限分布";
  }

  function stageMainList() {
    return T.currentWorks().map((w) => {
      const p = (w.posts || []).find((x) => x.platform === "douyin" && x.status !== "deleted");
      return p ? T.postAt(p, S.point) : null;
    }).filter((v) => v && v.hasStat);
  }

  function stageMetric() {
    const list = S.view === "A" ? T.currentList() : stageMainList();
    if (S.view === "A") {
      if (S.dim === "platform") {
        const plats = new Set(list.map((v) => v.platform));
        return `<b>${list.length}</b> 条发布记录<span class="sm2">${plats.size} 个平台 · 柱色按平台</span>`;
      }
      const works = T.currentWorks();
      return `<b>${works.length}</b> 个作品<span class="sm2">${new Set(works.flatMap((w) => w.posts.map((p) => p.platform))).size} 个平台 · 不出现跨平台总和</span>`;
    }
    if (S.view === "B") {
      const a = T.agg(list);
      return `<b>${T.fmtNum(a.views)}</b> 抖音播放<span class="sm2">仅抖音单平台 · 5 秒 ${T.fmtPct(a.c5)} · 完播 ${T.fmtPct(a.comp)} · 互动 ${T.fmtPct(a.inter)}</span>`;
    }
    const hi = list.slice().sort((a, b) => (b.comp || 0) - (a.comp || 0))[0];
    const lo = list.slice().sort((a, b) => (a.comp || 0) - (b.comp || 0))[0];
    return hi ? `<b>${T.fmtPct(hi.comp)}</b> 高完播<span class="sm2">低完播 ${T.fmtPct(lo && lo.comp)}</span>` : "—";
  }

  const VIEW_TIPS = {
    A: "一栋楼对应一个作品（按作品）或一条发布记录（按平台）。楼高是主平台播放，楼色是完播率，不是跨平台总和。",
    B: "漏斗按当前筛选聚合。只看方向，切平台请回作品详情逐平台对照。",
    C: "横轴互动、纵轴完播、体量播放、青绿高潜。双高一象限是优先复用的题材。"
  };

  function stageLegend() {
    if (S.view === "A" && S.dim === "platform") {
      const have = new Set(T.currentList().map((v) => v.platform));
      const plats = T.PLATFORM_ORDER.filter((p) => have.has(p));
      return plats.map((p) => `<div class="lg-row"><i class="dot" style="background:${T.platformColor(p)}"></i>${esc(T.platformName(p))}</div>`).join("") +
        `<div class="lg-sep"></div><div class="lg-note">柱高＝该条播放<br>柱色＝平台</div>`;
    }
    if (S.view === "A") {
      return `<div class="lg-row"><i class="lg-swatch" style="background:${RV.green}"></i>高完播</div>
        <div class="lg-row"><i class="lg-swatch" style="background:#94A3B8"></i>中完播</div>
        <div class="lg-row"><i class="lg-swatch" style="background:${RV.orange}"></i>低完播</div>
        <div class="lg-cap"><span class="lg-bar"></span></div>
        <div class="lg-note">柱高＝主平台播放<br>柱色＝完播率</div>`;
    }
    if (S.view === "B") {
      return `<div class="lg-row"><i class="lg-swatch" style="background:${RV.green}"></i>播放</div>
        <div class="lg-row"><i class="lg-swatch" style="background:#5EEAD4"></i>5 秒完播</div>
        <div class="lg-row"><i class="lg-swatch" style="background:#FCD34D"></i>完播</div>
        <div class="lg-row"><i class="lg-swatch" style="background:#94A3B8"></i>互动</div>
        <div class="lg-note">逐层收窄＝流失</div>`;
    }
    return `<div class="lg-row"><i class="lg-swatch" style="background:${RV.green}"></i>高潜</div>
      <div class="lg-row"><i class="lg-swatch" style="background:#94A3B8"></i>常规</div>
      <div class="lg-row"><i class="lg-swatch" style="background:${RV.orange}"></i>低效</div>
      <div class="lg-note">右上＝双高<br>气泡＝播放</div>`;
  }

  function stageHTML() {
    const list = T.currentList();
    return `<div class="stage-ui">
      <div class="stage-top">
        <div class="seg" id="viewTabs" role="tablist">
          <button data-view="A" class="${S.view === "A" ? "on" : ""}">A 能量柱</button>
          <button data-view="B" class="${S.view === "B" ? "on" : ""}">B 漏斗</button>
          <button data-view="C" class="${S.view === "C" ? "on" : ""}">C 象限</button>
        </div>
        <div class="stage-metric" id="stageMetric">${stageMetric()}</div>
      </div>
      <div class="stage-tools" id="stageTools">
        <div class="seg tiny" id="dimSeg">
          <button data-dim="work" class="${S.dim === "work" ? "on" : ""}">按作品</button>
          <button data-dim="platform" class="${S.dim === "platform" ? "on" : ""}">按平台</button>
        </div>
        <div class="seg tiny" id="pointSeg">
          <button data-point="latest" class="${S.point === "latest" ? "on" : ""}">最新</button>
          <button data-point="T24h" class="${S.point === "T24h" ? "on" : ""}">T24h</button>
          <button data-point="T72h" class="${S.point === "T72h" ? "on" : ""}">T72h</button>
          <button data-point="T7d" class="${S.point === "T7d" ? "on" : ""}">T7d</button>
        </div>
      </div>
      <div class="stage-title">${stageTitles()}</div>
      <div class="stage-side">${stageLegend()}</div>
      <div class="stage-info">
        <div id="selTitle">—</div>
        <div id="selMeta" class="meta">点一栋楼看作品详情</div>
        <div class="stage-tip">${VIEW_TIPS[S.view]}</div>
      </div>
      <div class="stage-badge"><span class="b1">3 秒可读</span><span class="b2">离线 · 无请求</span></div>
    </div>`;
  }

  function syncViewTabs() {
    $$("#viewTabs button").forEach((b) => b.classList.toggle("on", b.dataset.view === S.view));
    $$("#diagTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    $$("#dimSeg button").forEach((b) => b.classList.toggle("on", b.dataset.dim === S.dim));
    $$("#pointSeg button").forEach((b) => b.classList.toggle("on", b.dataset.point === S.point));
    $$("#rangeSeg button").forEach((b) => b.classList.toggle("on", b.dataset.range === S.range));
    $$("#geneSwitch button").forEach((b) => b.classList.toggle("on", b.dataset.dim === S.geneDim));
    $$("#navSeg button").forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
  }

  function setView(v) {
    S.view = v;
    syncViewTabs();
    renderStage(T.currentList());
    renderRank();
  }

  function layoutCompass() {
    if (!stageCv) return;
    const box = stageCv.getBoundingClientRect();
    if (!box.width) return;
    const comp = $("#compass");
    const focus = $("#focus");
    if (focus) {
      const id = S.selWorkId || S.selId;
      const v = id ? byId(id) : null;
      focus.innerHTML = v
        ? `<div class="f-k">${v.work ? "作品" : "发布记录"}</div><div class="f-t">${T.shorten(v.title, 18)}</div><div class="f-v">${T.fmtNum(v.view)}</div>`
        : "";
      focus.hidden = !v;
    }
    if (comp) comp.style.opacity = box.height > 420 ? "1" : "0.6";
  }

  function showTip(id, p) {
    const tip = $("#tip");
    const v = id ? byId(id) : null;
    if (!tip) return;
    if (!v) { tip.classList.remove("show"); return; }
    const rows = v.posts
      ? `<div class="row"><span>平台</span><b>${v.posts.length} 个</b></div>
         <div class="row"><span>主平台播放</span><b>${T.fmtNum(v.main.view)}</b></div>
         <div class="row"><span>完播</span><b>${T.fmtPct(v.main.comp)}</b></div>
         <div class="row"><span>作品编号</span><b>${esc(v.work_id)}</b></div>`
      : `<div class="row"><span>平台</span><b>${esc(T.platformName(v.platform))}</b></div>
         <div class="row"><span>播放</span><b>${T.fmtNum(v.view)}</b></div>
         <div class="row"><span>5 秒完播</span><b>${T.fmtPct(v.c5)}</b></div>
         <div class="row"><span>发布记录</span><b>${esc(v.post_id || v.id)}</b></div>`;
    tip.innerHTML = `<h4>${esc(T.shorten(v.title, 28))}</h4>${rows}`;
    tip.classList.add("show");
    if (p && T.isNum(p.x)) {
      tip.style.left = Math.max(8, Math.min(p.x, window.innerWidth - 270)) + "px";
      tip.style.top = Math.max(8, Math.min(p.y, window.innerHeight - 150)) + "px";
    }
  }

  function renderStage(list) {
    if (S.mode !== "overview") return;
    if (!window.Stage) return;
    if (!Stage.renderer && !Stage.fail) {
      try {
        Stage.init($("#stage"), {
          pick: (id) => { if (T.postById(id) && S.dim === "platform") selectPost(id, false); else selectWork(T.workById(id) ? id : (T.postById(id) || {}).work_id, false); },
          hover: (id, p) => showTip(id, p)
        });
      } catch (err) {
        Stage.fail = true;
        const el = $("#stage");
        if (el && !$(".stage-fail")) {
          const box = document.createElement("div");
          box.className = "stage-fail";
          box.innerHTML = "<b>3D 舞台无法启动</b><span>浏览器没有可用的 WebGL 上下文。其余看板数据不受影响。</span>";
          el.parentElement.appendChild(box);
        }
        console.warn("3D 舞台不可用，已降级为数据看板：", err);
      }
    }
    const metricEl = $("#stageMetric");
    const legendEl = $("#stageLegend");
    const titleEl = $("#stageTitle");
    if (metricEl) metricEl.innerHTML = stageMetric();
    if (legendEl) legendEl.innerHTML = stageLegend();
    if (titleEl) titleEl.textContent = stageTitles();
    if (!Stage.fail) {
      Stage.setView(S.view);
      if (S.view === "A" && S.dim === "platform") {
        Stage.setData(list.map((v) => Object.assign({}, v, { stageTint: T.stageTint(v.platform) })));
      } else if (S.view === "A") {
        Stage.setData(list);
      } else {
        Stage.setData(stageMainList());
      }
      if (S.view === "A") Stage.focus(S.dim === "platform" ? S.selPostId : S.selWorkId);
    }
    const tools = $("#stageTools");
    if (tools) tools.style.display = S.view === "A" ? "flex" : "none";
    layoutCompass();
  }

  /* ------------------------------------------------------------------ */
  /* 右侧数据参谋：作品详情 / 体检卡 / 策略 / 日历当天                   */
  /* ------------------------------------------------------------------ */

  function rateCell(v, label) {
    if (!T.isNum(v)) {
      return `<span class="metric-na" title="${label}：该平台没有这个口径，或快照待补">—</span>`;
    }
    return `<span class="metric-na" title="口径不同，不可直接比较">${T.fmtPct(v)}</span>`;
  }

  function ringPath(cx, cy, r, a0, a1) {
    const p = (deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
    const s = p(a0);
    const e = p(a1);
    if (a1 - a0 >= 359.9) return "";
    return `M ${s[0].toFixed(2)} ${s[1].toFixed(2)} A ${r} ${r} 0 0 1 ${e[0].toFixed(2)} ${e[1].toFixed(2)}`;
  }

  function ringSVG(ring) {
    const size = 158, cx = 79, cy = 79, r = 53, sw = 15;
    const missingN = ring.segs.filter((s) => s.missing || !s.value).length;
    const gapSpan = missingN ? 18 : 0;
    const total = ring.segs.reduce((s, x) => s + (x.missing ? 0 : (x.value || 0)), 0) || 1;
    const free = 360 - gapSpan * missingN;
    let a0 = -90;
    const paths = ring.segs.map((s) => {
      const color = T.platformColor(s.key || s.platform);
      if (s.missing || !s.value) {
        const a1 = a0 + gapSpan;
        const d = ringPath(cx, cy, r, a0 + 1.2, a1 - 1.2);
        a0 = a1;
        return d ? `<path d="${d}" fill="none" stroke="#CBD5E1" stroke-width="${sw}" stroke-dasharray="5 5" opacity="0.9"></path>` : "";
      }
      const span = (s.value / total) * free;
      const a1 = a0 + span;
      const d = ringPath(cx, cy, r, a0 + 1.2, a1 - 1.2);
      a0 = a1;
      if (!d) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}"></circle>`;
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"></path>`;
    }).join("");
    const mid = `${ring.platforms || 0} 个平台`;
    const ml = S.ringMetric === "comp" ? "完播贡献" : (S.ringMetric === "sub" ? "涨粉贡献" : "播放贡献");
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-label="平台贡献环">
      ${paths}
      <text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="13" fill="#0B1220" font-weight="600">${esc(mid)}</text>
      <text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="10" fill="#64748B">${esc(ring.mainName || "")} 主平台</text>
      <text x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="9" fill="#94A3B8">${esc(ml)}</text>
    </svg>`;
  }

  function workDetailHTML(work) {
    if (!work) return `<div class="empty">没有可展示的作品，先检查数据文件。</div>`;
    const stats = T.workStats(work, S.point);
    const ring = T.ringData(work, S.ringMetric || "view", S.point);
    const main = stats.main || {};
    const posts = work.posts || [];
    const platforms = posts.map((p) => p.platform);
    const conflict = T.conflictOfWork(work.work_id);
    const cover = work.cover_hash ? "" : `<span class="pill warn">缺封面</span>`;
    const syncDot = (p) => p.sync_group ? `<span class="sync-tag" title="同步发布组 ${esc(p.sync_group)}">${esc(p.sync_group)}</span>` : `<span class="muted">—</span>`;
    const latestTxt = (p) => {
      const cp = T.latestCheckpoint(p);
      if (!cp) return `<span class="status warn">待补</span>`;
      const missingT7 = !T.D.snapshots.some((s) => s.post_id === p.post_id && s.checkpoint === "T7d");
      return `<span class="mini-k">${cp}</span>${missingT7 ? ` <span class="status warn">T7d 待补</span>` : ""}`;
    };
    const statusTxt = (s) => s === "deleted" ? `<span class="status bad">已删除</span>` :
      (s === "private" ? `<span class="status warn">仅自己可见</span>` : `<span class="status ok">已发布</span>`);

    return `
      <div class="detail-head">
        <span class="crumb">作品详情 / ${esc(work.work_id)}</span>
        <button class="mini-btn" data-act="merge" title="把当前作品合并到其他作品">合并</button>
      </div>
      <div class="work-card">
        <div class="work-cover ${work.cover_hash ? "" : "missing"}" style="--c1:${work.cover_hash ? "#DCE7F0" : "#F1F5F9"}">
          <span>${esc(work.work_id.slice(-2))}</span>
          <em>合成封面</em>
        </div>
        <div class="work-main">
          <div class="work-title">${esc(work.title)}</div>
          <div class="work-meta">${T.fmtDur(work.dur)} · 首发 ${T.fmtDateTime(work.first_at)} · ${esc(work.content_type)} ${cover}</div>
          <div class="work-plats">${platforms.map((p) => chip(p)).join("") || `<span class="muted">没有发布记录</span>`}</div>
        </div>
      </div>
      <div class="work-kpis">
        <div><span>主平台播放</span><b>${T.fmtNum(main.view)}</b><i>${esc(T.platformName(main.platform))} · ${T.fmtNum(stats.viewPct)} 分位</i></div>
        <div><span>作品完播</span><b>${T.fmtPct(main.comp)}</b><i>${T.fmtNum(stats.compPct)} 分位</i></div>
        <div><span>涨粉 / 万播</span><b>${T.fmtNum(main.sub10k)}</b><i>${T.fmtNum(stats.subPct)} 分位</i></div>
      </div>

      <div class="sec-title">
        <span>平台贡献环</span>
        <div class="seg tiny" id="ringSeg">
          <button data-ring="view" class="${(S.ringMetric || "view") === "view" ? "on" : ""}">播放</button>
          <button data-ring="comp" class="${S.ringMetric === "comp" ? "on" : ""}">完播</button>
          <button data-ring="sub" class="${S.ringMetric === "sub" ? "on" : ""}">涨粉</button>
        </div>
      </div>
      <div class="ring-wrap">
        ${ringSVG(ring)}
        <div class="ring-legend">
          ${ring.segs.map((s) => `<div class="rl"><span>${dot(s.key)}${esc(T.platformName(s.key))}</span><b>${s.missing ? "—" : T.fmtNum(s.value)}</b></div>`).join("")}
        </div>
      </div>
      <div class="ring-note">环心显示平台数量或主平台，不显示跨平台总和。灰色虚线是缺数据平台。</div>

      <div class="sec-title"><span>平台对比</span><span class="sec-hint">比率口径不可直接比较，已标灰</span></div>
      <div class="cmp-table">
        <div class="cmp-head"><span>平台</span><span>2 秒<br>留存</span><span>5 秒<br>完播</span><span>完播</span><span>互动</span><span>涨粉率</span></div>
        ${posts.map((p) => {
          const x = T.postAt(p, S.point) || {};
          return `<div class="cmp-row">
            <span>${chip(p.platform)}</span>
            <span>${rateCell(x.stay, "2 秒留住")}</span>
            <span>${rateCell(x.c5, "5 秒完播")}</span>
            <span>${rateCell(x.comp, "完播")}</span>
            <span>${rateCell(x.inter, "互动")}</span>
            <span>${T.isNum(x.view) && x.view > 0 && T.isNum(x.sub) ? `<span class="metric-na" title="口径不同，不可直接比较">${T.fmtPct(x.sub / x.view)}</span>` : `<span class="metric-na">—</span>`}</span>
          </div>`;
        }).join("")}
      </div>

      <div class="sec-title"><span>发布记录</span><span class="sec-hint">${posts.length} 条 · 最新快照默认展示</span></div>
      <div class="posts-wrap">
        <table class="pmini">
          <thead><tr><th>平台</th><th>发布</th><th>原创</th><th>状态</th><th>最新</th><th>同步组</th></tr></thead>
          <tbody>
            ${posts.map((p) => `<tr data-post="${p.id}">
              <td>${chip(p.platform)}</td>
              <td>${T.fmtDateTime(p.t)}</td>
              <td>${p.is_original ? "原创" : "转载"}</td>
              <td>${statusTxt(p.status)}</td>
              <td>${latestTxt(p)}</td>
              <td>${syncDot(p)}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>

      <div class="sec-title"><span>诊断</span><span class="sec-hint">只陈述算出来的事实</span></div>
      <div class="diag-list">
        <div class="diag-item ${stats.viewPct >= 60 ? "good" : (stats.viewPct >= 40 ? "warn" : "bad")}">
          <span class="sign">${stats.viewPct >= 60 ? "▲" : (stats.viewPct >= 40 ? "◆" : "▼")}</span>
          <div><b>平台覆盖 ${platforms.length} 个</b><p>${esc(T.platformName(main.platform))} 主平台播放 ${T.fmtNum(main.view)}，处于全量作品 ${T.fmtNum(stats.viewPct)} 分位。${platforms.length > 1 ? "其余平台播放分开列，不做合计。" : "当前只有单平台记录。"}</p></div>
        </div>
        <div class="diag-item ${stats.c5Pct >= 60 ? "good" : (stats.c5Pct >= 40 ? "warn" : "bad")}">
          <span class="sign">${stats.c5Pct >= 60 ? "▲" : (stats.c5Pct >= 40 ? "◆" : "▼")}</span>
          <div><b>留存与完播</b><p>2 秒留住 ${T.fmtPct(main.stay)}，${T.fmtNum(stats.stayPct)} 分位；5 秒完播 ${T.fmtPct(main.c5)}，${T.fmtNum(stats.c5Pct)} 分位；完播 ${T.fmtPct(main.comp)}，${T.fmtNum(stats.compPct)} 分位。</p></div>
        </div>
        <div class="diag-item ${conflict ? (conflict.level === "red" ? "bad" : "warn") : "good"}">
          <span class="sign">${conflict ? "!" : "▲"}</span>
          <div><b>${conflict ? "同步发布冲突" : "发布节奏"}</b><p>${conflict ? `同一作品 24 小时内发布 ${conflict.count} 个平台，规则判定为${conflict.level === "red" ? "多平台同步" : "同步发布"}。` : `未命中 24 小时内多平台同步规则。`}</p></div>
        </div>
      </div>

      <div class="work-actions">
        <button class="btn" data-act="split">拆出记录</button>
        <button class="btn" data-act="snap">补录快照</button>
        <button class="btn primary" data-act="checkup">打开体检卡</button>
      </div>`;
  }

  function checkupHTML(post) {
    const work = T.workById(post.work_id);
    if (!work) return workDetailHTML(null);
    const platforms = Array.from(new Set(work.posts.map((p) => p.platform)));
    const cps = ["T24h", "T72h", "T7d"];
    let cp = S.checkPoint || T.latestCheckpoint(post) || "T24h";
    if (!T.D.snapshots.some((s) => s.post_id === post.post_id && s.checkpoint === cp)) cp = T.latestCheckpoint(post) || "";
    const cu = T.checkup(post, cp);
    const bars = cu.dims.map((d) => {
      const color = d.status === "good" ? "good" : (d.status === "warn" ? "warn" : (d.status === "bad" ? "bad" : "na"));
      const w = d.pct == null ? 2 : Math.max(2, Math.min(100, d.pct));
      const valTxt = d.value == null ? "—" : T.fmtPct(d.value, d.key === "subRate" ? 2 : 1);
      return `<div class="check-row">
        <div class="check-lab"><b>${esc(d.label)}</b><span>${valTxt}</span></div>
        <div class="check-bar"><i class="${color}" style="width:${w}%"></i><em></em></div>
        <div class="check-pct ${color}">${d.pct == null ? "样本不足" : "P" + d.pct}</div>
        <div class="check-sample">${d.sample < 10 ? "样本 " + d.sample + " 条" : "同平台同类型 " + d.sample + " 条"}</div>
      </div>`;
    }).join("");
    return `
      <div class="detail-head">
        <button class="mini-btn" data-act="backwork">← 作品详情</button>
        <span class="crumb">单条体检卡</span>
      </div>
      <div class="check-head">
        <div class="check-title">${esc(work.title)}</div>
        <div class="check-meta">${T.fmtDateTime(post.t)} · ${esc(work.content_type)} · ${post.status === "deleted" ? '<span class="status bad">已删除</span>' : ""}</div>
      </div>
      <div class="sec-title"><span>平台</span><span class="sec-hint">只有这个作品有的平台才可点</span></div>
      <div class="plat-tabs">
        ${platforms.map((pl) => {
          const p = work.posts.find((x) => x.platform === pl);
          return `<button data-post="${p.id}" class="${p.id === post.id ? "on" : ""}">${dot(pl)}${esc(T.platformName(pl))}</button>`;
        }).join("")}
      </div>
      <div class="sec-title"><span>快照时点</span><span class="sec-hint">默认最新，缺的时点标待补</span></div>
      <div class="snap-tabs">
        ${cps.map((x) => {
          const has = T.D.snapshots.some((s) => s.post_id === post.post_id && s.checkpoint === x);
          return `<button data-snap="${x}" class="${x === cp ? "on" : ""}" ${has ? "" : "disabled"}>${x}${has ? "" : " 待补"}</button>`;
        }).join("")}
      </div>
      <div class="check-bars">${bars}</div>
      <div class="check-note">分位基准：同平台、同内容类型、近 30 条作品。60 分位以上绿，40 到 60 黄，40 以下红，样本少于 10 条灰。</div>
      <div class="conclusion">
        <b>一句结论</b>
        <p>${esc(cu.conclusion)}</p>
      </div>
      <div class="test-note">
        <b>下次测试</b>
        <p>${esc(cu.test)}</p>
      </div>
      <div class="check-foot">当前读取 ${cp || "无"} 快照。结论只来自规则计算与真实数字。</div>`;
  }

  function strategyHTML(list) {
    const s = T.strategy(list);
    const tp = T.topics(list);
    const a = s.a || {};
    const score = Math.max(0, Math.min(100, Math.round((a.comp || 0) * 55 + (a.inter || 0) * 220 + (a.sub10k || 0) * 0.9)));
    const level = score >= 72 ? "可放量" : (score >= 52 ? "稳住基本盘" : "先修开头");
    const rows = (s.conclusions || []).map((d, i) => ({ t: d.t, d: d.d, tone: i === 0 ? "good" : (i === 1 ? "warn" : "bad") }));
    const bars = [
      { k: "完播", v: (a.comp || 0) * 100, n: T.fmtPct(a.comp) },
      { k: "互动", v: Math.min(100, (a.inter || 0) * 100 * 3), n: T.fmtPct(a.inter, 2) },
      { k: "涨粉", v: Math.min(100, (a.sub10k || 0) * 2), n: (a.sub10k || 0).toFixed(1) }
    ];
    const topics = tp.topics || [];
    const todos = (tp.hooks || []).slice(0, 3);
    return `
      <div class="side-head"><div><span class="crumb">账号策略</span><h2>${esc(level)}</h2></div><span class="score">${score}<i>分</i></span></div>
      <div class="side-cue">按当前筛选的 ${list.length} 条记录计算，不跨平台求播放总和</div>
      <div class="sec-title"><span>下一阶段重点</span></div>
      <div class="strategy-box"><b>${esc(rows[0] ? rows[0].t : '先把开头三秒做扎实')}</b><p>${esc(rows[0] ? rows[0].d : '当前样本不足，先补足同一平台、同一内容类型的记录。')}</p></div>
      <div class="sec-title"><span>结构诊断</span></div>
      <div class="diag-list">
        ${rows.map((d) => `<div class="diag-item ${d.tone}"><span class="sign">${d.tone === "good" ? "▲" : (d.tone === "warn" ? "◆" : "▼")}</span><div><b>${esc(d.t)}</b><p>${esc(d.d)}</p></div></div>`).join("")}
      </div>
      <div class="sec-title"><span>结构分布</span><span class="sec-hint">完播 / 互动 / 涨粉</span></div>
      <div class="mini-bars">${bars.map((r) => `<div class="bar-row"><span>${r.k}</span><div class="b"><i style="width:${Math.max(2, Math.min(100, r.v))}%"></i></div><b>${r.n}</b></div>`).join("")}</div>
      <div class="sec-title"><span>题材机会</span></div>
      <div class="topic-list">
        ${topics.map((t, i) => `<div class="topic-row"><span class="t-ix">${String(i + 1).padStart(2, "0")}</span><div><b>${esc(t.t)}</b><p>${esc(t.d)}</p></div><span class="t-badge ${i === 0 ? "good" : "warn"}">${i === 0 ? "优先" : "可测"}</span></div>`).join("")}
      </div>
      <div class="sec-title"><span>可执行清单</span></div>
      <div class="todo-list">${todos.map((x) => `<div><i></i><span>${esc(x)}</span></div>`).join("")}</div>
      <div class="side-foot">规则计算，不含 AI 自动诊断，不自动发布。</div>`;
  }

  function dayPanelHTML() {
    const key = S.calDay;
    if (!key) {
      return `<div class="side-head"><div><span class="crumb">发布日历</span><h2>选一天看记录</h2></div></div>
        <div class="side-cue">月视图里黄边是 2 平台同步，红边是 3 平台及以上，灰底是连续两天没有发布。</div>
        <div class="cal-help">
          <div><b>怎么读</b><p>每格最多显示 3 个作品缩略，超出显示加 N。平台用小圆点表示，点击某天在右侧看当天作品与发布记录。</p></div>
          <div><b>工具只提示</b><p>冲突只陈述事实和风险，不自动改排期，不自动发布。具体规则以各平台当期政策为准。</p></div>
        </div>`;
    }
    const [y, m, d] = key.split("-").map(Number);
    const dayStart = Math.floor(new Date(y, m - 1, d).getTime() / 1000);
    const dayEnd = dayStart + 86400;
    const posts = T.videos.filter((p) => p.t >= dayStart && p.t < dayEnd);
    const works = [];
    const seen = {};
    posts.forEach((p) => {
      if (seen[p.work_id]) return;
      seen[p.work_id] = 1;
      const w = T.workById(p.work_id);
      if (w) works.push(w);
    });
    const cg = T.conflictGroups().filter((c) => c.date === key);
    const conflicts = cg;
    return `
      <div class="side-head"><div><span class="crumb">${y} 年 ${m} 月</span><h2>${d} 日发布</h2></div><span class="score">${posts.length}<i>条</i></span></div>
      <div class="side-cue">${works.length} 个作品 · ${posts.length} 条发布记录${conflicts.length ? " · " + conflicts.length + " 组冲突" : ""}</div>
      ${conflicts.map((c) => `<div class="conflict-mini ${c.level}"><b>${c.level === "red" ? "多平台同步" : "同步发布"}</b><p>${esc(c.text)}</p></div>`).join("")}
      <div class="day-list">
        ${posts.map((p) => {
          const w = T.workById(p.work_id) || {};
          const x = T.postAt(p, "latest") || {};
          return `<div class="day-item" data-work="${p.work_id}" data-post="${p.post_id}">
            <div class="day-cover">${esc((w.work_id || "??").slice(-2))}</div>
            <div class="day-main"><b>${esc(T.shorten(w.title || "（演示）未命名作品", 22))}</b><span>${chip(p.platform)} ${T.fmtDateTime(p.t).split(" ")[1]} · ${p.status === "deleted" ? "已删除" : (p.is_original ? "原创" : "转载")}</span></div>
            <em>${T.fmtNum(x.view)}</em>
          </div>`;
        }).join("") || `<div class="empty-mini">这一天没有发布记录</div>`}
      </div>
      <div class="side-foot">播放按平台分行，不做跨平台合计。</div>`;
  }

  function renderSide(list) {
    if (!sideBody) return;
    const cue = $("#sideCue");
    if (S.mode === "calendar") {
      sideBody.innerHTML = dayPanelHTML();
      if (cue) cue.textContent = "发布日历 · 当天作品与发布记录";
      syncDiagTabs();
      return;
    }
    if (S.tab === "strategy") {
      sideBody.innerHTML = strategyHTML(list);
      if (cue) cue.textContent = "账号策略 · 规则计算";
      syncViewTabs();
      return;
    }
    if (S.sideMode === "checkup") {
      const p = T.postById(S.selPostId);
      sideBody.innerHTML = p ? checkupHTML(p) : workDetailHTML(T.workById(S.selWorkId));
      if (cue) cue.textContent = "单条体检卡 · 五段指标对历史分位";
    } else {
      sideBody.innerHTML = workDetailHTML(T.workById(S.selWorkId));
      if (cue) cue.textContent = "作品详情 · 平台贡献与发布记录";
    }
    syncViewTabs();
  }

  function syncDiagTabs() {
    $$("#diagTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  }

  /* ------------------------------------------------------------------ */
  /* 发布日历                                                           */
  /* ------------------------------------------------------------------ */

  function ymNow() {
    const d = new Date(T.NOW * 1000);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function shiftYm(ym, delta) {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function renderCalendar() {
    const wrap = $("#calendarWrap");
    if (!wrap) return;
    if (!S.calYm) S.calYm = ymNow();
    const [y, m] = S.calYm.split("-").map(Number);
    const view = T.calendarData(y, m);
    const conflictGroups = T.conflictGroups();
    const conflictCount = conflictGroups.filter((c) => String(c.date).slice(0, 7) === S.calYm).length;
    const gapDays = view.stats.gaps;
    $("#calMonth").textContent = `${y} 年 ${m} 月`;
    $("#calStats").textContent = `作品 ${view.stats.works} · 发布记录 ${view.stats.posts} · 冲突 ${conflictCount} · 断更 ${gapDays} 天`;

    $("#calGrid").innerHTML = view.days.map((c) => {
      if (c.blank) return `<div class="cal-cell blank"></div>`;
      const d = new Date(c.key + "T00:00:00+08:00");
      const inMonth = d.getMonth() + 1 === m;
      const conflicts = conflictGroups.filter((g) => g.date === c.key);
      const level = conflicts.reduce((lv, x) => x.level === "red" ? "red" : (lv === "red" ? lv : "yellow"), "");
      const items = (c.works || []).slice(0, 3).map((w) => {
        const p = (c.posts || []).find((x) => x.work_id === w.work_id) || {};
        const c1 = "#E8EEF5", c2 = "#D8E7E1";
        return `<div class="cal-item" data-work="${w.work_id}" title="${esc(w.title)}">
          <i class="cal-thumb" style="background:linear-gradient(135deg,${c1},${c2})">${esc(w.work_id.slice(-2))}</i>
          <span>${esc(T.shorten(w.title, 8))}</span></div>`;
      }).join("");
      const more = (c.works || []).length > 3 ? `<div class="cal-more">加 ${c.works.length - 3}</div>` : "";
      const plats = Array.from(new Set((c.posts || []).map((p) => p.platform)));
      return `<div class="cal-cell ${inMonth ? "" : "out"} ${c.gap ? "gap" : ""} ${level ? "conf-" + level : ""} ${S.calDay === c.key ? "sel" : ""}" data-day="${c.key}">
        <div class="cal-day"><b>${d.getDate()}</b>${c.gap ? `<span class="gap-tag">断更</span>` : ""}${level ? `<span class="conf-tri" title="同步发布冲突">▲</span>` : ""}</div>
        <div class="cal-items">${items}${more}</div>
        <div class="cal-dots">${plats.map((p) => dot(p)).join("")}</div>
      </div>`;
    }).join("");

    if ($("#calGrid")) {
      $$("#calGrid .cal-item").forEach((el) => el.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = el.dataset.work;
        if (id) selectWork(id, true);
      }));
    }
    wrap.hidden = S.mode !== "calendar";
    syncViewTabs();
  }

  /* ------------------------------------------------------------------ */
  /* 榜单                                                               */
  /* ------------------------------------------------------------------ */

  function rankVal(w, key) {
    const m = w.main || {};
    if (key === "title") return w.title;
    if (key === "t") return w.first_at;
    if (key === "dur") return w.dur || 0;
    if (key === "inter") return m.inter || 0;
    if (key === "sub") return m.sub10k || 0;
    return m[key] == null ? -1 : m[key];
  }

  function renderRank() {
    if (!rankBody) return;
    let list = T.works.filter((w) => (S.cat === "全部" || w.cat === S.cat));
    const q = ($("#rankQ") && $("#rankQ").value || "").trim().toLowerCase();
    if (q) list = list.filter((w) => (w.title || "").toLowerCase().indexOf(q) >= 0);
    const dir = S.sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (S.sort === "title") return dir * String(rankVal(a, S.sort)).localeCompare(String(rankVal(b, S.sort)));
      return dir * (rankVal(b, S.sort) - rankVal(a, S.sort));
    });
    const maxV = Math.max(1, ...list.map((w) => (w.main && w.main.view) || 0));
    rankBody.innerHTML = list.map((w) => {
      const m = w.main || {};
      const plats = w.posts.map((p) => p.platform);
      const bar = `<div class="rbar"><i style="width:${Math.max(2, (m.view || 0) / maxV * 100)}%"></i></div>`;
      return `<tr data-id="${w.work_id}">
        <td><div class="rtitle-row"><span class="rcover">${esc(w.work_id.slice(-2))}</span><div><div class="rtitle">${esc(T.shorten(w.title, 40))} ${plats.map((p) => dot(p)).join("")}</div><div class="rmeta">${esc(w.content_type)} · ${plats.length} 平台 · ${w.work_id}</div></div></div></td>
        <td class="num">${T.fmtDate(w.first_at).slice(5)}</td>
        <td class="num">${T.fmtDur(w.dur)}</td>
        <td class="num">${bar}<span>${T.fmtNum(m.view)}</span></td>
        <td class="num">${T.fmtPct(m.stay)}</td>
        <td class="num">${T.fmtPct(m.c5)}</td>
        <td class="num">${T.fmtPct(m.comp)}</td>
        <td class="num">${T.fmtPct(m.inter)}</td>
        <td class="num">${T.fmtNum(m.sub10k)}</td>
        <td class="num">${T.fmtNum(m.home)}</td>
      </tr>`;
    }).join("") || `<tr><td colspan="10" class="empty">没有匹配作品</td></tr>`;
    $$("tr[data-id]", rankBody).forEach((tr) => tr.addEventListener("click", () => selectWork(tr.dataset.id, true)));
    $$(".rtitle", rankBody).forEach((el) => el.setAttribute("title", el.textContent.trim()));
    const tag = $("#rankTag");
    if (tag) tag.textContent = `${list.length} 个作品 / ${T.videos.length} 条发布记录`;
    const mc = $("#mergeCandCount");
    if (mc) mc.textContent = String(T.mergeCandidates().length);
  }

  /* ------------------------------------------------------------------ */
  /* 爆款基因                                                           */
  /* ------------------------------------------------------------------ */

  function renderGene(list) {
    const chart = $("#geneChart");
    if (!chart) return;
    const byCat = T.byCat(list);
    const byDur = T.byDur(list);
    const rows = S.geneDim === "cat" ? byCat : byDur;
    if (window.Charts && Charts.dualBars) {
      chart.innerHTML = Charts.dualBars(rows, { w: 560, h: 132 });
    }
    const tag = $("#geneTag");
    if (tag) tag.textContent = S.geneDim === "cat" ? "内容题材 × 表现" : "时长区间 × 表现";
    const sum = $("#geneNote");
    if (sum) {
      const top = rows.slice().sort((a, b) => b.comp - a.comp)[0];
      sum.textContent = top
        ? `样本 ${rows.reduce((s, x) => s + x.n, 0)} 个作品 · 完播最高「${top.key}」${T.fmtPct(top.comp)} · 涨粉 ${top.sub10k.toFixed(1)} 人/万播`
        : "样本不足";
    }
  }

  /* ------------------------------------------------------------------ */
  /* 作品归并 / 拆分 / 补录快照                                          */
  /* ------------------------------------------------------------------ */

  function closeModals() {
    ["mergeModal", "splitModal", "snapModal"].forEach((id) => { const el = document.getElementById(id); if (el) el.hidden = true; });
  }

  function openMergeModal(workId) {
    const modal = $("#mergeModal");
    if (!modal) return;
    const current = workId ? T.workById(workId) : null;
    const cands = T.mergeCandidates();
    const body = $("#mergeBody");
    const targets = current ? T.works
      .filter((w) => w.work_id !== current.work_id)
      .map((w) => ({ w, s: T.simScore(current, w) }))
      .sort((a, b) => b.s - a.s).slice(0, 6) : [];

    body.innerHTML = `
      ${current ? `<div class="merge-current"><span class="crumb">当前作品</span><b>${esc(current.title)}</b><em>${current.work_id} · ${current.posts.length} 条记录</em></div>
        <div class="merge-sub">选择要并入的作品。系统会按最早发布时间保留作品编号，并把当前记录并入目标作品。</div>
        <div class="merge-targets">${targets.map((t) => `<div class="mt-row"><div><b>${esc(t.w.title)}</b><span>${t.w.work_id} · ${t.w.posts.length} 条 · 相似度 ${t.s.toFixed(2)}</span></div><button class="mini-btn" data-merge-into="${t.w.work_id}">并入</button></div>`).join("") || `<div class="empty-mini">没有可并入的作品</div>`}</div>` : ""}
      <div class="sec-title"><span>待确认归并候选</span><span class="sec-hint">0.85 以上自动归并，0.60 到 0.85 人工确认</span></div>
      <div class="cand-list">${cands.map((c) => `<div class="cand-row">
        <div class="cand-main"><b>${esc(c.a.title)}</b><span>${esc(c.b.title)}</span><em>${c.a.work_id} / ${c.b.work_id} · 相似度 ${c.score.toFixed(3)} · ${esc(c.reason || "同类型同题材")}</em></div>
        <button class="mini-btn" data-merge-pair="${c.a.work_id}|${c.b.work_id}">合并两条</button>
      </div>`).join("") || `<div class="empty-mini">当前没有 0.60 以上候选</div>`}</div>`;
    renderAudit();
    modal.hidden = false;
  }

  function openSplitModal(workId) {
    const w = T.workById(workId);
    const modal = $("#splitModal");
    if (!w || !modal) return;
    $("#splitBody").innerHTML = w.posts.map((p) => `<div class="split-row">
      <div><b>${esc(T.platformName(p.platform))}</b><span>${T.fmtDateTime(p.t)} · ${T.fmtNum(p.view)} 播放 · ${p.id}</span></div>
      <button class="mini-btn" data-split="${p.id}" ${w.posts.length < 2 ? "disabled" : ""}>拆出</button>
    </div>`).join("");
    $("#splitMeta").textContent = `当前 ${w.posts.length} 条发布记录，拆出一条会成为独立作品`;
    modal.hidden = false;
  }

  const SNAP_FIELDS = [
    ["view", "播放/阅读"], ["c2", "2 秒跳出率 %"], ["c5", "5 秒完播率 %"], ["comp", "完播率 %"],
    ["avg", "平均观看秒"], ["like", "点赞"], ["cmt", "评论"], ["fav", "收藏"], ["shr", "分享"], ["sub", "涨粉"], ["home", "主页访问"]
  ];

  function openSnapModal(workId) {
    const w = T.workById(workId);
    const modal = $("#snapModal");
    if (!w || !modal) return;
    const sel = $("#snapPost");
    sel.innerHTML = w.posts.map((p) => `<option value="${p.id}">${esc(T.platformName(p.platform))} · ${T.fmtDateTime(p.t)} · ${p.id}</option>`).join("");
    $("#snapFields").innerHTML = SNAP_FIELDS.map(([k, label]) => `<label>${label}<input data-f="${k}" type="number" step="any" placeholder="留空＝该平台没有"></label>`).join("");
    sel.onchange = fillSnap;
    $("#snapPoint").onchange = fillSnap;
    fillSnap();
    modal.hidden = false;
  }

  function fillSnap() {
    const pid = $("#snapPost").value;
    const cp = $("#snapPoint").value;
    const post = T.postById(pid);
    if (!post) return;
    const snap = T.D.snapshots.find((s) => s.post_id === pid && s.checkpoint === cp);
    $$("#snapFields input").forEach((inp) => {
      const k = inp.dataset.f;
      const v = snap ? snap[k] : null;
      if (k === "c2" || k === "c5" || k === "comp") inp.value = T.isNum(v) ? (v * 100).toFixed(1) : "";
      else inp.value = T.isNum(v) ? v : "";
    });
  }

  function saveSnap() {
    const pid = $("#snapPost").value;
    const cp = $("#snapPoint").value;
    const obj = { snapshot_id: "S-" + Date.now(), post_id: pid, checkpoint: cp, captured_at: Math.floor(Date.now() / 1000) };
    $$("#snapFields input").forEach((inp) => {
      const k = inp.dataset.f;
      const raw = inp.value.trim();
      if (!raw) { obj[k] = null; return; }
      const v = parseFloat(raw);
      if (!isFinite(v)) { obj[k] = null; return; }
      obj[k] = (k === "c2" || k === "c5" || k === "comp") ? v / 100 : v;
    });
    if (!T.isNum(obj.view)) { toast("播放或阅读必须填数字", "bad"); return; }
    T.addSnapshot(pid, cp, obj);
    toast("快照已写入本地演示数据");
    $("#snapModal").hidden = true;
    renderSide(T.currentList());
    renderStage(T.currentList());
    renderRank();
  }

  function renderAudit() {
    const box = $("#auditList");
    if (!box) return;
    const rows = T.audit();
    const actName = { merge: "合并", split: "拆分" };
    box.innerHTML = rows.length ? rows.slice(-12).reverse().map((a) => `<div class="audit-row"><span>${esc(T.fmtDateTime(Math.floor(Number(a.at) / 1000)))}</span><b>${esc(actName[a.action] || a.action)}</b><em>${esc(a.from)} → ${esc(a.to)}</em></div>`).join("") : `<div class="empty-mini">还没有合并或拆分记录</div>`;
  }

  function mergePair(aId, bId) {
    const a = T.workById(aId), b = T.workById(bId);
    if (!a || !b) return;
    const target = a.first_at <= b.first_at ? a : b;
    const source = a.first_at <= b.first_at ? b : a;
    T.mergeWorks(source.work_id, target.work_id);
    toast(`已合并 ${source.work_id} 到 ${target.work_id}，可撤销需重置演示数据`);
    openMergeModal();
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* CSV 补录（自动建作品，旧表头兼容）                                  */
  /* ------------------------------------------------------------------ */

  function parseCSV(text) {
    const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
    if (!lines.length) return [];
    const head = lines.shift().split(",").map((s) => s.trim());
    return lines.map((line) => {
      const parts = line.split(",").map((s) => s.trim());
      const row = {};
      head.forEach((h, i) => { row[h] = parts[i] == null ? "" : parts[i]; });
      return row;
    });
  }

  function normRate(raw) {
    if (raw == null || String(raw).trim() === "") return null;
    const v = parseFloat(raw);
    if (!isFinite(v)) return null;
    return v > 1 ? v / 100 : v;
  }

  function normNum(raw) {
    if (raw == null || String(raw).trim() === "") return null;
    const v = parseFloat(raw);
    return isFinite(v) ? v : null;
  }

  function normDur(raw) {
    if (raw == null || String(raw).trim() === "") return null;
    const txt = String(raw).trim();
    if (txt.indexOf(":") >= 0) {
      const parts = txt.split(":").map((x) => parseFloat(x));
      if (parts.length === 2 && parts.every(isFinite)) return Math.round((parts[0] * 60 + parts[1]) * 1000);
      if (parts.length === 3 && parts.every(isFinite)) return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
    }
    const v = parseFloat(txt);
    return isFinite(v) ? Math.round(v) : null;
  }

  function relTime(s) {
    if (!s) return T.NOW - 3600;
    const str = String(s).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      const d = new Date(str.replace(/\s+/, "T") + "+08:00");
      return isNaN(d.getTime()) ? T.NOW - 3600 : Math.floor(d.getTime() / 1000);
    }
    const d2 = new Date(str);
    return isNaN(d2.getTime()) ? T.NOW - 3600 : Math.floor(d2.getTime() / 1000);
  }

  function applyCSV(text) {
    const rows = parseCSV(text);
    if (!rows.length) { toast("没有解析到有效行", "bad"); return; }
    const stamp = Date.now();
    let wSeq = Math.max(0, ...T.D.works.map((w) => parseInt(String(w.work_id).replace(/^W/, ""), 10) || 0)) + 1;
    let pSeq = Math.max(0, ...T.D.videos.map((p) => parseInt(String(p.post_id || p.id).replace(/^P/, ""), 10) || 0)) + 1;
    rows.forEach((r, i) => {
      const t = relTime(r.date || r.t || r.shijian);
      const workId = "W" + String(wSeq + i).padStart(4, "0");
      const postId = "P" + String(pSeq + i).padStart(4, "0");
      const title = (r.title || r.biaoti || "演示补录作品 " + (i + 1)).slice(0, 80);
      const dur = normDur(r.dur || r.duration || r.shichang) || 0;
      const view = normNum(r.view || r.bofang || r.play);
      const platform = (r.platform || "douyin").trim();
      const metrics = {
        c2: normRate(r.c2 || r.retain2 || r.miao2),
        c5: normRate(r.c5 || r.win5 || r.miao5),
        comp: normRate(r.comp || r.wanbo),
        avg: normNum(r.avg),
        like: normNum(r.like),
        cmt: normNum(r.cmt),
        fav: normNum(r.fav),
        shr: normNum(r.shr),
        sub: normNum(r.sub),
        home: normNum(r.home)
      };
      const video = {
        id: "csv-" + (stamp + i), post_id: postId, work_id: workId, platform,
        t, title, desc: r.desc || "演示补录，仅本地",
        dur, view,
        c2: metrics.c2, c5: metrics.c5, comp: metrics.comp, avg: metrics.avg,
        prop: null, like: metrics.like, cmt: metrics.cmt, fav: metrics.fav, shr: metrics.shr,
        sub: metrics.sub, unsub: null, home: metrics.home, fan: null,
        status: "published", is_original: true, sync_group: null, source_url: null, _csv: true
      };
      const work = {
        work_id: workId, title, first_at: t, content_type: (r.content_type || r.type || "口播"),
        topic_tags: [], dur, cover_hash: null, status: "active", merged_into: null, _csv: true
      };
      T.D.videos.push(video);
      T.D.works.push(work);
      T.D.snapshots.push(Object.assign({ snapshot_id: "S-CSV-" + (stamp + i), post_id: postId, checkpoint: "T7d", captured_at: Math.floor(t) + 7 * 86400 }, metrics, { view }));
    });
    T.rebuild();
    S.range = "all";
    $$("#rangeSeg button").forEach((b) => b.classList.toggle("on", b.dataset.range === "all"));
    S.selWorkId = "W" + String(wSeq).padStart(4, "0");
    S.selPostId = "P" + String(pSeq).padStart(4, "0");
    S.sideMode = "work";
    initCatSelect();
    renderAll();
    $("#csvModal").hidden = true;
    toast(`已补录 ${rows.length} 条，并自动生成作品与 T7d 快照`);
  }

  function openCsvModal() {
    const m = $("#csvModal");
    const ta = $("#csvMd");
    if (!m || !ta) return;
    ta.placeholder = "date,title,dur,view,c2,c5,comp,sub\n" +
      "2026-06-01 10:00,演示作品 A,58,100000,0.35,0.28,0.12,20\n" +
      "可选列 platform（douyin/xhs/channels/bilibili/kuaishou），缺省 douyin";
    m.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* 复盘简报 / 纯净模式                                                 */
  /* ------------------------------------------------------------------ */

  function briefHTML() {
    const list = T.currentList();
    const b = T.briefing(list);
    const postRows = T.platformBreakdown(T.currentWorks());
    const bars = (rows) => rows.map((r) => `<div class="bar-row"><span>${esc(r.k)}</span><div class="b"><i style="width:${Math.max(2, r.v)}%"></i></div><b>${r.n}</b></div>`).join("");
    return `<div class="brief-hero"><span class="crumb">复盘简报 · 演示版</span><h2>${esc(b.sum)}</h2><div class="brief-sub">${esc(b.prior)}</div></div>
      <div class="brief-grid">
        <div class="brief-card"><b>播放（按平台）</b>${postRows.map((r) => `<div class="plat-row">${dot(r.platform)}<span>${esc(T.platformName(r.platform))}</span><b>${T.fmtNum(r.view)}</b><em>${r.posts} 条</em></div>`).join("") || "—"}<p class="note">${PLATFORM_NOTE}，仅看单平台。</p></div>
        <div class="brief-card"><b>本段变化</b>${bars(b.deltas)}</div>
        <div class="brief-card"><b>结构分布</b>${bars(b.bars)}</div>
        <div class="brief-card"><b>可复用结论</b><div class="brief-list">${b.findings.map((x) => `<div><i></i><span>${esc(x)}</span></div>`).join("")}</div></div>
        <div class="brief-card wide"><b>下一阶段动作</b><div class="brief-actions">${b.actions.map((x) => `<span>${esc(x)}</span>`).join("")}</div></div>
      </div>`;
  }

  function openBrief() {
    const m = $("#briefModal");
    if (!m) return;
    const md = T.briefing(T.currentList());
    $("#briefMd").textContent = md;
    $("#briefMeta").textContent = `${T.D.meta.account || "演示账号"} · ${T.fmtDateTime(T.D.meta.fetchedAt / 1000)}`;
    m.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* 交互                                                               */
  /* ------------------------------------------------------------------ */

  function selectWork(id, fly) {
    const w = T.workById(id);
    if (!w) return;
    S.selWorkId = w.work_id;
    S.selPostId = "";
    S.sideMode = "work";
    S.tab = "single";
    S.checkPoint = "";
    syncDiagTabs();
    renderSide(T.currentList());
    updateStageInfo(w.work_id);
    if ($("#viewTabs")) syncViewTabs();
    if (fly && window.Stage && Stage.ready && !Stage.fail && S.mode === "overview") Stage.focus(S.dim === "platform" ? (w.main && w.main.id) : w.work_id);
  }

  function selectPost(id, fly) {
    const p = T.postById(id);
    if (!p) { selectWork(id, fly); return; }
    S.selPostId = p.id;
    S.selWorkId = p.work_id;
    S.sideMode = "checkup";
    S.tab = "single";
    S.checkPoint = T.latestCheckpoint(p) || "";
    renderSide(T.currentList());
    updateStageInfo(p.id);
    if (fly && window.Stage && Stage.ready && !Stage.fail && S.mode === "overview") Stage.focus(p.id);
  }

  function updateStageInfo(id) {
    const v = byId(id);
    if (!v) return;
    const tEl = $("#selTitle");
    const mEl = $("#selMeta");
    if (!tEl || !mEl) return;
    tEl.textContent = T.shorten(v.title, 26);
    if (v.posts) {
      const posts = v.posts;
      mEl.textContent = `${posts.length} 条发布 · 主平台 ${T.platformName(v.main.platform)} ${T.fmtNum(v.main.view)} 播放 · 完播 ${T.fmtPct(v.main.comp)}`;
    } else {
      mEl.textContent = `${T.platformName(v.platform)} ${T.fmtNum(v.view)} 播放 · 5 秒 ${T.fmtPct(v.c5)} · 完播 ${T.fmtPct(v.comp)}`;
    }
  }

  function renderMeta(list) {
    const syncEl = $("#syncMeta");
    if (syncEl) {
      syncEl.textContent = `${T.currentWorks().length} 个作品 · ${T.videos.length} 条发布记录 · ${T.D.meta.platforms.length} 个平台`;
    }
  }

  function renderAll() {
    const list = T.currentList();
    renderKpi(list);
    renderGene(list);
    renderRank();
    renderMeta(list);
    if (S.mode === "calendar") {
      renderCalendar();
      renderSide(list);
    } else {
      renderStage(list);
      renderSide(list);
    }
    syncViewTabs();
    renderConflictBadge();
  }

  function renderConflictBadge() {
    const groups = T.conflictGroups();
    const el = $("#conflictBadge");
    if (el) {
      el.innerHTML = `同步冲突 <b>${groups.length}</b>`;
      el.classList.toggle("hot", groups.length > 0);
    }
    const mc = $("#mergeCandCount");
    if (mc) mc.textContent = String(T.mergeCandidates().length);
  }

  function goCalendar(focusConflict) {
    S.mode = "calendar";
    if (!S.calYm) S.calYm = ymNow();
    S.sideMode = "day";
    S.calDay = "";
    $("#calendarWrap").hidden = false;
    $(".stage-wrap").style.display = "none";
    renderAll();
    if (focusConflict) {
      $$("#calGrid .cal-cell.conf-red, #calGrid .cal-cell.conf-yellow").forEach((el) => {
        el.classList.add("flash");
        setTimeout(() => el.classList.remove("flash"), 1800);
      });
    }
  }

  function goOverview() {
    S.mode = "overview";
    $("#calendarWrap").hidden = true;
    $(".stage-wrap").style.display = "";
    S.sideMode = "work";
    renderAll();
    setTimeout(() => { if (window.Stage && Stage.resize) Stage.resize(); }, 30);
  }

  function initCatSelect() {
    const sel = $("#catSel");
    if (!sel) return;
    const counts = {};
    T.works.forEach((w) => { counts[w.cat] = (counts[w.cat] || 0) + 1; });
    sel.innerHTML = `<option value="全部">全部题材</option>` + T.CAT_ORDER.filter((c) => counts[c]).map((c) => `<option value="${c}">${c} (${counts[c]})</option>`).join("");
    if (!T.CAT_ORDER.includes(S.cat)) S.cat = "全部";
    sel.value = S.cat;
  }

  function setPure(on) {
    S.pure = on;
    document.body.classList.toggle("pure", on);
    const sw = $("#pureSwitch");
    if (sw) sw.classList.toggle("on", on);
    setTimeout(() => { if (window.Stage && Stage.resize) Stage.resize(); }, 80);
    if (S.mode === "overview" && window.Stage) Stage.focus(S.selWorkId);
  }

  function syncLatest(list) {
    if (!T.D.meta || !T.D.meta.fetchedAt) return;
    const d = new Date(T.D.meta.fetchedAt);
    const stamp = $("#syncStamp");
    if (stamp) stamp.textContent = "数据截至 " + d.toLocaleString("zh-CN", { hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const head = $(".side-head h2");
    if (head && S.tab === "single" && S.sideMode === "work") head.textContent = "作品详情";
    const syncEl = $("#syncMeta");
    if (syncEl && syncEl.textContent.indexOf("演示") < 0) syncEl.textContent += " · 演示合成数据";
  }

  function bind() {
    $("#navSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.mode === "calendar") goCalendar(false); else goOverview();
    });
    $("#conflictBadge").addEventListener("click", () => goCalendar(true));

    $("#rangeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      S.range = b.dataset.range;
      $$("#rangeSeg button").forEach((x) => x.classList.toggle("on", x === b));
      renderAll();
      if (window.Stage) Stage.focus(S.selWorkId);
    });
    const q = $("#q");
    if (q) q.addEventListener("input", () => { S.q = q.value.trim(); renderAll(); });
    const cat = $("#catSel");
    if (cat) cat.addEventListener("change", () => { S.cat = cat.value; renderAll(); });

    document.addEventListener("click", (e) => {
      const v = e.target.closest("#viewTabs button");
      if (v) { setView(v.dataset.view); return; }
      const d = e.target.closest("#diagTabs button");
      if (d) {
        S.tab = d.dataset.tab;
        if (S.tab === "single" && S.selWorkId) {
          const w = T.workById(S.selWorkId);
          S.sideMode = "checkup";
          S.selPostId = S.selPostId || (w && w.main && w.main.id) || "";
          const p = T.postById(S.selPostId);
          S.checkPoint = p ? (T.latestCheckpoint(p) || "") : "";
        }
        renderSide(T.currentList());
        return;
      }
      const dim = e.target.closest("#dimSeg button");
      if (dim) {
        S.dim = dim.dataset.dim;
        S.view = "A";
        syncViewTabs();
        renderStage(T.currentList());
        renderRank();
        return;
      }
      const pt = e.target.closest("#pointSeg button");
      if (pt) {
        S.point = pt.dataset.point;
        syncViewTabs();
        renderAll();
        return;
      }
    });

    // 舞台区（动态重建，用区域委托）
    const stage = $("#stage");
    if (stage) stage.addEventListener("click", (e) => {
      const dim = e.target.closest("#dimSeg button");
      if (dim) { S.dim = dim.dataset.dim; S.view = "A"; syncViewTabs(); renderStage(T.currentList()); renderRank(); return; }
      const pt = e.target.closest("#pointSeg button");
      if (pt) { S.point = pt.dataset.point; syncViewTabs(); renderAll(); return; }
      const v = e.target.closest("#viewTabs button");
      if (v) { setView(v.dataset.view); return; }
    });

    $("#sideBody").addEventListener("click", (e) => {
      const ring = e.target.closest("#ringSeg button");
      if (ring) { S.ringMetric = ring.dataset.ring; renderSide(T.currentList()); return; }
      const plat = e.target.closest(".plat-tabs button[data-post]");
      if (plat) { selectPost(plat.dataset.post, true); return; }
      const snap = e.target.closest(".snap-tabs button[data-snap]");
      if (snap && !snap.disabled) { S.checkPoint = snap.dataset.snap; renderSide(T.currentList()); return; }
      const post = e.target.closest("tr[data-post]");
      if (post) { selectPost(post.dataset.post, true); return; }
      const act = e.target.closest("[data-act]");
      if (act) {
        const a = act.dataset.act;
        if (a === "backwork") { S.sideMode = "work"; renderSide(T.currentList()); return; }
        if (a === "merge") { openMergeModal(S.selWorkId); return; }
        if (a === "split") { openSplitModal(S.selWorkId); return; }
        if (a === "snap") { openSnapModal(S.selWorkId); return; }
        if (a === "checkup") {
          const w = T.workById(S.selWorkId);
          if (w && w.main) selectPost(w.main.id, true);
          return;
        }
      }
      const work = e.target.closest("[data-work]");
      if (work) selectWork(work.dataset.work, true);
    });

    $("#calGrid").addEventListener("click", (e) => {
      const cell = e.target.closest("[data-day]");
      if (!cell) return;
      S.calDay = cell.dataset.day;
      renderCalendar();
      renderSide(T.currentList());
    });
    $("#calPrev").addEventListener("click", () => { S.calYm = shiftYm(S.calYm || ymNow(), -1); S.calDay = ""; renderCalendar(); renderSide(T.currentList()); });
    $("#calNext").addEventListener("click", () => { S.calYm = shiftYm(S.calYm || ymNow(), 1); S.calDay = ""; renderCalendar(); renderSide(T.currentList()); });
    $("#calToday").addEventListener("click", () => { S.calYm = ymNow(); S.calDay = ""; renderCalendar(); renderSide(T.currentList()); });

    $("#rankQ").addEventListener("input", renderRank);
    $$("#rankTable th[data-sort]").forEach((th) => th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (S.sort === k) S.sortDir = S.sortDir === "desc" ? "asc" : "desc"; else { S.sort = k; S.sortDir = "desc"; }
      $$("#rankTable th[data-sort]").forEach((x) => { x.classList.remove("on"); if (x.dataset.sort === S.sort) x.classList.add("on"); });
      renderRank();
    }));

    $("#geneSwitch").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      S.geneDim = b.dataset.dim;
      $$("#geneSwitch button").forEach((x) => x.classList.toggle("on", x === b));
      renderGene(T.currentList());
    });

    $("#pureSwitch").addEventListener("click", () => setPure(!S.pure));
    $("#syncBtn").addEventListener("click", () => {
      renderAll();
      toast("演示数据快照已刷新（本地文件，无网络请求）");
    });
    $("#rankBig").addEventListener("click", () => {
      document.body.classList.toggle("bigrank");
      $("#rankBig").classList.toggle("on", document.body.classList.contains("bigrank"));
      if (window.Stage) Stage.resize();
    });
    $("#rankDense").addEventListener("click", () => {
      const on = !$("#rankBody").classList.contains("dense");
      $("#rankBody").classList.toggle("dense", on);
      $("#rankDense").classList.toggle("on", on);
    });

    $("#briefBtn").addEventListener("click", openBrief);
    $("#briefClose").addEventListener("click", () => { $("#briefModal").hidden = true; });
    $("#briefModal").addEventListener("click", (e) => { if (e.target === $("#briefModal")) $("#briefModal").hidden = true; });
    $("#copyBtn").addEventListener("click", () => {
      const txt = $("#briefMd").textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => toast("已复制到剪贴板"), () => toast("复制失败，请手动选择文本", "bad"));
      } else {
        const ta = document.createElement("textarea");
        ta.value = txt; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); toast("已复制到剪贴板"); } catch (err) { toast("复制失败，请手动选择文本", "bad"); }
        document.body.removeChild(ta);
      }
    });
    $("#downloadBtn").addEventListener("click", () => {
      const blob = new Blob([$("#briefMd").textContent], { type: "text/markdown;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "抖音创作者作战室-复盘简报.md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $("#csvBtn").addEventListener("click", openCsvModal);
    $("#csvClose").addEventListener("click", () => { $("#csvModal").hidden = true; });
    $("#csvModal").addEventListener("click", (e) => { if (e.target === $("#csvModal")) $("#csvModal").hidden = true; });
    $("#csvDo").addEventListener("click", () => applyCSV($("#csvMd").value));
    $("#csvFile").addEventListener("change", () => {
      const f = $("#csvFile").files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { $("#csvMd").value = rd.result; toast("已读入 " + f.name); };
      rd.readAsText(f);
    });

    $("#mergeCandBtn").addEventListener("click", () => openMergeModal(S.selWorkId));
    ["mergeClose", "mergeClose2"].forEach((id) => $("#" + id).addEventListener("click", () => { $("#mergeModal").hidden = true; }));
    $("#mergeModal").addEventListener("click", (e) => { if (e.target === $("#mergeModal")) $("#mergeModal").hidden = true; });
    $("#mergeModal").addEventListener("click", (e) => {
      const into = e.target.closest("[data-merge-into]");
      if (into) { mergePair(S.selWorkId, into.dataset.mergeInto); return; }
      const pair = e.target.closest("[data-merge-pair]");
      if (pair) {
        const ids = pair.dataset.mergePair.split("|");
        mergePair(ids[0], ids[1]);
      }
    });
    $("#auditReset").addEventListener("click", () => {
      if (PRISTINE) {
        T.D.works.length = 0;
        T.D.videos.length = 0;
        T.D.snapshots.length = 0;
        PRISTINE.works.forEach((w) => T.D.works.push(JSON.parse(JSON.stringify(w))));
        PRISTINE.videos.forEach((v) => T.D.videos.push(JSON.parse(JSON.stringify(v))));
        PRISTINE.snapshots.forEach((s) => T.D.snapshots.push(JSON.parse(JSON.stringify(s))));
      }
      T.clearAudit();
      T.rebuild();
      S.selWorkId = T.works[0] ? T.works[0].work_id : "";
      S.selPostId = "";
      S.sideMode = "work";
      S.checkPoint = "";
      closeModals();
      initCatSelect();
      renderAll();
      toast("已重置演示数据，回到生成器原始状态");
    });

    ["splitClose", "splitClose2"].forEach((id) => $("#" + id).addEventListener("click", () => { $("#splitModal").hidden = true; }));
    $("#splitModal").addEventListener("click", (e) => { if (e.target === $("#splitModal")) $("#splitModal").hidden = true; });
    $("#splitModal").addEventListener("click", (e) => {
      const b = e.target.closest("[data-split]");
      if (!b || b.disabled) return;
      const p = T.postById(b.dataset.split);
      if (p) {
        T.splitPost(p.work_id, p.post_id);
        toast("已拆出 " + p.id + " 为独立作品");
        $("#splitModal").hidden = true;
        S.sideMode = "work";
        renderAll();
      }
    });

    ["snapClose"].forEach((id) => $("#" + id).addEventListener("click", () => { $("#snapModal").hidden = true; }));
    $("#snapModal").addEventListener("click", (e) => { if (e.target === $("#snapModal")) $("#snapModal").hidden = true; });
    $("#snapSave").addEventListener("click", saveSnap);

    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModals(); });

    let rz;
    window.addEventListener("resize", () => {
      clearTimeout(rz);
      rz = setTimeout(() => { if (window.Stage) Stage.resize(); layoutCompass(); }, 80);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 启动                                                               */
  /* ------------------------------------------------------------------ */

  function boot() {
    if (S.range !== "all") S.range = "all";
    if (!S.dim) S.dim = "work";
    if (!S.point) S.point = "latest";
    if (!S.mode) S.mode = "overview";
    if (!S.ringMetric) S.ringMetric = "view";
    S.sideMode = "work";
    if (!S.calYm) S.calYm = ymNow();

    buildKpiCol();
    initCatSelect();
    bind();

    const first = T.works.filter((w) => w.status === "active")[0] || T.works[0];
    S.selWorkId = first ? first.work_id : "";
    S.selPostId = "";

    renderAll();
    updateStageInfo(S.selWorkId);
    syncLatest(T.currentList());
    $("#calendarWrap").hidden = true;
    setTimeout(() => { if (window.Stage) Stage.resize(); layoutCompass(); }, 60);
    setTimeout(() => { if (window.Stage) Stage.focus(S.selWorkId); }, 380);
  }

  window.UI = { render: renderAll, toast };

  document.addEventListener("DOMContentLoaded", boot);
})();
