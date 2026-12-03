/* 核心数据层：作品层 + 平台发布记录 + 快照，全部指标由演示数据在前端实时计算 */
(function () {
  const D = window.DY_DATA;
  const NOW = Math.round(D.meta.fetchedAt / 1000);

  const PLATFORM_ORDER = ["douyin", "xhs", "channels", "bilibili", "kuaishou", "other"];
  const PLATFORM_META = {
    douyin: { key: "douyin", name: "抖音", short: "抖", color: "#111827", light: "#E5E7EB" },
    xhs: { key: "xhs", name: "小红书", short: "红", color: "#E11D48", light: "#FFE4E6" },
    channels: { key: "channels", name: "视频号", short: "视", color: "#07C160", light: "#DCFCE7" },
    bilibili: { key: "bilibili", name: "B站", short: "B", color: "#2563EB", light: "#DBEAFE" },
    kuaishou: { key: "kuaishou", name: "快手", short: "快", color: "#D97706", light: "#FEF3C7" },
    other: { key: "other", name: "其他", short: "他", color: "#64748B", light: "#E2E8F0" }
  };
  const CHECKPOINTS = ["T24h", "T72h", "T7d"];
  const CP_LABEL = { T24h: "T24h 快照", T72h: "T72h 快照", T7d: "T7d 快照" };
  const SNAP_FIELDS = ["view", "c2", "c5", "comp", "avg", "like", "cmt", "fav", "shr", "sub", "home"];

  // ---------- 工具 ----------
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sum = (arr, f) => arr.reduce((s, x) => s + Number((f ? f(x) : x) || 0), 0);
  const mean = (arr, f) => (arr.length ? sum(arr, f) / arr.length : 0);
  const median = (arr) => {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const pctile = (arr, p) => {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    return s[clamp(Math.floor((s.length - 1) * p), 0, s.length - 1)];
  };
  function fmtNum(n) {
    n = Number(n) || 0;
    if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + '亿';
    if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(n >= 1e6 ? 0 : 2) + '万';
    return Math.round(n).toLocaleString('zh-CN');
  }
  function fmtFull(n) { return Math.round(Number(n) || 0).toLocaleString('zh-CN'); }
  const isNum = (x) => x != null && isFinite(Number(x)) && Number(x) === Number(x);
  const meanV = (list, k) => mean(list.filter((v) => isNum(v[k])), (v) => v[k]);
  const cntV = (list, k) => list.filter((v) => isNum(v[k])).length;
  function fmtPct(x, d = 1) {
    if (!isNum(x)) return '—';
    return (Number(x) * 100).toFixed(d) + '%';
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (sec > 3600) sec = Math.round(sec / 1000);
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function fmtDate(t) {
    const d = new Date((t || 0) * 1000);
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function fmtDateTime(t) {
    const d = new Date((t || 0) * 1000);
    const p = (x) => String(x).padStart(2, '0');
    return fmtDate(t) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function platformName(key) { return (PLATFORM_META[key] || PLATFORM_META.other).name; }
  function platformColor(key) { return (PLATFORM_META[key] || PLATFORM_META.other).color; }
  function stageTint(key) {
    return {
      douyin: { body: 0xCBD5E1, cap: 0x111827 },
      xhs: { body: 0xE7C9D1, cap: 0xB91C46 },
      channels: { body: 0xC8DED2, cap: 0x059669 },
      bilibili: { body: 0xC9D8EE, cap: 0x1D4ED8 },
      kuaishou: { body: 0xE8D6C1, cap: 0xB45309 },
      other: { body: 0xD5DCE6, cap: 0x475569 }
    }[key] || { body: 0xD5DCE6, cap: 0x475569 };
  }

  // ---------- 题材自动聚类 ----------
  const CATS = [
    { name: 'AI干货/技巧/工具与开源', w: 1, kw: ['提示词', '教程', '工具', '开源', '插件', '工作流', '实操', '保姆级', '手把手', '技巧', '用法', '部署', '白嫖', '效率', '表格', '代码', '接单', '参数', '搬运', '模板', '踩坑', '避坑', '方法'] },
    { name: 'AI资讯/模型快讯', w: 1, kw: ['发布', '上线', '更新', '快讯', '新版', '版本', '官宣', '融资', '收购', '裁员', '涨价', '限额', '额度', '降智', '登顶', '实测', '封号', '开放', '收费', '免费'] },
    { name: 'AI趣味剧情/角色玩梗', w: 1.15, kw: ['大肥鱼', '豆包', '玩梗', '剧情', '角色', '鳄鱼', '跳舞', '整活', '搞怪', '表情包', '搭讪', '娶回家', '女朋友', '太奶', '猫娘', '小黄鸡', '换脸'] },
    { name: 'AI观点/思辨与行业观察', w: 1, kw: ['观点', '为什么', '是不是', '会不会', '到底', '趋势', '未来', '行业', '思考', '真相', '认知', '焦虑', '普通人', '老板', '职场', '饭碗', '取代'] },
    { name: 'AI玩法/作品与跟拍教程', w: 1, kw: ['玩法', '跟拍', '复刻', '同款', '挑战', '特效', '滤镜', '卡点', '合拍', '模板挑战'] },
    { name: '科普(宇宙/自然/人文/技术)', w: 1, kw: ['科普', '冷知识', '原理', '你知道吗', '宇宙', '物理', '生物', '历史', '人文'] },
    { name: '萌宠动物', w: 1.1, kw: ['猫咪', '猫', '狗', '宠物', '仓鼠', '鱼', '动物'] },
    { name: '生活日常/情绪短片', w: 1, kw: ['日常', '生活', '情绪', '深夜', '心情', '记录', 'vlog', '陪', '孤独'] },
    { name: '热点段子/文化娱乐/其他', w: 1, kw: ['热点', '段子', '热搜', '娱乐', '明星', '影视', '综艺', '瓜'] }
  ];
  const CAT_ORDER = CATS.map((c) => c.name);

  function classify(v) {
    if (v._cat) return v._cat;
    const text = ((v.title || '') + ' ' + (v.desc || '')).toLowerCase();
    let best = '热点段子/文化娱乐/其他', bs = 0;
    for (const c of CATS) {
      let s = 0;
      for (const k of c.kw) if (text.indexOf(k.toLowerCase()) >= 0) s += (k.length >= 3 ? 2 : 1) * c.w;
      if (s > bs) { bs = s; best = c.name; }
    }
    v._cat = best;
    return best;
  }

  // ---------- 派生指标 ----------
  const interOf = (v) => (Number(v.view) > 0 ? ((Number(v.like) || 0) + (Number(v.cmt) || 0) + (Number(v.fav) || 0) + (Number(v.shr) || 0)) / Number(v.view) : 0);
  const sub10k = (v) => (Number(v.view) > 0 ? ((Number(v.sub) || 0) / Number(v.view)) * 10000 : 0);
  const stay2s = (v) => (isNum(v.c2) ? 1 - Number(v.c2) : null);

  function contentTypeOf(v) {
    if (v.content_type) return v.content_type;
    if (!v.dur) return '图文';
    const s = Number(v.dur) / 1000;
    if (s <= 30) return '口播';
    if (s <= 75) return '教程';
    if (s <= 120) return '实测';
    return '其他';
  }

  // ---------- 数据规范化：兼容旧版扁平 videos ----------
  let audit = loadAudit();
  function loadAudit() {
    try {
      const raw = localStorage.getItem('dy_warroom_audit_v15');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveAudit() {
    try { localStorage.setItem('dy_warroom_audit_v15', JSON.stringify(audit.slice(0, 200))); } catch (e) { /* 忽略 */ }
  }
  function logAudit(action, from, to, note) {
    audit.unshift({ at: Date.now(), action: action, from: from || '', to: to || '', note: note || '' });
    audit = audit.slice(0, 200);
    saveAudit();
  }
  function clearAudit() { audit = []; try { localStorage.removeItem('dy_warroom_audit_v15'); } catch (e) { /* 忽略 */ } }

  function normalizeData() {
    if (!Array.isArray(D.works)) D.works = [];
    if (!Array.isArray(D.snapshots)) D.snapshots = [];
    if (!D.metricDict || typeof D.metricDict !== 'object') D.metricDict = buildMetricDict();

    // 旧版扁平数据：每条 video 自动挂一个作品
    D.videos.forEach((v, i) => {
      v.post_id = v.post_id || ('P-LEGACY-' + String(i + 1).padStart(4, '0'));
      v.work_id = v.work_id || ('W-LEGACY-' + String(i + 1).padStart(4, '0'));
      v.platform = v.platform || 'douyin';
      v.status = v.status || 'published';
      v.is_original = v.is_original !== false;
      v.sync_group = v.sync_group || '';
      if (v.cover_hash === undefined) v.cover_hash = '';
    });
    const ids = {};
    D.works.forEach((w) => { ids[w.work_id] = true; });
    D.videos.forEach((v) => {
      if (ids[v.work_id]) return;
      const w = {
        work_id: v.work_id, title: v.title || '', first_at: Number(v.t) || 0,
        content_type: contentTypeOf(v), topic_tags: ['演示'],
        dur: Number(v.dur) || 0, cover_hash: '', status: 'active', merged_into: '',
        demo: true
      };
      D.works.push(w); ids[w.work_id] = true;
    });
    D.works.forEach((w) => {
      const ps = D.videos.filter((v) => v.work_id === w.work_id);
      if (ps.length) {
        w.first_at = Math.min.apply(null, ps.map((p) => Number(p.t) || 0)) || w.first_at || 0;
        w.title = w.title || ps[0].title || '';
        w.dur = w.dur || ps[0].dur || 0;
        w.content_type = w.content_type || contentTypeOf(ps[0]);
      }
    });
    // 仅对完全没有快照的旧数据补一条 T7d；已有部分快照时保留缺时点，体检卡显示待补
    const anySnap = {};
    D.snapshots.forEach((s) => { anySnap[s.post_id] = true; });
    let seq = D.snapshots.length;
    D.videos.forEach((v) => {
      if (anySnap[v.post_id]) return;
      seq += 1;
      const snap = { snapshot_id: 'S-LEGACY-' + String(seq).padStart(5, '0'), post_id: v.post_id, checkpoint: 'T7d', captured_at: Number(v.t) + 7 * 86400 };
      SNAP_FIELDS.forEach((k) => { snap[k] = isNum(v[k]) ? Number(v[k]) : null; });
      D.snapshots.push(snap); anySnap[v.post_id] = true;
    });
  }

  function buildMetricDict() {
    const defs = {
      view: ['播放量', '播放次数', 'count', 1, '仅作平台内比较'],
      c2: ['2 秒跳出率', '2 秒内划走人数 / 播放人数', 'rate', 0, '各平台留存口径不同，不直接比'],
      c5: ['5 秒完播率', '5 秒完播人数 / 播放人数', 'rate', 0, '各平台完播口径不同，不直接比'],
      comp: ['完播率', '完整看完人数 / 播放人数', 'rate', 0, '各平台完播口径不同，不直接比'],
      avg: ['平均观看秒数', '总观看时长 / 播放人数', 'second', 0, '观看时长定义不同，不直接比'],
      like: ['点赞', '点赞次数', 'count', 1, '各平台互动权重不同'],
      cmt: ['评论', '评论次数', 'count', 1, '各平台互动权重不同'],
      fav: ['收藏', '收藏次数', 'count', 1, '各平台互动权重不同'],
      shr: ['分享', '分享次数', 'count', 1, '各平台互动权重不同'],
      sub: ['新增粉丝', '关注转化人数', 'count', 0, '只观察方向，不跨平台相加'],
      home: ['主页访问', '主页访问次数', 'count', 1, '仅作平台内参考']
    };
    const out = {};
    PLATFORM_ORDER.forEach((p) => {
      if (p === 'other') return;
      out[p] = {};
      Object.keys(defs).forEach((k) => {
        const d = defs[k];
        out[p][k] = { metric_key: k, display_name: d[0], definition: d[1], unit: d[2], comparable: d[3], note: d[4] };
      });
    });
    return out;
  }

  normalizeData();

  const videos = [];
  const works = [];
  const statVideos = [];
  const base = {};

  function latestSnap(post) {
    let best = null, bi = -1;
    D.snapshots.forEach((s) => {
      if (s.post_id !== post.post_id) return;
      const i = CHECKPOINTS.indexOf(s.checkpoint);
      if (i > bi) { bi = i; best = s; }
    });
    return best;
  }
  function getSnap(post, point) {
    if (point === 'latest') return latestSnap(post);
    return D.snapshots.filter((s) => s.post_id === post.post_id && s.checkpoint === point)[0] || null;
  }
  function latestCheckpoint(post) {
    const s = latestSnap(post);
    return s ? s.checkpoint : '';
  }
  function metricsFromSnap(s) {
    const o = {};
    SNAP_FIELDS.forEach((k) => { o[k] = s[k] == null ? null : Number(s[k]); });
    return o;
  }
  function postAt(post, point) {
    if (!point || point === 'latest') return post;
    const s = getSnap(post, point);
    if (!s) {
      const o = Object.assign({}, post, { _point: point, _pointMissing: true });
      SNAP_FIELDS.forEach((k) => { o[k] = null; });
      o.hasStat = false;
      return o;
    }
    return Object.assign({}, post, metricsFromSnap(s), { _point: point, _snapshot: s });
  }
  function hydratePost(v) {
    const s = latestSnap(v);
    const m = s ? metricsFromSnap(s) : null;
    const o = Object.assign({}, v);
    if (m) SNAP_FIELDS.forEach((k) => { o[k] = m[k]; });
    o.cat = classify(o);
    o.inter = interOf(o);
    o.sub10k = sub10k(o);
    o.stay = stay2s(o);
    o.hasStat = isNum(o.view) && Number(o.view) > 0;
    o.content_type = contentTypeOf(o);
    return o;
  }

  function rebuild() {
    videos.length = 0;
    D.videos.forEach((v) => videos.push(hydratePost(v)));
    works.length = 0;
    const byWork = {};
    videos.forEach((v) => { (byWork[v.work_id] = byWork[v.work_id] || []).push(v); });
    D.works.forEach((w) => {
      if (w.status === 'merged') return;
      const ps = (byWork[w.work_id] || []).slice().sort((a, b) => Number(a.t) - Number(b.t));
      if (!ps.length) return;
      const sorted = ps;
      const main = sorted.filter((p) => p.platform === 'douyin')[0] || sorted[0];
      const o = Object.assign({}, w);
      o.posts = sorted;
      o.platforms = [];
      sorted.forEach((p) => { if (o.platforms.indexOf(p.platform) < 0) o.platforms.push(p.platform); });
      o.main = main;
      o.cat = main.cat;
      o.first_at = Number(w.first_at) || sorted[0].t;
      o.hasStat = !!main.hasStat;
      o.content_type = w.content_type || main.content_type;
      o.title = w.title || main.title;
      works.push(o);
    });
    statVideos.length = 0;
    videos.forEach((v) => { if (v.hasStat && v.status !== 'deleted') statVideos.push(v); });
    const dy = statVideos.filter((v) => v.platform === 'douyin');
    Object.keys(base).forEach((k) => delete base[k]);
    Object.assign(base, {
      view: sum(dy, (v) => v.view),
      c2: meanV(dy, 'c2'), c5: meanV(dy, 'c5'), comp: meanV(dy, 'comp'), avg: meanV(dy, 'avg'),
      c2n: cntV(dy, 'c2'), c5n: cntV(dy, 'c5'), compn: cntV(dy, 'comp'), avgn: cntV(dy, 'avg'),
      interNr: sum(dy, (v) => v.view) ? sum(dy, (v) => (Number(v.like) || 0) + (Number(v.cmt) || 0) + (Number(v.fav) || 0) + (Number(v.shr) || 0)) / sum(dy, (v) => v.view) : 0,
      sub10k: sum(dy, (v) => v.view) ? sum(dy, (v) => v.sub) / sum(dy, (v) => v.view) * 10000 : 0,
      like: sum(dy, (v) => v.like), cmt: sum(dy, (v) => v.cmt), fav: sum(dy, (v) => v.fav),
      shr: sum(dy, (v) => v.shr), sub: sum(dy, (v) => v.sub), home: sum(dy, (v) => v.home),
      n: dy.length
    });
    const first = works[0];
    if (!works.some((w) => w.work_id === state.selWorkId)) state.selWorkId = first ? first.work_id : '';
    if (!videos.some((v) => v.id === state.selId)) state.selId = first ? first.main.id : (videos[0] ? videos[0].id : '');
  }

  const state = {
    range: 'all', q: '', cat: '全部', view: 'A',
    selId: '', selWorkId: '', selPostId: '',
    dim: 'work', point: 'latest', mode: 'overview',
    calYm: '', calDay: '',
    pure: false, geneDim: 'dur', sort: 'view', sortDir: -1, tab: 'single'
  };

  function rangeWindow(range) {
    const days = range === 'all' ? null : Number(range);
    if (!days) return { cur: [-Infinity, Infinity], prev: null };
    return { cur: [NOW - days * 86400, Infinity], prev: [NOW - 2 * days * 86400, NOW - days * 86400] };
  }
  function inWin(v, w) { return v.t >= w[0] && v.t < w[1]; }
  function matches(v) {
    if (state.q) {
      const q = state.q.toLowerCase();
      if (((v.title || '') + ' ' + (v.desc || '')).toLowerCase().indexOf(q) < 0) return false;
    }
    if (state.cat !== '全部' && v.cat !== state.cat) return false;
    return true;
  }

  function currentWorks() {
    const w = rangeWindow(state.range).cur;
    return works.filter((x) => x.first_at >= w[0] && x.first_at < w[1] && matches(x));
  }
  function currentPosts() {
    const out = [];
    currentWorks().forEach((w) => w.posts.forEach((p) => out.push(postAt(p, state.point))));
    return out.filter((p) => p.status !== 'deleted');
  }
  function currentList() {
    const ws = currentWorks();
    if (state.dim === 'platform') {
      const out = [];
      ws.forEach((w) => w.posts.forEach((p) => {
        if (p.status === 'deleted') return;
        out.push(postAt(p, state.point));
      }));
      return out.filter((v) => v.hasStat);
    }
    const out = [];
    ws.forEach((w) => {
      if (!w.main) return;
      const p = postAt(w.main, state.point);
      p.id = w.work_id;
      p._isWork = true;
      p._work = w;
      p.work_id = w.work_id;
      if (!p.hasStat) return;
      out.push(p);
    });
    return out;
  }
  function prevList() {
    const w = rangeWindow(state.range).prev;
    if (!w) return null;
    return works.filter((x) => x.first_at >= w[0] && x.first_at < w[1] && matches(x)).map((x) => x.main).filter(Boolean);
  }
  function allMatched() { return videos.filter((v) => matches(v)); }
  function allWorks() { return works.filter((w) => matches(w)); }

  function agg(list) {
    const n = list.length;
    const views = sum(list, (v) => v.view);
    const likes = sum(list, (v) => v.like), cmts = sum(list, (v) => v.cmt),
      favs = sum(list, (v) => v.fav), shrs = sum(list, (v) => v.shr), subs = sum(list, (v) => v.sub);
    return {
      n, views, likes, cmts, favs, shrs, subs,
      home: sum(list, (v) => v.home),
      c2: meanV(list, 'c2'), c5: meanV(list, 'c5'), comp: meanV(list, 'comp'),
      avg: meanV(list, 'avg'), stay: 1 - meanV(list, 'c2'),
      c2n: cntV(list, 'c2'), c5n: cntV(list, 'c5'), compn: cntV(list, 'comp'), avgn: cntV(list, 'avg'),
      durPlayed: list.filter((v) => v.dur > 0).length,
      inter: views ? (likes + cmts + favs + shrs) / views : 0,
      sub10k: views ? (subs / views) * 10000 : 0,
      medView: median(list.map((v) => Number(v.view) || 0)),
      maxView: list.length ? Math.max.apply(null, list.map((v) => Number(v.view) || 0)) : 0,
      favRate: likes ? favs / likes : 0
    };
  }

  // 平台播放分行：每个平台各算各的，不出现跨平台总和
  function platformBreakdown(list) {
    const posts = [];
    (list || []).forEach((x) => {
      if (x && x._work && x._work.posts) x._work.posts.forEach((p) => posts.push(postAt(p, state.point)));
      else if (x && x.posts) x.posts.forEach((p) => posts.push(postAt(p, state.point)));
      else if (x) posts.push(x);
    });
    const rows = PLATFORM_ORDER.slice(0, 5).map((p) => ({ key: p, name: platformName(p), color: platformColor(p), views: 0, posts: 0, works: 0, deleted: 0 }));
    const idx = {};
    rows.forEach((r) => { idx[r.key] = r; });
    const set = {};
    posts.forEach((p) => {
      const r = idx[p.platform] || idx.other;
      if (!r) return;
      if (p.status === 'deleted') { r.deleted += 1; return; }
      r.posts += 1;
      r.views += Number(p.view) || 0;
      set[p.platform + '|' + p.work_id] = true;
    });
    Object.keys(set).forEach((k) => { const r = idx[k.split('|')[0]]; if (r) r.works += 1; });
    return rows;
  }

  const kpiDefs = [
    { key: 'c2', name: '平均 2 秒跳出率', unit: '%', kind: 'pct', better: 'down', cal: '抖音主平台口径：条均 bounce_rate_2s' },
    { key: 'c5', name: '平均 5 秒完播率', unit: '%', kind: 'pct', better: 'up', cal: '抖音主平台口径：条均 completion_rate_5s' },
    { key: 'comp', name: '平均整体完播率', unit: '%', kind: 'pct', better: 'up', cal: '抖音主平台口径：条均 completion_rate' },
    { key: 'inter', name: '综合互动率', unit: '%', kind: 'pct', better: 'up', cal: '抖音主平台口径：(赞+评+藏+转)/播放' },
    { key: 'sub10k', name: '每万播涨粉数', unit: '人', kind: 'num', better: 'up', cal: '抖音主平台口径：涨粉合计/播放合计×10000' }
  ];

  function bucketSeries(list, key, from, to) {
    const span = to - from;
    const step = span <= 32 * 86400 ? 86400 : span <= 100 * 86400 ? 7 * 86400 : 30 * 86400;
    const buckets = {};
    list.forEach((v) => {
      const b = Math.floor((v.t - from) / step);
      if (!buckets[b]) buckets[b] = [];
      buckets[b].push(v);
    });
    const n = Math.max(1, Math.ceil(span / step));
    const out = [];
    for (let i = 0; i < n; i++) {
      const g = buckets[i] || [];
      let val = 0;
      if (key === 'views' || key === 'subs') val = sum(g, (v) => (key === 'views' ? v.view : v.sub));
      else if (key === 'inter') { const vs = sum(g, (v) => v.view); val = vs ? sum(g, (v) => (Number(v.like) || 0) + (Number(v.cmt) || 0) + (Number(v.fav) || 0) + (Number(v.shr) || 0)) / vs : 0; }
      else if (key === 'sub10k') { const vs = sum(g, (v) => v.view); val = vs ? sum(g, (v) => v.sub) / vs * 10000 : 0; }
      else val = g.length ? meanV(g, key) : 0;
      out.push({ x: from + i * step, v: val, n: g.length });
    }
    return out;
  }

  const DUR_BUCKETS = [
    { name: '≤15s', min: 0, max: 15 }, { name: '15-30s', min: 15, max: 30 },
    { name: '30-60s', min: 30, max: 60 }, { name: '60-120s', min: 60, max: 120 },
    { name: '>120s', min: 120, max: 1e9 }
  ];
  function groupStats(list, keyFn, keys) {
    const groups = {};
    keys.forEach((k) => (groups[k] = []));
    list.forEach((v) => { const k = keyFn(v); if (!k) return; if (!groups[k]) groups[k] = []; groups[k].push(v); });
    return Object.keys(groups).map((k) => {
      const g = groups[k], a = agg(g);
      return { key: k, n: g.length, comp: a.comp, sub10k: a.sub10k, c5: a.c5, c2: a.c2, view: a.views, inter: a.inter };
    }).filter((g) => g.n > 0);
  }
  function byCat(list) {
    const map = {};
    list.forEach((v) => { (map[v.cat] = map[v.cat] || []).push(v); });
    return Object.keys(map).map((k) => {
      const g = map[k], a = agg(g);
      return { key: k, n: g.length, comp: a.comp, sub10k: a.sub10k, c5: a.c5, c2: a.c2, view: a.views, inter: a.inter };
    }).sort((x, y) => y.view - x.view);
  }
  function byDur(list) {
    return DUR_BUCKETS.map((b) => {
      const g = list.filter((v) => v.dur > 0 && v.dur / 1000 >= b.min && (v.dur / 1000 < b.max || (b.max === 1e9 && v.dur / 1000 >= 120)));
      const a = agg(g);
      return { key: b.name, n: g.length, comp: a.comp, sub10k: a.sub10k, c5: a.c5, c2: a.c2, view: a.views, inter: a.inter };
    });
  }

  // ---------- 分位与单条诊断 ----------
  function rankPct(value, arr, lowerBetter) {
    if (!isNum(value) || !arr.length) return null;
    let better = 0;
    arr.forEach((x) => {
      if (!isNum(x)) return;
      if (lowerBetter ? Number(x) >= Number(value) : Number(x) <= Number(value)) better += 1;
    });
    return Math.round(better / arr.length * 100);
  }
  function radarScores(v) {
    const p90 = {
      stay: pctile(statVideos.map((x) => x.stay).filter(isNum), 0.9) || 1,
      c5: pctile(statVideos.map((x) => x.c5).filter(isNum), 0.9) || 1,
      comp: pctile(statVideos.map((x) => x.comp).filter(isNum), 0.9) || 1,
      inter: pctile(statVideos.map((x) => x.inter), 0.9) || 1,
      sub10k: pctile(statVideos.map((x) => x.sub10k), 0.9) || 1
    };
    const scale = (val, top) => (isNum(val) ? clamp(100 * val / (top || 1), 4, 100) : 4);
    const dim = (name, val, baseVal, top) => ({ name: name, v: scale(isNum(val) ? val : baseVal, top), base: scale(baseVal, top), na: !isNum(val) });
    return { dims: [
      dim('黄金2秒留存', v.stay, base.c2 ? 1 - base.c2 : 0, p90.stay),
      dim('5秒钩子力', v.c5, base.c5, p90.c5),
      dim('完整完播', v.comp, base.comp, p90.comp),
      dim('互动粘性', v.inter, base.interNr, p90.inter),
      dim('涨粉转化', v.sub10k, base.sub10k, p90.sub10k)
    ] };
  }
  function diagnose(v) {
    const g = [], b = [];
    const m = { c2: base.c2, c5: base.c5, comp: base.comp, inter: base.interNr, sub10k: base.sub10k };
    if (isNum(v.c5) && v.c5 >= pctile(statVideos.map((x) => x.c5).filter(isNum), 0.75)) g.push(`5 秒钩子够硬：${fmtPct(v.c5)}，进了账号前 25%（均值 ${fmtPct(m.c5)}）`);
    if (isNum(v.c2) && v.stay >= 1 - pctile(statVideos.map((x) => x.c2).filter(isNum), 0.25)) g.push(`2 秒留存 ${fmtPct(v.stay)}，开头没把人赶走`);
    if (v.like > 0 && v.fav / v.like >= 0.3) g.push(`收藏/赞 ${(v.fav / v.like).toFixed(2)}，典型可回看的干货型内容`);
    if (v.inter >= m.inter * 1.4) g.push(`综合互动率 ${fmtPct(v.inter, 2)}，是账号均值 ${fmtPct(m.inter, 2)} 的 ${(v.inter / (m.inter || 1)).toFixed(1)} 倍`);
    if (v.sub10k >= m.sub10k * 1.5 && v.sub > 0) g.push(`每万播涨粉 ${v.sub10k.toFixed(1)} 人，涨粉效率高于均值`);
    if (v.shr > 0 && v.shr / Math.max(1, v.view) >= 0.003) g.push(`转发率 ${fmtPct(v.shr / v.view, 2)}，有往外带的能力`);
    if (isNum(v.c2) && v.c2 > m.c2 * 1.1) b.push(`2 秒跳出 ${fmtPct(v.c2)}，高于账号均值 ${fmtPct(m.c2)}：开头 2 秒在自说自话，约 ${fmtFull(v.view * v.c2)} 次播放没进第 3 秒`);
    if (isNum(v.comp) && v.comp < m.comp * 0.75) b.push(`整体完播只有 ${fmtPct(v.comp)}（均值 ${fmtPct(m.comp)}）：中段留不住，节奏或信息密度有断层`);
    if (v.inter < m.inter * 0.6) b.push(`综合互动率 ${fmtPct(v.inter, 2)}，不到均值六成：看完即走，没给评论/收藏的理由`);
    if (v.sub === 0 && v.view > 500) b.push(`播放 ${fmtNum(v.view)} 但零涨粉：结尾没有关注钩子，主页访问 ${v.home} 也没转化`);
    if (v.home > 0 && v.sub === 0) b.push(`主页访问 ${fmtFull(v.home)} 次却 0 涨粉：简介/置顶没承接住主动来看的人`);
    if (v.st === 5) b.push(`后台标记「减少作品推荐」（review.status=5），这条本身被压了量`);
    if (!g.length) g.push('没有跑出明显亮点，属于结构性平庸：选题和开头都不够尖');
    if (!b.length) b.push('各项指标都不低于账号均值，问题不在单条，在整体选题密度');
    return { good: g, bad: b, m };
  }

  // ---------- 体检卡：五段指标 + 同平台同类型近 30 条分位 ----------
  function refPostsFor(post, work) {
    const type = (work && work.content_type) || post.content_type;
    const pool = videos.filter((x) => x.platform === post.platform && x.status !== 'deleted' &&
      (x.content_type || contentTypeOf(x)) === type && x.t < post.t);
    pool.sort((a, b) => b.t - a.t);
    return pool.slice(0, 30);
  }
  function checkup(post, point) {
    const work = workById(post.work_id);
    const v = postAt(post, point);
    let ref = refPostsFor(post, work);
    if (ref.length < 10) {
      const pool = videos.filter((x) => x.platform === post.platform && x.status !== 'deleted' && x.t < post.t);
      pool.sort((a, b) => b.t - a.t);
      ref = pool.slice(0, 30);
    }
    const dims = [
      { key: 'stay', label: '2 秒留住', value: isNum(v.c2) ? 1 - v.c2 : null, raw: v.c2, lower: false },
      { key: 'c5', label: '5 秒完播', value: isNum(v.c5) ? v.c5 : null, lower: false },
      { key: 'comp', label: '完播', value: isNum(v.comp) ? v.comp : null, lower: false },
      { key: 'inter', label: '互动率', value: isNum(v.view) && v.view > 0 ? (Number(v.like || 0) + Number(v.cmt || 0) + Number(v.fav || 0) + Number(v.shr || 0)) / Number(v.view) : null, lower: false },
      { key: 'sub10k', label: '涨粉率', value: isNum(v.view) && v.view > 0 ? (Number(v.sub || 0) / Number(v.view)) * 10000 : null, lower: false }
    ];
    const sample = ref.length;
    dims.forEach((d) => {
      let arr;
      if (d.key === 'stay') arr = ref.map((x) => (isNum(x.c2) ? 1 - Number(x.c2) : null));
      else if (d.key === 'inter') arr = ref.map((x) => (Number(x.view) > 0 ? (Number(x.like || 0) + Number(x.cmt || 0) + Number(x.fav || 0) + Number(x.shr || 0)) / Number(x.view) : null));
      else if (d.key === 'sub10k') arr = ref.map((x) => (Number(x.view) > 0 ? (Number(x.sub || 0) / Number(x.view)) * 10000 : null));
      else arr = ref.map((x) => (isNum(x[d.key]) ? Number(x[d.key]) : null));
      arr = arr.filter(isNum);
      d.sample = arr.length;
      d.median = median(arr);
      if (d.key === 'stay') d.rawMedian = median(ref.map((x) => x.c2).filter(isNum));
      d.pct = d.sample >= 10 ? rankPct(d.value, arr, d.lower) : null;
      d.status = d.pct == null ? 'na' : d.pct >= 60 ? 'good' : d.pct >= 40 ? 'warn' : 'bad';
      d.unit = d.key === 'sub10k' ? '人/万播' : '%';
    });
    const worst = dims.filter((d) => d.status === 'bad')[0] || dims.filter((d) => d.status === 'warn')[0] || dims.filter((d) => d.status === 'good')[0];
    return { post: v, work, point, dims, sample, conclusion: checkConclusion(worst, v), test: checkTest(worst) };
  }
  function checkConclusion(d, v) {
    if (!d || d.pct == null) {
      return '该平台或该时点的有效样本不足 10 条，按规则不做分位判断，也不编造原因。';
    }
    const valTxt = d.key === 'sub10k' ? d.value.toFixed(1) + ' 人/万播' : fmtPct(d.value);
    if (d.key === 'stay') {
      const diff = (Number(d.value) - (1 - Number(d.rawMedian || 0))) * 100;
      return `${d.label} ${fmtPct(d.value)}，比近 30 条同平台同类型中位数${diff >= 0 ? '高' : '低'} ${Math.abs(diff).toFixed(1)} 个百分点，处于 ${d.pct} 分位。`;
    }
    return `${d.label} ${valTxt}，近 30 条同平台同类型中位数 ${d.key === 'sub10k' ? d.median.toFixed(1) + ' 人/万播' : fmtPct(d.median)}，处于 ${d.pct} 分位。`;
  }
  function checkTest(d) {
    if (!d) return '下次只改一个变量：先把开头第一句改成结论句，其他不动。';
    const map = {
      stay: '下次只改开头前 3 秒：把结论提前到第 1 句，其他不动。',
      c5: '下次只改前 5 秒节奏：删掉铺垫句，让信息点提前出现，其他不动。',
      comp: '下次只改中段结构：把最长的一段拆成两段，其他不动。',
      inter: '下次只改结尾：加一个可站队的问题，其他不动。',
      sub10k: '下次只改关注钩子：结尾加一句明确的关注理由，其他不动。'
    };
    return map[d.key] || map.stay;
  }

  // ---------- 作品贡献环 ----------
  function workStats(work, point) {
    const main = postAt(work.main, point);
    const all = works.map((w) => postAt(w.main, state.point)).filter((p) => p.hasStat);
    const same = all.filter((p) => p.content_type === work.content_type);
    return {
      main, posts: work.posts.length, platforms: work.platforms.length,
      viewPct: rankPct(main.view, all.map((p) => p.view), false),
      compPct: rankPct(main.comp, same.map((p) => p.comp).filter(isNum), false),
      interPct: rankPct(main.inter, same.map((p) => p.inter), false),
      subPct: rankPct(main.sub10k, same.map((p) => p.sub10k), false),
      stayPct: rankPct(main.stay, same.map((p) => p.stay).filter(isNum), false),
      c5Pct: rankPct(main.c5, same.map((p) => p.c5).filter(isNum), false)
    };
  }
  function ringData(work, metric, point) {
    const keys = PLATFORM_ORDER.slice(0, 5);
    const per = {};
    work.posts.forEach((p) => {
      if (p.status === 'deleted') return;
      const v = postAt(p, point);
      let val = null;
      if (metric === 'view') val = isNum(v.view) ? Number(v.view) : null;
      else if (metric === 'comp') val = isNum(v.view) && isNum(v.comp) ? Number(v.view) * Number(v.comp) : null;
      else if (metric === 'sub') val = isNum(v.sub) ? Number(v.sub) : null;
      if (!isNum(val)) return;
      per[p.platform] = (per[p.platform] || 0) + val;
    });
    const segs = keys.map((k) => ({
      key: k, name: platformName(k), color: platformColor(k),
      value: per[k] == null ? null : per[k], missing: per[k] == null
    }));
    const max = Math.max.apply(null, segs.map((s) => s.value || 0).concat([1]));
    segs.forEach((s) => { s.ratio = s.missing ? 0 : s.value / max; });
    return { segs, max, platforms: work.platforms.length, mainName: platformName(work.main ? work.main.platform : 'douyin') };
  }

  // ---------- 同步冲突 ----------
  function conflictGroups() {
    const out = [];
    works.forEach((w) => {
      const ps = w.posts.filter((p) => p.status !== 'deleted').slice().sort((a, b) => a.t - b.t);
      let cluster = [];
      let start = 0;
      ps.forEach((p) => {
        if (!cluster.length) { cluster = [p]; start = p.t; return; }
        if (p.t - start <= 86400) cluster.push(p);
        else {
          if (cluster.length >= 2) out.push(makeConflict(w, cluster));
          cluster = [p]; start = p.t;
        }
      });
      if (cluster.length >= 2) out.push(makeConflict(w, cluster));
    });
    return out.sort((a, b) => b.start - a.start);
  }
  function makeConflict(w, ps) {
    return {
      work_id: w.work_id, title: w.title, posts: ps, count: ps.length,
      start: ps[0].t, end: ps[ps.length - 1].t,
      level: ps.length >= 3 ? 'red' : 'yellow',
      label: ps.length >= 3 ? '多平台同步' : '同步发布',
      text: `同一作品在 24 小时内发了 ${ps.length} 个平台。平台可能判非首发或搬运，流量也可能互相稀释。建议确定一个主平台首发，其余平台错峰发布，分发时改标题、封面或开头三秒。具体规则以各平台当期政策为准。`,
      date: fmtDate(ps[0].t)
    };
  }
  function conflictOfWork(id) { return conflictGroups().filter((c) => c.work_id === id)[0] || null; }
  function conflictDays() {
    const map = {};
    conflictGroups().forEach((c) => { map[c.date] = (map[c.date] || 0) + 1; });
    return map;
  }

  // ---------- 发布日历 ----------
  function calendarData(year, month) {
    const first = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // 周一为第一列
    const postsByDay = {};
    const workByDay = {};
    works.forEach((w) => w.posts.forEach((p) => {
      if (p.status === 'deleted') return;
      const d = fmtDate(p.t);
      (postsByDay[d] = postsByDay[d] || []).push(p);
      (workByDay[d] = workByDay[d] || {})[w.work_id] = w;
    }));
    const cf = conflictDays();
    const empty = [];
    const today = new Date(NOW * 1000);
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
    const lastDay = isCurrentMonth ? today.getDate() : daysInMonth;
    for (let d = 1; d <= lastDay; d++) {
      const key = year + '-' + String(month).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      if (!postsByDay[key]) empty.push(d);
    }
    const gapSet = {};
    empty.forEach((d) => {
      if (empty.indexOf(d - 1) >= 0 || empty.indexOf(d + 1) >= 0) gapSet[d] = true;
    });
    const days = [];
    for (let i = 0; i < lead; i++) days.push({ blank: true });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = year + '-' + String(month).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const ws = Object.keys(workByDay[key] || {}).map((k) => workByDay[key][k]);
      days.push({
        blank: false, day: d, key, works: ws, posts: postsByDay[key] || [],
        conflict: cf[key] || 0, gap: !!gapSet[d]
      });
    }
    while (days.length % 7) days.push({ blank: true });
    const workIds = {};
    let postCount = 0;
    days.forEach((d) => { if (!d.blank) { d.works.forEach((w) => { workIds[w.work_id] = true; }); postCount += d.posts.length; } });
    let conflictCount = 0, gapDays = 0;
    days.forEach((d) => { if (!d.blank) { conflictCount += d.conflict; if (d.gap) gapDays += 1; } });
    return { year, month, days, stats: { works: Object.keys(workIds).length, posts: postCount, conflicts: conflictCount, gaps: gapDays } };
  }

  // ---------- 归并 ----------
  function normTitle(s) {
    return String(s || '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .replace(/#[^#\s]+/g, '')
      .replace(/[（(][^）)]*(?:版|演示)[^）)]*[）)]/g, '')
      .replace(/[，。！？、；：""''（）【】《》…·\-\s~～|/\\]/g, '')
      .toLowerCase();
  }
  function bigrams(s) {
    const out = [];
    for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    return out;
  }
  function jaccard(a, b) {
    const A = {}, B = {};
    bigrams(a).forEach((g) => { A[g] = true; });
    bigrams(b).forEach((g) => { B[g] = true; });
    let inter = 0, union = 0;
    Object.keys(A).forEach((g) => { if (B[g]) inter += 1; union += 1; });
    Object.keys(B).forEach((g) => { if (!A[g]) union += 1; });
    return union ? inter / union : 0;
  }
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = [];
    for (let i = 0; i <= m; i++) { dp[i] = [i]; }
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return dp[m][n];
  }
  function titleSim(a, b) {
    a = normTitle(a); b = normTitle(b);
    if (!a || !b) return 0;
    const j = jaccard(a, b);
    const e = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
    return Math.max(j, e);
  }
  function hamming(a, b) {
    if (!a || !b) return null;
    let dist = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const v = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      dist += (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
    }
    return dist;
  }
  function coverSim(a, b) {
    const d = hamming(a, b);
    if (d == null) return null;
    return 1 - d / 64;
  }
  function durSim(a, b) {
    return 1 - Math.min(1, Math.abs((Number(a) || 0) - (Number(b) || 0)) / 2000);
  }
  function timeSim(a, b) {
    const days = Math.abs((Number(a) || 0) - (Number(b) || 0)) / 86400;
    if (days <= 7) return 1;
    return Math.max(0, (30 - days) / 23);
  }
  function simScore(a, b) {
    const ts = titleSim(a.title, b.title);
    const cs = coverSim(a.cover_hash, b.cover_hash);
    const ds = durSim(a.dur, b.dur);
    const time = timeSim(a.first_at, b.first_at);
    if (cs == null) return ts * 0.60 + ds * 0.20 + time * 0.20;
    return ts * 0.45 + cs * 0.25 + ds * 0.15 + time * 0.15;
  }
  function candidatePair(a, b) {
    if (a.content_type !== b.content_type) return false;
    if (Math.abs((Number(a.dur) || 0) - (Number(b.dur) || 0)) > 2000) return false;
    if (Math.abs((Number(a.first_at) || 0) - (Number(b.first_at) || 0)) > 30 * 86400) return false;
    const d = hamming(a.cover_hash, b.cover_hash);
    if (d != null && d > 8) return false;
    return true;
  }
  function mergeCandidates() {
    const out = [];
    const ws = works.filter((w) => w.status !== 'merged');
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
      const a = ws[i], b = ws[j];
      if (!candidatePair(a, b)) continue;
      const score = simScore(a, b);
      if (score < 0.60) continue;
      out.push({ a, b, score, auto: score >= 0.85, title: titleSim(a.title, b.title), cover: coverSim(a.cover_hash, b.cover_hash), dur: durSim(a.dur, b.dur), time: timeSim(a.first_at, b.first_at) });
    }
    return out.sort((x, y) => y.score - x.score);
  }
  function workById(id) { return works.filter((w) => w.work_id === id)[0] || null; }
  function postById(id) { return videos.filter((v) => v.id === id || v.post_id === id)[0] || null; }
  function mergeWorks(sourceId, targetId) {
    const s = D.works.filter((w) => w.work_id === sourceId)[0];
    const t = D.works.filter((w) => w.work_id === targetId)[0];
    if (!s || !t || s === t) return false;
    const target = Number(t.first_at) <= Number(s.first_at) ? t : s;
    const source = target === t ? s : t;
    D.videos.forEach((v) => { if (v.work_id === source.work_id) v.work_id = target.work_id; });
    source.status = 'merged';
    source.merged_into = target.work_id;
    target.first_at = Math.min(Number(target.first_at) || 0, Number(source.first_at) || 0);
    if (!target.cover_hash) target.cover_hash = source.cover_hash || '';
    logAudit('merge', source.work_id, target.work_id, `《${shorten(source.title, 22)}》并入《${shorten(target.title, 22)}》`);
    rebuild();
    state.selWorkId = target.work_id;
    state.selId = target.work_id;
    return true;
  }
  function splitPost(workId, postId) {
    const w = D.works.filter((x) => x.work_id === workId)[0];
    if (!w) return '';
    const post = D.videos.filter((p) => p.post_id === postId || p.id === postId)[0];
    if (!post) return '';
    let n = 1;
    while (D.works.some((x) => x.work_id === 'W-S' + String(n).padStart(3, '0'))) n += 1;
    const nid = 'W-S' + String(n).padStart(3, '0');
    const nw = {
      work_id: nid, title: post.title, first_at: post.t, content_type: w.content_type,
      topic_tags: ['演示', '拆出记录'], dur: post.dur, cover_hash: '', status: 'active',
      merged_into: '', demo: true
    };
    D.works.push(nw);
    post.work_id = nid;
    logAudit('split', workId, nid, `拆出 ${post.post_id} 到 ${nid}`);
    rebuild();
    state.selWorkId = nid;
    return nid;
  }
  function addSnapshot(postId, checkpoint, vals) {
    const post = D.videos.filter((p) => p.post_id === postId)[0];
    if (!post) return false;
    let n = D.snapshots.length + 1;
    const sid = 'S-M' + String(n).padStart(5, '0');
    const snap = { snapshot_id: sid, post_id: postId, checkpoint: checkpoint, captured_at: Math.round(Date.now() / 1000) };
    SNAP_FIELDS.forEach((k) => { snap[k] = isNum(vals[k]) ? Number(vals[k]) : null; });
    D.snapshots.push(snap);
    logAudit('snapshot', postId, checkpoint, `补录 ${checkpoint} 快照`);
    rebuild();
    return true;
  }

  // ---------- 账号策略归纳 ----------
  function strategy(list) {
    const a = agg(list);
    const cats = byCat(list).filter((c) => c.n >= 3);
    const durs = byDur(list).filter((d) => d.n >= 3);
    const conclusions = [];
    if (cats.length) {
      const best = cats.slice().sort((x, y) => y.sub10k - x.sub10k)[0];
      const bestComp = cats.slice().sort((x, y) => y.comp - x.comp)[0];
      conclusions.push({
        t: `${best.key} 是涨粉效率最高的题材`,
        d: `${best.n} 条样本，每万播涨粉 ${best.sub10k.toFixed(1)} 人，是区间均值 ${a.sub10k.toFixed(1)} 人的 ${(best.sub10k / (a.sub10k || 1)).toFixed(1)} 倍；同题材平均 5 秒完播 ${fmtPct(best.c5)}、完播 ${fmtPct(best.comp)}。选题预算应该往这里压。`
      });
      if (bestComp.key !== best.key) conclusions.push({
        t: `${bestComp.key} 的完播最稳（${fmtPct(bestComp.comp)}）`,
        d: `${bestComp.n} 条样本，2 秒跳出 ${fmtPct(bestComp.c2)}、5 秒完播 ${fmtPct(bestComp.c5)}；但每万播只涨 ${bestComp.sub10k.toFixed(1)} 人，它是留人型，不是涨粉型，适合做承接与信任。`
      });
    }
    if (durs.length) {
      const best = durs.slice().sort((x, y) => y.comp - x.comp)[0];
      conclusions.push({
        t: `${best.key} 时长区间完播率最稳（${fmtPct(best.comp)}）`,
        d: `${best.n} 条样本，5 秒完播 ${fmtPct(best.c5)}、每万播涨粉 ${best.sub10k.toFixed(1)} 人。再往上加时长，完播是掉还是守，按这个区间做 A/B 才好判断。`
      });
    }
    const highBounce = list.filter((v) => v.c2 >= pctile(list.map((x) => x.c2), 0.75));
    const lowBounce = list.filter((v) => v.c2 <= pctile(list.map((x) => x.c2), 0.25));
    if (highBounce.length >= 3) {
      const hc = byCat(highBounce).sort((x, y) => y.n - x.n)[0];
      const hd = byDur(highBounce).filter((d) => d.n >= 2).sort((x, y) => y.n - x.n)[0];
      conclusions.push({
        t: `2 秒跳出最高的那一批，问题集中在 ${[hc ? hc.key : '', hd ? hd.key : ''].filter(Boolean).join(' / ') || '开头节奏'}`,
        d: `跳出最高的 ${highBounce.length} 条（c2 均值 ${fmtPct(meano(highBounce, 'c2'))}）对比最低的 ${lowBounce.length} 条（${fmtPct(meano(lowBounce, 'c2'))}），差距 ${fmtPct(meano(highBounce, 'c2') - meano(lowBounce, 'c2'))}。共性不是题材，是前 2 秒没给结论：高跳出组 5 秒完播仅 ${fmtPct(meano(highBounce, 'c5'))}。`
      });
    }
    return { conclusions: conclusions.slice(0, 3), cats, durs, a };
  }
  function meano(list, k) { const g = list.filter((v) => isNum(v[k])); return g.length ? sum(g, (v) => v[k]) / g.length : 0; }

  function topics(list) {
    const a = agg(list);
    const cats = byCat(list).filter((c) => c.n >= 3);
    const top = list.slice().sort((x, y) => y.view - x.view).slice(0, 5);
    const bestCat = cats.slice().sort((x, y) => y.sub10k - x.sub10k)[0];
    const bestDur = byDur(list).filter((d) => d.n >= 2).sort((x, y) => y.comp - x.comp)[0];
    const out = [];
    if (bestCat) out.push({
      t: `沿「${bestCat.key}」做 1 条带实测数据的硬核款`,
      d: `你该题材每万播涨粉 ${bestCat.sub10k.toFixed(1)} 人、5 秒完播 ${fmtPct(bestCat.c5)}。用「我自己踩了 N 次坑 + 现场跑一遍」的结构，不要只讲结论。`
    });
    if (top[0]) out.push({
      t: `复制《${shorten(top[0].title, 18)}》的爆点结构，换题材不换骨架`,
      d: `它拿了 ${fmtNum(top[0].view)} 播放、${fmtPct(top[0].comp)} 完播、涨粉 ${top[0].sub}；把它的「冲突—翻车—反转」结构套到 AI 实操上，主体换成你现在的主力题材。`
    });
    if (bestDur) out.push({
      t: `压到 ${bestDur.key} 做一条「结论前置」短平快`,
      d: `该时长区间完播 ${fmtPct(bestDur.comp)}，是当前样本里最稳的一档。前 3 秒出结论、8 秒内进正片，别再铺垫。`
    });
    else out.push({ t: '把最近 5 条拆成一条「合集式」复盘', d: '用平台真实数据讲自己的翻车与修正，观点类内容在你账号的互动密度高于纯玩法。' });
    const hooks = [
      `「先说结论：${a.sub10k.toFixed(1)} 人/万播，这是我这批片子的涨粉效率，问题出在前 2 秒。」——用真实数据自曝开场`,
      `「这条我重发了 3 次，第 3 次才跑起来，原因就一个。」——制造缺口，2 秒内给悬念但不给答案`,
      `「别学我这条，${fmtPct(a.c2)} 的人 2 秒就划走了。」——反面教材式开场，最适合你 ${fmtPct(a.c2)} 的平均跳出`
    ];
    return { topics: out, hooks, a };
  }
  function shorten(s, n) { s = s || ''; return s.length > n ? s.slice(0, n) + '…' : s; }

  // ---------- 复盘简报（播放按平台分行，不求和） ----------
  function briefing(list) {
    const a = agg(list);
    const top3 = list.slice().sort((x, y) => y.view - x.view).slice(0, 3);
    const bottom2 = list.filter((v) => v.view >= 300).slice().sort((x, y) => x.comp - y.comp).slice(0, 2);
    const st = strategy(list);
    const tp = topics(list);
    const rangeName = { all: '全部历史', 7: '近 7 天', 30: '近 30 天', 90: '近 90 天' }[state.range];
    const rows = platformBreakdown(list);
    const lines = [];
    lines.push(`# 抖音创作者作战室 · 数据参谋复盘（${rangeName}）`);
    lines.push('');
    lines.push(`> 数据源：脱敏多平台合成演示数据集（非真实账号） · 快照 ${fmtDateTime(D.meta.fetchedAt / 1000)} · 统计范围 ${a.n} 个作品${state.q ? ` · 关键词「${state.q}」` : ''}${state.cat !== '全部' ? ` · 题材「${state.cat}」` : ''}`);
    lines.push('');
    lines.push('## 一、平台播放（分平台并列，不做跨平台求和）');
    lines.push('');
    lines.push('| 平台 | 播放 / 阅读 | 发布记录 | 作品 |');
    lines.push('| --- | --- | --- | --- |');
    rows.forEach((r) => lines.push(`| ${r.name} | ${fmtFull(r.views)} | ${r.posts} | ${r.works} |`));
    lines.push('');
    lines.push('## 二、抖音主平台口径指标');
    lines.push('');
    lines.push('| 指标 | 数值 | 账号全量基准 | 判断 |');
    lines.push('| --- | --- | --- | --- |');
    lines.push(`| 平均 2 秒跳出率 | ${fmtPct(a.c2)} | ${fmtPct(base.c2)} | ${a.c2 <= base.c2 ? '优于基准' : '劣于基准'} |`);
    lines.push(`| 平均 5 秒完播率 | ${fmtPct(a.c5)} | ${fmtPct(base.c5)} | ${a.c5 >= base.c5 ? '优于基准' : '劣于基准'} |`);
    lines.push(`| 平均整体完播率 | ${fmtPct(a.comp)} | ${fmtPct(base.comp)} | ${a.comp >= base.comp ? '优于基准' : '劣于基准'} |`);
    lines.push(`| 综合互动率 | ${fmtPct(a.inter, 2)} | ${fmtPct(base.interNr, 2)} | ${a.inter >= base.interNr ? '优于基准' : '劣于基准'} |`);
    lines.push(`| 每万播涨粉 | ${a.sub10k.toFixed(1)} 人 | ${base.sub10k.toFixed(1)} 人 | ${a.sub10k >= base.sub10k ? '优于基准' : '劣于基准'} |`);
    lines.push(`| 区间涨粉 / 掉粉 | ${fmtFull(a.subs)} / ${fmtFull(sum(list, (v) => v.unsub))} | — | 净增 ${fmtFull(a.subs - sum(list, (v) => v.unsub))} |`);
    lines.push('');
    lines.push('## 三、Top3 标杆拆解');
    lines.push('');
    top3.forEach((v, i) => {
      lines.push(`### ${i + 1}. 《${shorten(v.title, 40)}》`);
      lines.push(`- 平台 ${platformName(v.platform)}｜播放 ${fmtFull(v.view)}｜2 秒跳出 ${fmtPct(v.c2)}｜5 秒完播 ${fmtPct(v.c5)}｜完播 ${fmtPct(v.comp)}`);
      lines.push(`- 互动：赞 ${fmtFull(v.like)}｜评 ${fmtFull(v.cmt)}｜藏 ${fmtFull(v.fav)}｜转 ${fmtFull(v.shr)}｜综合互动率 ${fmtPct(v.inter, 2)}｜涨粉 ${v.sub}`);
      lines.push(`- 可复用点：${v.c5 >= base.c5 ? '5 秒钩子高于均值，' : ''}${v.fav / Math.max(1, v.like) >= 0.25 ? '收藏/赞高，属于可回看干货，' : ''}${v.inter >= base.interNr ? '互动密度高于均值，' : ''}题材落在「${v.cat}」。`);
      lines.push('');
    });
    lines.push('## 四、Bottom2 低留存急救');
    lines.push('');
    bottom2.forEach((v, i) => {
      lines.push(`### ${i + 1}. 《${shorten(v.title, 40)}》`);
      lines.push(`- 平台 ${platformName(v.platform)}｜播放 ${fmtFull(v.view)}｜2 秒跳出 ${fmtPct(v.c2)}｜5 秒完播 ${fmtPct(v.c5)}｜完播 ${fmtPct(v.comp)}｜涨粉 ${v.sub}`);
      lines.push(`- 急救：前 2 秒直接改「结论 + 数字」开口；把主体压到最短档；结尾加一句「想拿这套的直接评论关键词」，把播放转成互动。`);
      lines.push('');
    });
    lines.push('## 五、下期选题清单');
    lines.push('');
    tp.topics.forEach((t, i) => lines.push(`${i + 1}. **${t.t}** —— ${t.d}`));
    lines.push('');
    lines.push('### 开头 5 秒钩子（可直接念）');
    tp.hooks.forEach((h) => lines.push(`- ${h}`));
    lines.push('');
    lines.push('---');
    lines.push(`口径说明：平台指标按各自定义记录，比率类指标不跨平台直接比较；播放量按平台并列，不做总和；涨粉只观察方向，不跨平台相加。本页数值均为脱敏合成演示数据，不代表任何真实账号。`);
    return lines.join('\n');
  }

  rebuild();

  window.T = {
    D, NOW, videos, works, statVideos, base, state,
    PLATFORM_ORDER, PLATFORM_META, CHECKPOINTS, CP_LABEL, SNAP_FIELDS,
    platformName, platformColor, stageTint, contentTypeOf,
    CATS, CAT_ORDER, classify,
    rangeWindow, currentWorks, currentPosts, currentList, prevList, allMatched, allWorks, agg, byCat, byDur, groupStats, bucketSeries,
    DUR_BUCKETS, radarScores, diagnose, strategy, topics, briefing,
    checkup, ringData, workStats, platformBreakdown,
    conflictGroups, conflictOfWork, conflictDays, calendarData, postAt, latestCheckpoint,
    normTitle, titleSim, coverSim, durSim, timeSim, simScore, mergeCandidates,
    mergeWorks, splitPost, addSnapshot, workById, postById, rebuild,
    audit: () => audit, clearAudit,
    fmtNum, fmtFull, fmtPct, fmtDur, fmtDate, fmtDateTime, median, pctile, shorten, interOf, sub10k, isNum, rankPct, latestCheckpoint
  };
})();
