/* UI 层：KPI、诊断仓、榜单、图表、弹窗与全部交互接线 */
(function () {
  const T = window.T, S = T.state;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.prototype.slice.call((el || document).querySelectorAll(s));
  const byId = (id) => T.videos.filter((v) => v.id === id)[0];

  let stageReady = false;
  let stageFail = false;
  let curBrief = '';
  const curVals = {};

  /* ---------------- 数值滚动动效 ---------------- */
  function animateNum(el, key, to, fmt, dur) {
    const prev = typeof curVals[key] === 'number' ? curVals[key] : 0;
    curVals[key] = to;
    if (!dur || Math.abs(to - prev) < 1e-9) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(prev + (to - prev) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------------- KPI 卡 ---------------- */
  const KPIS = [
    { k: 'views', name: '总播放量', unit: '次', f: (v) => T.fmtFull(v), better: 'up', cal: '区间内作品播放量求和（view_count）' },
    { k: 'c2', name: '平均 2 秒跳出率', unit: '', f: (v) => T.fmtPct(v), better: 'down', cal: '条均 bounce_rate_2s，越低越好' },
    { k: 'c5', name: '平均 5 秒完播率', unit: '', f: (v) => T.fmtPct(v), better: 'up', cal: '条均 completion_rate_5s' },
    { k: 'comp', name: '平均整体完播率', unit: '', f: (v) => T.fmtPct(v), better: 'up', cal: '条均 completion_rate' },
    { k: 'inter', name: '综合互动率', unit: '', f: (v) => T.fmtPct(v, 2), better: 'up', cal: '(赞+评+藏+转)/播放，区间汇总' },
    { k: 'sub10k', name: '每万播涨粉数', unit: '人', f: (v) => v.toFixed(1), better: 'up', cal: '涨粉合计/播放合计×10⁴' }
  ];

  function buildKpiCol() {
    const col = $('#kpiCol');
    col.innerHTML = KPIS.map((d) => `
      <div class="panel kpi${d.k === 'views' ? ' signature' : ''}" data-k="${d.k}">
        <div class="top">
          <span class="label">${d.name}</span>
          <span class="badge mid" data-badge>—</span>
        </div>
        <div class="val"><b class="tnum" data-val>0</b><span class="unit">${d.unit}</span></div>
        <div class="foot"><span class="delta flat" data-delta>—</span><span class="sparkslot" data-spark></span></div>
      </div>`).join('');
  }

  function baseAgg() {
    return { views: T.base.view, c2: T.base.c2, c5: T.base.c5, comp: T.base.comp, inter: T.base.interNr, sub10k: T.base.sub10k };
  }

  function renderKpi(list) {
    const a = T.agg(list);
    const prev = S.range === 'all' ? null : T.prevList();
    const ref = prev && prev.length ? T.agg(prev) : baseAgg();
    const refLabel = prev && prev.length ? '较上期' : '较账号均值';
    const from = list.length ? Math.min.apply(null, list.map((v) => v.t)) : T.NOW - 90 * 86400;

    KPIS.forEach((d) => {
      const card = $('.kpi[data-k="' + d.k + '"]');
      const cur = a[d.k], rv = ref[d.k] || 0;
      animateNum($('[data-val]', card), d.k, cur, d.f);

      const rel = rv ? (cur - rv) / Math.abs(rv) : 0;
      const improved = d.better === 'up' ? rel > 0 : rel < 0;
      const flat = Math.abs(rel) < 0.03;
      const isPct = d.k !== 'views' && d.k !== 'sub10k';
      const dv = isPct ? (cur - rv) * 100 : rel * 100;

      const badge = $('[data-badge]', card);
      badge.className = 'badge ' + (flat ? 'mid' : improved ? 'ok' : 'warn');
      badge.textContent = flat ? '持平' : improved ? '健康' : '预警';

      const delta = $('[data-delta]', card);
      delta.className = 'delta ' + (flat ? 'flat' : improved ? 'up' : 'down');
      const sign = dv > 0 ? '+' : '';
      delta.textContent = `${Math.abs(dv) < 0.05 && !isPct ? '—' : sign + dv.toFixed(isPct ? 1 : 0) + (isPct ? 'pp' : '%')} ${refLabel}`;

      const cal = $('.cal', card);
      if (cal) {
        const cov = { c2: 'c2n', c5: 'c5n', comp: 'compn' }[d.k];
        cal.textContent = d.cal + (cov ? ` · 有效 ${a[cov]}/${list.length} 条` : '');
      }

      const color = flat ? '#94A3B8' : improved ? '#07C160' : '#E11D48';
      const series = T.bucketSeries(list, d.k, from, T.NOW);
      $('[data-spark]', card).innerHTML = window.Charts.spark(series, { color: color, w: 84, h: 26 });
    });
  }

  /* ---------------- 舞台 ---------------- */
  function stageLegend(view) {
    const box = $('#stageLegend');
    const sw = (c) => `<i class="swatch" style="background:${c}"></i>`;
    if (view === 'A') {
      box.innerHTML = `<span>${sw('#07C160')}高完播</span><span>${sw('#94A3B8')}中位</span><span>${sw('#CBD5E1')}偏低</span><span>${sw('#E2E8F0')}<i class="swatch cap" style="background:#E11D48"></i>低留存·红帽</span><span>柱高＝播放量</span>`;
    } else if (view === 'B') {
      box.innerHTML = `<span>${sw('#C1D1EA')}区间留存</span><span>${sw('#E11D48')}最大断层</span><span>${sw('#07C160')}最终转化</span><span>宽度＝留存比例</span>`;
    } else {
      box.innerHTML = `<span>${sw('#2C6B8E')}地球 高完播</span><span>${sw('#A5482B')}火星 低留存</span><span>${sw('#E0CFA4')}土星 大播放</span><span>${sw('#C3C7CC')}月球 其余</span><span>体积＝播放量</span>`;
    }
    layoutCompass();
  }

  /* 图例太长时会撞上居中的方位罗盘：此时把罗盘挪到右下角、抬高一行避让 */
  function layoutCompass() {
    const box = $('#stageLegend'), cmp = $('#stageCompass');
    if (!box || !cmp) return;
    const go = () => {
      cmp.classList.remove('shift');
      if (document.body.classList.contains('pure')) return;
      const b = box.getBoundingClientRect(), c = cmp.getBoundingClientRect();
      if (b.width && c.width && b.right > c.left - 10) cmp.classList.add('shift');
    };
    if (window.requestAnimationFrame) requestAnimationFrame(go); else go();
  }

  function stageTitles(view, list) {
    const t = $('#stageTitle');
    t.textContent = (view === 'A' ? '视图 A · 作品能量柱'
      : view === 'B' ? '视图 B · 流量转化漏斗' : view === 'C' ? '视图 C · 爆款象限分布' : '') + '　·　' + list.length + ' 条';
  }

  function renderStageMetric(view, list) {
    const a = T.agg(list);
    const m = $('#stageMetric');
    if (view === 'A') m.innerHTML = `<b class="num">${T.fmtNum(a.views)}</b><div class="lb">区间播放总量 · ${list.length} 条</div>`;
    else if (view === 'B') {
      const st = funnelStats(a);
      m.innerHTML = `<b class="num">${T.fmtPct(st.drop)}</b><div class="lb">最深断层 · ${st.layers[Math.max(0, st.worst - 1)].name} → ${st.layers[st.worst].name}</div>`;
    } else {
      const n = list.filter((v) => v.c5 >= T.median(list.map((x) => x.c5)) && v.inter >= T.median(list.map((x) => x.inter))).length;
      m.innerHTML = `<b class="num">${n}</b><div class="lb">高完播高互动作品 · 共 ${list.length} 条</div>`;
    }
  }

  function funnelStats(a) {
    const layers = [
      { name: '曝光播放', val: 1, show: T.fmtNum(a.views) },
      { name: '2 秒留存', val: a.stay, show: T.fmtPct(a.stay) },
      { name: '5 秒留存', val: a.c5, show: T.fmtPct(a.c5) },
      { name: '完整完播', val: a.comp, show: T.fmtPct(a.comp) },
      { name: '深度互动', val: a.inter, show: T.fmtPct(a.inter, 2) },
      { name: '精准涨粉', val: a.views ? a.subs / a.views : 0, show: T.fmtPct(a.views ? a.subs / a.views : 0, 2) }
    ];
    let worst = 1, drop = -1;
    for (let i = 0; i < layers.length - 1; i++) {
      const d = 1 - layers[i + 1].val / (layers[i].val || 1e-9);
      if (d > drop) { drop = d; worst = i + 1; }
    }
    return { layers, worst, drop };
  }

  function renderStage(list) {
    if (!stageReady) {
      stageReady = true;
      try {
        window.Stage.init($('#stage'), {
          pick: (id) => { S.selId = id; renderSide(T.currentList()); renderRank(); },
          hover: (id, p) => showTip(id, p)
        });
        window.Stage.setView(S.view, list);
      } catch (err) {
        // WebGL 不可用（关闭硬件加速 / 老显卡 / 远程桌面）时，别让整页跟着崩
        stageFail = true;
        const el = $('#stage');
        if (el) {
          const box = document.createElement('div');
          box.className = 'stage-fail';
          box.innerHTML = '<b>3D 舞台无法启动</b><span>浏览器没有可用的 WebGL 上下文。请在 Chrome / Edge 中开启「硬件加速」，或换一台带显卡的机器打开。其余看板数据不受影响。</span>';
          el.parentElement.appendChild(box);
        }
        console.warn('3D 舞台不可用，已降级为数据看板：', err);
      }
    } else if (window.Stage.renderer && !stageFail) {
      window.Stage.setData(list);
    }
    stageLegend(S.view);
    stageTitles(S.view, list);
    renderStageMetric(S.view, list);
    renderFunnelLabels(list);
  }

  /* 视图 B/C 的 2D 纸面兜底已下线：它会盖住 WebGL 画布并吞掉指针事件。
     保留空壳只为兼容旧调用点，任何情况下都只做隐藏。 */
  function renderFunnel2D(list) {
    const box = $('#funnel2d');
    if (box) { box.classList.remove('show'); box.innerHTML = ''; }
    const canvas = $('#stage');
    if (canvas) canvas.style.opacity = '';
    return;
  }

  function renderFunnel2DLegacy(list) {
    const box = $('#funnel2d');
    const canvas = $('#stage');
    const hint = $('.stage-hint');
    if (!list || !list.length) { box.classList.remove('show'); box.innerHTML = ''; return; }
    if (S.view !== 'B') { box.classList.remove('show'); box.innerHTML = ''; if (S.view === 'A') { canvas.style.opacity = ''; hint.style.display = ''; } return; }
    canvas.style.opacity = '0'; box.classList.add('show'); hint.style.display = 'none';
    const st = funnelStats(T.agg(list));
    const W = Math.max(320, Math.round(box.clientWidth || 520));
    const H = Math.max(240, Math.round(box.clientHeight || 400));
    const n = st.layers.length, gp = 10;
    const bh = Math.min(64, (H - 36 - (n - 1) * gp) / n);
    const y0 = Math.max(10, (H - (n * bh + (n - 1) * gp)) / 2);
    const labelW = 104, valW = 118;
    const midL = labelW + 18, midR = W - valW - 18;
    const maxW = Math.min(430, Math.max(150, midR - midL));
    const cx = (midL + midR) / 2;
    const parts = [];
    st.layers.forEach((l, i) => {
      const y = y0 + i * (bh + gp);
      const wTop = Math.max(26, maxW * Math.pow(l.val, 0.55));
      const nv = i < n - 1 ? st.layers[i + 1].val : Math.max(l.val * 0.55, 0.002);
      const wBot = Math.max(26, maxW * Math.pow(nv, 0.55));
      const worst = i === st.worst, last = i === n - 1;
      const fill = last ? '#ECFDF3' : worst ? '#FFF1F2' : ['#EFF6FF','#E8F2FE','#E0ECFD','#D7E6FC','#CEE0FB'][Math.min(i,4)];
      const stroke = last ? '#86EFAC' : worst ? '#FDA4AF' : '#BFDBFE';
      const nameBad = worst && !last;
      const prev = i ? st.layers[i - 1].val : 1;
      const d = i ? (1 - l.val / prev) * 100 : 0;
      const p = `M ${(cx - wTop / 2).toFixed(1)} ${y.toFixed(1)} L ${(cx + wTop / 2).toFixed(1)} ${y.toFixed(1)} L ${(cx + wBot / 2).toFixed(1)} ${(y + bh).toFixed(1)} L ${(cx - wBot / 2).toFixed(1)} ${(y + bh).toFixed(1)} Z`;
      parts.push(`<path d="${p}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`);
      parts.push(`<text x="0" y="${(y + 16).toFixed(1)}" class="f-name${nameBad ? ' is-bad' : ''}">${l.name}</text>`);
      parts.push(`<text x="0" y="${(y + 32).toFixed(1)}" class="f-sub">${i === 0 ? '100% 起点' : `占曝光 ${(l.val * 100).toFixed(1)}%`}</text>`);
      parts.push(`<text x="${W}" y="${(y + 16).toFixed(1)}" class="f-val" text-anchor="end">${l.show}</text>`);
      parts.push(i === 0
        ? `<text x="${W}" y="${(y + 32).toFixed(1)}" class="f-sub" text-anchor="end">全部曝光</text>`
        : `<text x="${W}" y="${(y + 32).toFixed(1)}" class="f-sub${worst ? ' is-bad' : ''}" text-anchor="end">−${d.toFixed(1)}%${worst ? ' · 最大断层' : ''}</text>`);
    });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <defs><style>
        .f-name{font:600 12.5px/1.2 var(--sans,sans-serif); fill:#0F172A}
        .f-name.is-bad{fill:#E11D48}
        .f-sub{font:400 11px/1.2 var(--sans,sans-serif); fill:#64748B}
        .f-sub.is-bad{fill:#E11D48}
        .f-val{font:600 13px/1.2 var(--mono,monospace); fill:#0F172A; font-variant-numeric:tabular-nums}
      </style></defs>
      ${parts.join('')}
    </svg>`;
  }

  function renderScatter2D(list) {
    const box = $('#scatter2d');
    if (box) { box.classList.remove('show'); box.innerHTML = ''; }
    const canvas = $('#stage');
    if (canvas) canvas.style.opacity = '';
    return;
  }

  function renderScatter2DLegacy(list) {
    const box = $('#scatter2d');
    const canvas = $('#stage');
    const hint = $('.stage-hint');
    if (!list || !list.length) { box.classList.remove('show'); box.innerHTML = ''; return; }
    if (S.view !== 'C' || !list || !list.length) { box.classList.remove('show'); box.innerHTML = ''; if (S.view === 'A') { canvas.style.opacity = ''; hint.style.display = ''; } return; }
    const pts = list.filter((v) => v.c5 != null && isFinite(v.c5) && v.inter != null && isFinite(v.inter));
    if (!pts.length) { box.classList.remove('show'); return; }
    canvas.style.opacity = '0'; box.classList.add('show'); hint.style.display = 'none';
    const W = Math.max(360, Math.round(box.clientWidth || 520));
    const H = Math.max(240, Math.round(box.clientHeight || 400));
    const L = 58, R = W - 16, TP = 24, BM = H - 34;
    const xs = pts.map((v) => v.c5), ys = pts.map((v) => v.inter);
    const xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
    const yMax = Math.max.apply(null, ys);
    const medX = T.median(xs), medY = T.median(ys);
    const px = (v) => L + (R - L) * ((v - xMin) / ((xMax - xMin) || 1));
    const py = (v) => BM - (BM - TP) * (v / (yMax || 1));
    const gx = px(medX), gy = py(medY);
    const cls = (v) => (v.c5 >= medX && v.inter >= medY ? 'hi' : v.c5 < medX && v.inter < medY ? 'lo' : 'mid');
    const col = { hi: '#07C160', lo: '#E11D48', mid: '#64748B' };
    const dots = pts.map((v) => `<circle class="dot" data-id="${v.id}" cx="${px(v.c5).toFixed(1)}" cy="${py(v.inter).toFixed(1)}" r="4.4" fill="${col[cls(v)]}" fill-opacity=".86" stroke="#FFFFFF" stroke-width="1"/>`).join('');
    const ticksX = [xMin, medX, xMax].map((v) => `<g><line x1="${px(v)}" x2="${px(v)}" y1="${BM}" y2="${BM + 4}" stroke="#CBD5E1"/><text x="${px(v)}" y="${BM + 18}" text-anchor="middle" class="s-tick">${(v * 100).toFixed(0)}%</text></g>`).join('');
    const yTicks = [0, medY, yMax].map((v) => `<g><line x1="${L - 4}" x2="${L}" y1="${py(v)}" y2="${py(v)}" stroke="#CBD5E1"/><text x="${L - 8}" y="${py(v) + 3.5}" text-anchor="end" class="s-tick">${(v * 100).toFixed(1)}%</text></g>`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <defs><style>
        .s-tick{font:400 10px/1 var(--mono,monospace); fill:#64748B; font-variant-numeric:tabular-nums}
        .s-ax{font:500 11px/1 var(--sans,sans-serif); fill:#475569; letter-spacing:.02em}
      </style></defs>
      <rect x="${L}" y="${TP}" width="${R - L}" height="${BM - TP}" rx="8" fill="rgba(255,255,255,.78)" stroke="#E2E8F0"/>
      <rect x="${gx}" y="${TP}" width="${Math.max(0, R - gx)}" height="${Math.max(0, gy - TP)}" fill="rgba(7,193,96,.045)"/>
      <rect x="${L}" y="${gy}" width="${Math.max(0, gx - L)}" height="${Math.max(0, BM - gy)}" fill="rgba(225,29,72,.035)"/>
      <line x1="${L}" x2="${R}" y1="${BM}" y2="${BM}" stroke="#CBD5E1"/>
      <line x1="${L}" x2="${L}" y1="${TP}" y2="${BM}" stroke="#CBD5E1"/>
      <line x1="${gx}" x2="${gx}" y1="${TP}" y2="${BM}" stroke="#94A3B8" stroke-dasharray="3 4" opacity=".8"/>
      <line x1="${L}" x2="${R}" y1="${gy}" y2="${gy}" stroke="#94A3B8" stroke-dasharray="3 4" opacity=".8"/>
      ${dots}
      ${ticksX}${yTicks}
      <text x="${(L + R) / 2}" y="${H - 4}" text-anchor="middle" class="s-ax">5 秒完播率 →</text>
      <text x="${L - 36}" y="${(TP + BM) / 2}" text-anchor="middle" class="s-ax" transform="rotate(-90 ${L - 36} ${(TP + BM) / 2})">互动率 →</text>
    </svg>`;
    if (!box._bound) {
      box._bound = true;
      box.addEventListener('mouseover', (e) => {
        const c = e.target.closest && e.target.closest('circle.dot');
        if (!c) return;
        const wrap = $('.stage-wrap').getBoundingClientRect();
        showTip(c.dataset.id, { x: e.clientX - wrap.left, y: e.clientY - wrap.top });
      });
      box.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('circle.dot')) showTip(null); });
      box.addEventListener('click', (e) => {
        const c = e.target.closest && e.target.closest('circle.dot');
        if (!c) return;
        S.selId = c.dataset.id; renderSide(T.currentList()); renderRank();
      });
    }
  }

  /* 视图切换时统一清理舞台注释层 */
  function renderFunnelLabels(list) {
    const box = $('#funnelLabels');
    if (!box) return;
    $$('.quad-label, .axis-label', box.parentElement).forEach((n) => n.remove());
    box.innerHTML = '';
    if (S.view === 'B') { renderFunnel2D([]); renderScatter2D([]); stageTags(list); return; }
    if (S.view === 'C') { renderFunnel2D([]); renderScatter2D([]); stageTags(list); return; }
    renderFunnel2D([]); renderScatter2D([]);
    $('#stage').style.opacity = '';
    const h = $('.stage-hint'); if (h) h.style.display = '';
  }

  /* 视图 B / C：3D 舞台上的投影标签 */
  function stageTags(list) {
    const box = $('#funnelLabels');
    if (!box || !window.Stage) return;
    box.className = 'funnel-labels';
    if (S.view === 'B') {
      const st = funnelStats(T.agg(list));
      box.innerHTML = st.layers.map((l, i) =>
        `<div class="stage-tag${i === st.worst ? ' bad' : ''}${i === st.layers.length - 1 ? ' good' : ''}">` +
        `<b>${l.name}</b><span>${l.show}</span></div>`).join('');
      box.className = 'funnel-labels col';
      window.Stage.clearLabels();
    } else if (S.view === 'C') {
      const n = list.filter((v) => v.c5 != null && isFinite(v.c5)).length || 1;
      box.innerHTML =
        `<div class="stage-tag good q"><b>高完播 · 高互动</b><span>${n} 条样本</span></div>` +
        `<div class="stage-tag bad q"><b>低留存 · 预警区</b><span>值得复盘</span></div>`;
      box.className = 'funnel-labels row';
      window.Stage.clearLabels();
    } else {
      window.Stage.clearLabels();
    }
  }

  function showTip(id, p) {
    const tip = $('#tip');
    if (!id || !p) { tip.classList.remove('show'); return; }
    const v = byId(id);
    if (!v) { tip.classList.remove('show'); return; }
    tip.innerHTML = `
      <h4>${T.shorten(v.title, 42)}</h4>
      <div class="row"><span>播放</span><b>${v.view ? T.fmtFull(v.view) : '—'}</b></div>
      <div class="row"><span>5s 完播 / 完播</span><b>${v.c5 ? T.fmtPct(v.c5) + ' / ' + T.fmtPct(v.comp) : '—'}</b></div>
      <div class="row"><span>互动率 / 涨粉</span><b>${v.inter ? T.fmtPct(v.inter, 2) : '—'} / ${v.sub}</b></div>
      <div class="row"><span>${T.fmtDate(v.t)} · ${v.dur ? T.fmtDur(v.dur / 1000) : '图文'}</span><b>${v.cat}</b></div>`;
    tip.style.left = p.x + 'px';
    tip.style.top = p.y + 'px';
    tip.classList.add('show');
  }

  /* ---------------- 右侧诊断仓 ---------------- */
  function syncSideCue() {
    const b = $('#sideBody'), c = $('#sideCue');
    if (!b || !c) return;
    const more = b.scrollHeight - b.scrollTop - b.clientHeight > 8;
    c.style.display = more ? 'inline-flex' : 'none';
  }

  function renderSide(list) {
    if (!list.length) { $('#sideBody').innerHTML = '<div class="empty">当前筛选范围没有可用数据</div>'; return; }
    const v = byId(S.selId) || list[0];
    const body = $('#sideBody');
    if (S.tab === 'strategy') { body.innerHTML = djSay('我把这 ' + list.length + ' 条作品翻了一遍，先给你 3 条能马上用的结论。') + strategyHTML(list); return; }

    if (!v.hasStat) {
      body.innerHTML = `
        ${djSay('这条作品后台只留了点赞评论这些粗指标，我看不到完播，先别拿它做判断。')}
        <p class="sel-title">${T.shorten(v.title, 60) || '（无标题作品）'}</p>
        <div class="sel-meta"><span class="chip">${T.fmtDate(v.t)}</span><span class="chip">${v.cat}</span><span class="chip coral">该条无后台细粒度指标</span></div>
        <div class="diag-item bad"><span class="sign">!</span><span>抖音创作者后台的指标只回溯近两年，这条作品（${T.fmtDate(v.t)} 发布）接口未返回播放/完播等字段，无法做五维体检。可在榜单里挑一条有指标的作品。</span></div>
        <div class="sec-title">可用信息</div>
        <div class="mini-grid">
          <div class="mini"><div class="l">点赞</div><div class="v num">${T.fmtFull(v.like)}</div></div>
          <div class="mini"><div class="l">评论</div><div class="v num">${T.fmtFull(v.cmt)}</div></div>
          <div class="mini"><div class="l">收藏</div><div class="v num">${T.fmtFull(v.fav)}</div></div>
          <div class="mini"><div class="l">转发</div><div class="v num">${T.fmtFull(v.shr)}</div></div>
        </div>`;
      return;
    }

    const r = T.radarScores(v);
    const dg = T.diagnose(v);
    const bodyW = Math.max(190, Math.min(320, (document.querySelector('.side-body') || { clientWidth: 286 }).clientWidth - 26));
    const radarW = bodyW, radarH = Math.max(124, Math.min(140, Math.round(bodyW * 0.48)));
    body.innerHTML = `
      ${djSay(dg.good.length ? '这条有可复用的地方，也有明显卡点，往下看。' : '这条问题比较集中，先看卡点。')}
      <p class="sel-title">${T.shorten(v.title, 62) || '（无标题作品）'}</p>
      <div class="sel-meta">
        <span class="chip ice">${T.fmtDate(v.t)}</span>
        <span class="chip">${v.cat}</span>
        <span class="chip">${v.dur ? T.fmtDur(v.dur / 1000) : '图文'}</span>
        ${v.st === 5 ? '<span class="chip coral">减少推荐</span>' : ''}
        ${v.view >= T.pctile(T.statVideos.map((x) => x.view), 0.9) ? '<span class="chip amber">爆款 P90</span>' : ''}
      </div>
      <div class="radar-wrap" style="height:${radarH}px">${window.Charts.radar(r.dims, { w: radarW, h: radarH })}</div>
      <div class="radar-legend"><span>— 本条作品</span><span>┈ 账号均值</span><span>${r.dims.some((x) => x.na) ? '灰点=该字段未返回，按均值补位' : ''}</span></div>
      <div class="mini-grid">
        <div class="mini"><div class="l">播放量</div><div class="v num">${T.fmtNum(v.view)}${cmpTag(v.view, T.median(T.statVideos.map((x) => x.view)))}</div></div>
        <div class="mini"><div class="l">2 秒跳出 / 留存</div><div class="v num">${v.c2 == null ? '—' : T.fmtPct(v.c2)}${v.c2 == null ? '' : cmpTag(v.c2, T.median(T.statVideos.map((x) => x.c2)), true)}</div></div>
        <div class="mini"><div class="l">5 秒完播</div><div class="v num">${T.fmtPct(v.c5)}${cmpTag(v.c5, T.median(T.statVideos.map((x) => x.c5)))}</div></div>
        <div class="mini"><div class="l">整体完播</div><div class="v num">${T.fmtPct(v.comp)}${cmpTag(v.comp, T.median(T.statVideos.map((x) => x.comp)))}</div></div>
        <div class="mini"><div class="l">平均播放</div><div class="v num">${v.avg == null ? '—' : v.avg.toFixed(1) + 's'}</div></div>
        <div class="mini"><div class="l">综合互动率</div><div class="v num">${T.fmtPct(v.inter, 2)}</div></div>
        <div class="mini"><div class="l">每万播涨粉</div><div class="v num">${v.sub10k.toFixed(1)}</div></div>
        <div class="mini"><div class="l">主页访问</div><div class="v num">${T.fmtFull(v.home)}</div></div>
      </div>
      <div class="sec-title">亮点</div>
      ${dg.good.map((g) => `<div class="diag-item good"><span class="sign">▲</span><span>${g}</span></div>`).join('')}
      <div class="sec-title">掉粉卡点</div>
      ${dg.bad.map((g) => `<div class="diag-item bad"><span class="sign">▼</span><span>${g}</span></div>`).join('')}`;
  }

  function djSay(txt) {
    return `<div class="dj-say"><img src="assets/img/advisor.svg" alt="数据参谋"><div class="txt"><b>数据参谋：</b>${txt}</div></div>`;
  }

  function strategyHTML(list) {
    const st = T.strategy(list);
    const tp = T.topics(list);
    return `
      <div class="sec-title">我看到的 3 件事</div>
      ${st.conclusions.map((c) => `<div class="concl"><div class="t">${c.t}</div><div class="d">${c.d}</div></div>`).join('')}
      <div class="sec-title">下期可以试的 3 个方向</div>
      ${tp.topics.map((t, i) => `<div class="topic"><span class="n">0${i + 1}</span><div class="b">${t.t}<em>${t.d}</em></div></div>`).join('')}
      <div class="sec-title">开头 5 秒可以这么开口</div>
      ${tp.hooks.map((h) => `<div class="hook">${h}</div>`).join('')}`;
  }

  /* ---------------- 底部：爆款基因 ---------------- */
  function renderGene(list) {
    const groups = S.geneDim === 'dur' ? T.byDur(list) : T.byCat(list).slice(0, 7);
    const g = groups.filter((x) => x.n > 0);
    $('#geneTag').textContent = (S.geneDim === 'dur' ? '时长区间' : '内容题材') + ' × 双指标';
    const box = $('#geneChart');
    const bw = Math.max(320, Math.round(box.clientWidth || 520));
    const bh = Math.max(76, Math.round(box.clientHeight || 120));
    box.innerHTML = g.length
      ? window.Charts.dualBars(g, { w: bw, h: bh })
      : '<div class="empty">样本不足</div>';
    $('#geneNote').textContent = `样本 ${list.length} 条`;
  }

  let rzTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => {
      renderGene(T.currentList());
      renderSide(T.currentList());
      if (S.view === 'C') renderScatter2D(T.currentList());
      if (S.view === 'B') renderFunnel2D(T.currentList());
    }, 180);
  });

  /* ---------------- 底部：榜单 ---------------- */
  function rankRows() {
    const q = $('#rankQ').value.trim().toLowerCase();
    let list = T.allMatched();
    if (q) list = list.filter((v) => (v.title + ' ' + (v.desc || '')).toLowerCase().indexOf(q) >= 0);
    const key = S.sort, dir = S.sortDir;
    const val = (v) => (key === 'title' ? (v.title || '') : key === 'dur' ? (v.dur || 0) : (v[key] == null ? -1 : v[key]));
    list.sort((a, b) => {
      const x = val(a), y = val(b);
      if (typeof x === 'string') return x.localeCompare(y, 'zh') * dir;
      return (x - y) * dir;
    });
    return list;
  }

  function cmpTag(val, med, lowerBetter) {
    if (val == null || !med || !isFinite(med)) return '';
    const better = lowerBetter ? val < med : val > med;
    return `<i class="d">${better ? '高于均值' : '低于均值'}</i>`;
  }

  function renderRank() {
    const list = rankRows();
    const maxView = Math.max.apply(null, list.map((v) => v.view || 0).concat([1]));
    $('#rankTag').textContent = `${list.length} / ${T.videos.length} 条 · 有指标 ${list.filter((v) => v.hasStat).length} 条`;
    const body = $('#rankBody');
    body.innerHTML = list.slice(0, 400).map((v) => {
      const cls = v.id === S.selId ? ' class="sel"' : '';
      const na = (t) => (v.hasStat ? t : '<span class="na">—</span>');
      return `<tr data-id="${v.id}"${cls}>
        <td class="tt" title="${(v.title || '').replace(/"/g, '')}">${T.shorten(v.title || '（无标题）', 34)}<span class="cat">${v.cat.split('/')[0]}</span></td>
        <td>${T.fmtDate(v.t).slice(5)}</td>
        <td>${v.dur ? T.fmtDur(v.dur / 1000) : '图文'}</td>
        <td class="pl ${v.hasStat ? 'hl' : 'na'}">${v.hasStat ? `<div class="ibar" style="width:${Math.max(6, Math.round((v.view / maxView) * 100))}%"></div><span>${T.fmtNum(v.view)}</span>` : '—'}</td>
        <td>${na(T.fmtPct(v.c2))}</td>
        <td>${na(T.fmtPct(v.c5))}</td>
        <td>${na(T.fmtPct(v.comp))}</td>
        <td>${na(T.fmtPct(v.inter, 2))}</td>
        <td>${v.hasStat ? '+' + v.sub : '—'}</td>
        <td>${v.hasStat ? T.fmtFull(v.home) : '—'}</td>
      </tr>`;
    }).join('');
    $$('#rankBody tr').forEach((tr) => {
      tr.addEventListener('click', () => selectVideo(tr.dataset.id, true));
    });
  }

  function selectVideo(id, fly) {
    S.selId = id;
    renderSide(T.currentList());
    $$('#rankBody tr').forEach((tr) => tr.classList.toggle('sel', tr.dataset.id === id));
    const v = byId(id);
    if (!v || !v.hasStat) { toast('该条作品无细粒度指标，3D 舞台不收录立柱'); return; }
    const list = T.currentList();
    if (!list.some((x) => x.id === id)) { toast('该条不在当前筛选范围内，请放宽时间范围后再聚焦'); return; }
    if (S.view !== 'A' && S.view !== 'C') setView('A');
    if (fly && !stageFail) setTimeout(() => window.Stage.focus(id), 120);
  }

  /* ---------------- 顶部元信息 ---------------- */
  function renderMeta(list) {
    const m = T.D.meta;
    const tags = ['全部', '近 7 天', '近 30 天', '近 90 天'];
    const statN = T.videos.filter((v) => v.hasStat).length;
    $('#syncMeta').textContent = `更新 ${T.fmtDateTime(m.fetchedAt / 1000).slice(5)} · ${T.videos.length} 条 / 有指标 ${statN} · 样本 ${list.length}`;
    $('#syncMeta').title = `演示数据生成于 ${T.fmtDateTime(m.fetchedAt / 1000)}｜示例账号｜粉丝 ${T.fmtFull(m.follower)}（虚构）｜共 ${T.videos.length} 条作品，其中 ${statN} 条带细粒度指标`;
    $('#syncMeta').parentElement.title = $('#syncMeta').title;
  }

  /* ---------------- 总渲染 ---------------- */
  function render() {
    const list = T.currentList();
    if (!list.length) {
      $('#kpiCol').querySelectorAll('[data-val]').forEach((el) => (el.textContent = '0'));
      $('#sideBody').innerHTML = '<div class="empty">当前筛选范围内没有带指标的作品，请切换时间范围或清空筛选</div>';
      renderStage(list); renderGene(list); renderRank(); renderMeta(list); syncSideCue();
      return;
    }
    if (!list.some((v) => v.id === S.selId)) S.selId = list[0].id;
    renderKpi(list);
    renderStage(list);
    renderSide(list);
    syncSideCue();
    renderGene(list);
    renderRank();
    renderMeta(list);
  }

  /* ---------------- 视角切换 ---------------- */
  function syncViewTabs() {
    $$('#viewTabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === S.view));
  }

  function setView(v) {
    S.view = v;
    syncViewTabs();
    if (window.Stage.setView && !stageFail) window.Stage.setView(v, T.currentList());
    stageLegend(v); stageTitles(v, T.currentList()); renderStageMetric(v, T.currentList());
    renderFunnelLabels(T.currentList());
  }

  /* ---------------- 弹窗 / toast ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 4200);
  }

  function openModal(id) { $(id).classList.add('show'); }
  function closeModal(id) { $(id).classList.remove('show'); }

  /* ---------------- 复盘简报 ---------------- */
  function openBrief() {
    const list = T.currentList();
    if (!list.length) { toast('没有可用样本，无法生成简报'); return; }
    curBrief = T.briefing(list);
    $('#briefMd').textContent = curBrief;
    $('#briefMeta').textContent = `${list.length} 条样本 · ${T.fmtDateTime(T.D.meta.fetchedAt / 1000)} 数据`;
    openModal('#briefModal');
  }

  function copyBrief() {
    const finish = () => toast('已复制，粘贴进飞书文档就能直接发');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(curBrief).then(finish).catch(fallback);
    } else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = curBrief;
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); finish(); } catch (e) { toast('复制失败，请手动选中文本复制'); }
      document.body.removeChild(ta);
    }
  }

  function downloadBrief() {
    const blob = new Blob([curBrief], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '抖音创作者作战室-复盘-' + T.fmtDate(T.NOW) + '.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('已下载 Markdown 文件');
  }

  /* ---------------- CSV 补录 ---------------- */
  const CSV_TPL = `title,date,view,c2,c5,comp,avg,like,cmt,fav,shr,sub,home,dur
示例：我拿AI做了个表格,2026-11-20,12000,0.38,0.42,0.16,18.5,320,45,90,60,25,180,58`;
  function openCsv() {
    $('#csvMd').value = '把从创作者后台/第三方工具导出的 CSV 内容粘贴或用「选择文件」导入。\n必需列：title（标题）、date（发布日期）、view（播放量）。\n其余列可选：c2（2秒跳出率）、c5（5秒完播率）、comp（整体完播率）、avg（平均播放秒）、like/cmt/fav/shr/sub/home（赞/评/藏/转/涨粉/主页访问）、dur（秒）。\n\n表头模板：\n' + CSV_TPL;
    openModal('#csvModal');
  }

  function normRate(x) {
    const v = parseFloat(x || 0);
    if (!isFinite(v)) return 0;
    return v > 1.5 ? v / 100 : v;
  }

  function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) throw new Error('CSV 至少需要表头 + 1 行数据');
    const split = (l) => l.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, ''));
    const head = split(lines[0]).map((h) => h.toLowerCase());
    const pick = (row, keys) => {
      for (const k of keys) {
        const i = head.indexOf(k);
        if (i >= 0 && row[i] !== undefined) return row[i];
      }
      return '';
    };
    const out = [];
    lines.slice(1).forEach((l, idx) => {
      const row = split(l);
      const title = pick(row, ['title', '标题', 'desc', '文案']);
      const dateStr = pick(row, ['date', '日期', '发布时间', 'time']);
      const view = parseFloat(pick(row, ['view', '播放', '播放量', 'play']) || 0);
      if (!title && !view) return;
      const d = dateStr ? new Date(String(dateStr).replace(/-/g, '/')) : new Date();
      const t = Math.round((isFinite(d.getTime()) ? d.getTime() : Date.now()) / 1000);
      const durRaw = parseFloat(pick(row, ['dur', '时长', 'duration']) || 0);
      const dur = durRaw > 1000 ? durRaw : durRaw * 1000;
      out.push({
        id: 'csv-' + t + '-' + idx,
        t: t,
        title: title || '（CSV 补录作品）',
        desc: title || '',
        dur: Math.round(dur),
        type: dur ? 2 : 1,
        st: 0,
        view: view,
        c2: normRate(pick(row, ['c2', '2s跳出', '跳出率'])),
        c5: normRate(pick(row, ['c5', '5s完播', '5秒完播'])),
        comp: normRate(pick(row, ['comp', '完播', '完播率'])),
        avg: parseFloat(pick(row, ['avg', '平均播放', '平均播放时长']) || 0) || 0,
        prop: 0,
        like: parseFloat(pick(row, ['like', '点赞']) || 0) || 0,
        cmt: parseFloat(pick(row, ['cmt', 'comment', '评论']) || 0) || 0,
        fav: parseFloat(pick(row, ['fav', 'favorite', '收藏']) || 0) || 0,
        shr: parseFloat(pick(row, ['shr', 'share', '转发']) || 0) || 0,
        sub: parseFloat(pick(row, ['sub', '涨粉']) || 0) || 0,
        unsub: 0,
        home: parseFloat(pick(row, ['home', '主页访问']) || 0) || 0,
        fan: 0, dis: 0, cover: '', stats: view > 0,
        imported: true
      });
    });
    return out;
  }

  function applyCSV(text) {
    const rows = parseCSV(text);
    if (!rows.length) throw new Error('没有解析到有效行');
    rows.forEach((r) => {
      r.cat = T.classify(r);
      r.inter = r.view ? (r.like + r.cmt + r.fav + r.shr) / r.view : 0;
      r.sub10k = r.view ? (r.sub / r.view) * 10000 : 0;
      r.stay = 1 - r.c2;
      r.hasStat = r.view > 0;
      T.videos.unshift(r);
    });
    const stat = T.videos.filter((v) => v.hasStat);
    Object.assign(T.base, {
      view: stat.reduce((s, v) => s + v.view, 0),
      c2: stat.reduce((s, v) => s + v.c2, 0) / Math.max(1, stat.length),
      c5: stat.reduce((s, v) => s + v.c5, 0) / Math.max(1, stat.length),
      comp: stat.reduce((s, v) => s + v.comp, 0) / Math.max(1, stat.length),
      avg: stat.reduce((s, v) => s + v.avg, 0) / Math.max(1, stat.length),
      interNr: stat.reduce((s, v) => s + v.like + v.cmt + v.fav + v.shr, 0) / Math.max(1, stat.reduce((s, v) => s + v.view, 0)),
      sub10k: stat.reduce((s, v) => s + v.sub, 0) / Math.max(1, stat.reduce((s, v) => s + v.view, 0)) * 10000,
      n: stat.length
    });
    S.selId = rows[0].id;
    S.range = 'all';
    $$('#rangeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.range === 'all'));
    render();
    toast(`已并入 ${rows.length} 条 CSV 补录数据，指标与雷达已重算`);
  }

  /* ---------------- 同步最新数据 ---------------- */
  function syncLatest() {
    const btn = $('#syncBtn');
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 11a8 8 0 0 0-14.6-4M4 13a8 8 0 0 0 14.6 4"/><path d="M20 5v6h-6"/><path d="M4 19v-6h6"/></svg> 载入中…';
    setTimeout(() => {
      btn.disabled = false;
      btn.innerHTML = old;
      toast('演示版为静态快照，不连接任何创作者后台；想接自己的数据，用「CSV 补录」导入即可。');
    }, 700);
  }

  function applySync(rows) {
    rows.forEach((r) => {
      r.cat = T.classify(r);
      r.inter = r.view ? (r.like + r.cmt + r.fav + r.shr) / r.view : 0;
      r.sub10k = r.view ? (r.sub / r.view) * 10000 : 0;
      r.stay = 1 - r.c2;
      r.hasStat = r.view > 0;
      T.videos.unshift(r);
    });
    const stat = T.videos.filter((v) => v.hasStat);
    Object.assign(T.base, {
      view: stat.reduce((s, v) => s + v.view, 0),
      c2: stat.reduce((s, v) => s + v.c2, 0) / Math.max(1, stat.length),
      c5: stat.reduce((s, v) => s + v.c5, 0) / Math.max(1, stat.length),
      comp: stat.reduce((s, v) => s + v.comp, 0) / Math.max(1, stat.length),
      avg: stat.reduce((s, v) => s + v.avg, 0) / Math.max(1, stat.length),
      interNr: stat.reduce((s, v) => s + v.like + v.cmt + v.fav + v.shr, 0) / Math.max(1, stat.reduce((s, v) => s + v.view, 0)),
      sub10k: stat.reduce((s, v) => s + v.sub, 0) / Math.max(1, stat.reduce((s, v) => s + v.view, 0)) * 10000,
      n: stat.length
    });
    render();
  }

  /* ---------------- 纯静态汇总按钮（原始接口回溯说明） ---------------- */
  function noteApi() {
    toast(`脱敏演示数据集：${T.videos.length} 条示例作品，其中 ${T.videos.filter((v) => v.hasStat).length} 条带完整指标；全部为合成数据，不连接任何真实后台`);
  }

  /* ---------------- 初始化 ---------------- */
  function flushSyncNote() {
    let note = null;
    try { note = sessionStorage.getItem('dy_sync_note'); sessionStorage.removeItem('dy_sync_note'); } catch (e) { /* 忽略 */ }
    if (note) setTimeout(() => toast(note), 420);
  }
  function initCatSelect() {
    const sel = $('#catSel');
    const counts = {};
    T.videos.forEach((v) => (counts[v.cat] = (counts[v.cat] || 0) + 1));
    const opts = ['全部'].concat(Object.keys(counts).sort((a, b) => counts[b] - counts[a]));
    sel.innerHTML = opts.map((o) => `<option value="${o}" title="${o}">${o === '全部' ? '全部题材' : o.split('/')[0]}${o === '全部' ? '' : ' · ' + counts[o]}</option>`).join('');
    sel.value = S.cat;
  }

  function bind() {
    $$('#rangeSeg button').forEach((b) => b.addEventListener('click', () => {
      S.range = b.dataset.range;
      $$('#rangeSeg button').forEach((x) => x.classList.toggle('on', x === b));
      render();
    }));

    let qTimer = null;
    $('#q').addEventListener('input', (e) => {
      clearTimeout(qTimer);
      qTimer = setTimeout(() => { S.q = e.target.value.trim(); render(); }, 220);
    });

    $('#catSel').addEventListener('change', (e) => { S.cat = e.target.value; render(); });

    $$('#viewTabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

    $$('#diagTabs button').forEach((b) => b.addEventListener('click', () => {
      S.tab = b.dataset.tab;
      $$('#diagTabs button').forEach((x) => x.classList.toggle('on', x === b));
      renderSide(T.currentList());
    }));

    $$('#geneSwitch button').forEach((b) => b.addEventListener('click', () => {
      S.geneDim = b.dataset.dim;
      $$('#geneSwitch button').forEach((x) => x.classList.toggle('on', x === b));
      renderGene(T.currentList());
    }));

    $$('.rank thead th').forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (S.sort === k) S.sortDir = -S.sortDir; else { S.sort = k; S.sortDir = k === 'title' ? 1 : -1; }
      $$('.rank thead th').forEach((x) => { x.classList.toggle('on', x === th); x.textContent = x.textContent.replace(/ [▾▴]$/, ''); });
      th.textContent = th.textContent + (S.sortDir === -1 ? ' ▾' : ' ▴');
      renderRank();
    }));

    let rq = null;
    $('#rankQ').addEventListener('input', () => { clearTimeout(rq); rq = setTimeout(renderRank, 180); });

    $('#pureSwitch').addEventListener('click', () => {
      S.pure = !S.pure;
      $('#pureSwitch').classList.toggle('on', S.pure);
      document.body.classList.toggle('pure', S.pure);
      window.Stage.setPure(S.pure);
      layoutCompass();
      setTimeout(() => { window.Stage.resize(); layoutCompass(); }, 260);
    });

    $('#rankBig').addEventListener('click', () => {
      const on = !document.body.classList.contains('bigrank');
      document.body.classList.toggle('bigrank', on);
      $('#rankBig').classList.toggle('on', on);
      setTimeout(() => {
        window.Stage.resize();
        renderGene(T.currentList());
        if (S.view === 'C') renderScatter2D(T.currentList());
        if (S.view === 'B') renderFunnel2D(T.currentList());
        syncSideCue();
      }, 200);
    });

    $('#rankDense').addEventListener('click', () => {
      S.dense = !S.dense;
      $('.rank').classList.toggle('dense', S.dense);
      const b = $('#rankDense');
      b.classList.toggle('on', S.dense);
      b.textContent = S.dense ? '标准视图' : '紧凑视图';
    });

    $('#briefBtn').addEventListener('click', openBrief);
    $('#briefClose').addEventListener('click', () => closeModal('#briefModal'));
    $('#copyBtn').addEventListener('click', copyBrief);
    $('#downloadBtn').addEventListener('click', downloadBrief);
    $('#briefModal').addEventListener('click', (e) => { if (e.target.id === 'briefModal') closeModal('#briefModal'); });

    $('#csvBtn').addEventListener('click', openCsv);
    $('#csvClose').addEventListener('click', () => closeModal('#csvModal'));
    $('#csvModal').addEventListener('click', (e) => { if (e.target.id === 'csvModal') closeModal('#csvModal'); });

    let csvText = '';
    $('#csvFile').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { csvText = String(rd.result || ''); $('#csvMd').value = csvText.slice(0, 3000); toast('已读取文件：' + f.name); };
      rd.readAsText(f, 'utf-8');
    });

    $('#csvDo').addEventListener('click', () => {
      const text = ($('#csvMd').value || '').trim();
      const body = csvText && csvText.length > text.length ? csvText : text;
      if (!body) return toast('先粘贴 CSV 内容或选择文件');
      try { applyCSV(body); closeModal('#csvModal'); } catch (err) { toast('CSV 解析失败：' + err.message); }
    });

    $('#syncBtn').addEventListener('click', syncLatest);
    const sb = $('#sideBody'); if (sb) sb.addEventListener('scroll', syncSideCue, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeModal('#briefModal'); closeModal('#csvModal'); }
    });

    if (T.D.meta && T.D.meta.source) noteApi;
  }

  window.addEventListener('resize', () => { if (typeof layoutCompass === 'function') layoutCompass(); });

  function boot() {
    // 深链 ?v= 在首帧之前就定好视角：避免先建 A 再拆掉重建 B/C（首屏更稳也更快）
    const qs = new URLSearchParams(location.search);
    const qv = (qs.get('v') || '').toUpperCase();
    if (qv === 'B' || qv === 'C') S.view = qv;
    buildKpiCol();
    initCatSelect();
    bind();
    render();
    syncViewTabs();
    if (qs.get('dense') === '1') setTimeout(() => $('#rankDense').click(), 80);
    if (qs.get('big') === '1') setTimeout(() => $('#rankBig').click(), 90);
    flushSyncNote();
    window.addEventListener('load', () => { window.Stage.resize(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
