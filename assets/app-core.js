/* 核心数据层：全部指标由演示数据字段在前端实时计算，无任何写死数值 */
(function () {
  const D = window.DY_DATA;
  const fetchedAt = Math.round(D.meta.fetchedAt / 1000); // 抓取时刻，统一时点口径
  // Keep the original demo timestamp intact. Imported publications can extend the range.
  let NOW = fetchedAt;

  // ---------- 工具 ----------
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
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
  function meanV(list, k) {
    const sample = list.filter((v) => isNum(v[k]));
    return sample.length ? mean(sample, (v) => v[k]) : null;
  }
  const cntV = (list, k) => list.filter((v) => isNum(v[k])).length;
  function fmtPct(x, d = 1) {
    if (!isNum(x)) return '—';
    return (Number(x) * 100).toFixed(d) + '%';
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  // Dates without an offset are imported at midnight in China. Display in the same zone.
  function fmtDate(t) {
    return fmtDateTime(t).slice(0, 10);
  }
  function fmtDateTime(t) {
    return new Date(((Number(t) || 0) + 8 * 3600) * 1000).toISOString().slice(0, 16).replace('T', ' ');
  }

  // ---------- 题材自动聚类（基于标题+正文关键词打分） ----------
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
  const interOf = (v) => (v.view > 0 ? (v.like + v.cmt + v.fav + v.shr) / v.view : 0);
  const sub10k = (v) => (v.view > 0 ? (v.sub / v.view) * 10000 : 0);
  const stay2s = (v) => (isNum(v.c2) ? 1 - v.c2 : null); // 黄金2秒留存

  const prepareVideo = (v) => Object.assign({}, v, {
    cat: classify(v),
    inter: interOf(v),
    sub10k: sub10k(v),
    stay: stay2s(v),
    hasStat: v.view > 0
  });

  const videos = D.videos.map(prepareVideo);
  const statVideos = [];
  const base = {};
  function rebuildStats() {
    statVideos.length = 0;
    for (const v of videos) if (v.hasStat) statVideos.push(v);
    const a = agg(statVideos);
    Object.assign(base, {
      n: a.n, view: a.views, c2: a.c2, c5: a.c5, comp: a.comp, avg: a.avg,
      c2n: a.c2n, c5n: a.c5n, compn: a.compn, avgn: a.avgn,
      interNr: a.inter, sub10k: a.sub10k, like: a.likes, cmt: a.cmts,
      fav: a.favs, shr: a.shrs, sub: a.subs, home: a.home
    });
  }
  rebuildStats();

  function importRows(rows) {
    const added = rows.map((row, i) => {
      const video = {
        ...row, id: 'csv-' + (videos.length + i), type: row.dur ? 2 : 1,
        st: 0, prop: 0, unsub: 0, fan: 0, dis: 0, cover: '', stats: row.view > 0,
        imported: true
      };
      for (const k of ['like', 'cmt', 'fav', 'shr', 'sub', 'home']) {
        if (video[k] == null) video[k] = 0;
      }
      return prepareVideo(video);
    });
    // Keep the exported array identities and the file's original row order.
    for (const v of added) if (Number.isFinite(v.t)) NOW = Math.max(NOW, v.t);
    const all = added.concat(videos);
    videos.length = 0;
    for (const v of all) videos.push(v);
    rebuildStats();
    return added;
  }

  const state = {
    range: '90', q: '', cat: '全部', view: 'A',
    selId: statVideos[0] ? statVideos[0].id : videos[0].id,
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
      if ((v.title + ' ' + (v.desc || '')).toLowerCase().indexOf(q) < 0) return false;
    }
    if (state.cat !== '全部' && v.cat !== state.cat) return false;
    return true;
  }

  function currentList() {
    const w = rangeWindow(state.range).cur;
    return videos.filter((v) => v.hasStat && inWin(v, w) && matches(v));
  }
  function allMatched() { return videos.filter((v) => matches(v)); }

  function agg(list) {
    const c2 = meanV(list, 'c2');
    const n = list.length;
    const views = sum(list, (v) => v.view);
    const likes = sum(list, (v) => v.like), cmts = sum(list, (v) => v.cmt),
      favs = sum(list, (v) => v.fav), shrs = sum(list, (v) => v.shr), subs = sum(list, (v) => v.sub);
    return {
      n, views, likes, cmts, favs, shrs, subs,
      home: sum(list, (v) => v.home),
      c2, c5: meanV(list, 'c5'), comp: meanV(list, 'comp'),
      avg: meanV(list, 'avg'), stay: c2 == null ? null : 1 - c2,
      c2n: cntV(list, 'c2'), c5n: cntV(list, 'c5'), compn: cntV(list, 'comp'), avgn: cntV(list, 'avg'),
      durPlayed: list.filter((v) => v.dur > 0).length,
      inter: views ? (likes + cmts + favs + shrs) / views : 0,
      sub10k: views ? (subs / views) * 10000 : 0,
      medView: median(list.map((v) => v.view)),
      maxView: list.reduce((m, v) => Math.max(m, v.view), 0),
      favRate: likes ? favs / likes : 0
    };
  }

  function prevList() {
    const w = rangeWindow(state.range).prev;
    if (!w) return null;
    return videos.filter((v) => v.hasStat && inWin(v, w) && matches(v));
  }

  const kpiDefs = [
    { key: 'views', name: '总播放量', unit: '次', kind: 'num', better: 'up', cal: '口径：筛选区间内作品播放量求和（创作者后台 view_count）' },
    { key: 'c2', name: '平均 2 秒跳出率', unit: '%', kind: 'pct', better: 'down', cal: '口径：条均 bounce_rate_2s，越低越好' },
    { key: 'c5', name: '平均 5 秒完播率', unit: '%', kind: 'pct', better: 'up', cal: '口径：条均 completion_rate_5s' },
    { key: 'comp', name: '平均整体完播率', unit: '%', kind: 'pct', better: 'up', cal: '口径：条均 completion_rate（看完人数/播放）' },
    { key: 'inter', name: '综合互动率', unit: '%', kind: 'pct', better: 'up', cal: '口径：(赞+评+藏+转)/播放，按区间汇总计算' },
    { key: 'sub10k', name: '每万播涨粉数', unit: '人', kind: 'num', better: 'up', cal: '口径：区间涨粉合计/播放合计×10000（subscribe_count）' }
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
    const n = Math.max(1, Math.floor(span / step) + 1);
    const out = [];
    for (let i = 0; i < n; i++) {
      const g = buckets[i] || [];
      let val = 0;
      if (key === 'views' || key === 'subs') val = sum(g, (v) => (key === 'views' ? v.view : v.sub));
      else if (key === 'inter') { const vs = sum(g, (v) => v.view); val = vs ? sum(g, (v) => v.like + v.cmt + v.fav + v.shr) / vs : 0; }
      else if (key === 'sub10k') { const vs = sum(g, (v) => v.view); val = vs ? sum(g, (v) => v.sub) / vs * 10000 : 0; }
      else val = g.length ? meanV(g, key) : 0;
      out.push({ x: from + i * step, v: val, n: g.length });
    }
    return out;
  }

  // 时长区间
  const DUR_BUCKETS = [
    { name: '≤15s', min: 0, max: 15 },
    { name: '15-30s', min: 15, max: 30 },
    { name: '30-60s', min: 30, max: 60 },
    { name: '60-120s', min: 60, max: 120 },
    { name: '>120s', min: 120, max: Infinity }
  ];

  function groupStats(list, keyFn, keys) {
    const groups = {};
    keys.forEach((k) => (groups[k] = []));
    list.forEach((v) => {
      const k = keyFn(v);
      if (!k) return;
      if (!groups[k]) groups[k] = [];
      groups[k].push(v);
    });
    return Object.keys(groups).map((k) => {
      const g = groups[k];
      const a = agg(g);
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
      const g = list.filter((v) => v.dur / 1000 > b.min && v.dur / 1000 <= b.max);
      const a = agg(g);
      return { key: b.name, n: g.length, comp: a.comp, sub10k: a.sub10k, c5: a.c5, c2: a.c2, view: a.views, inter: a.inter };
    });
  }

  function totalViewsOf(v) { return v.view; }

  // ---------- 单条诊断 ----------
  function radarScores(v) {
    const p90 = {
      stay: pctile(statVideos.map((x) => x.stay).filter(isNum), 0.9) || 1,
      c5: pctile(statVideos.map((x) => x.c5).filter(isNum), 0.9) || 1,
      comp: pctile(statVideos.map((x) => x.comp).filter(isNum), 0.9) || 1,
      inter: pctile(statVideos.map((x) => x.inter), 0.9) || 1,
      sub10k: pctile(statVideos.map((x) => x.sub10k), 0.9) || 1
    };
    const scale = (val, top) => (isNum(val) ? clamp(100 * val / (top || 1), 4, 100) : 4);
    const dim = (name, val, baseVal, top) => ({
      name: name,
      v: scale(isNum(val) ? val : baseVal, top),
      base: scale(baseVal, top),
      na: !isNum(val)
    });
    return {
      dims: [
        dim('黄金2秒留存', v.stay, isNum(base.c2) ? 1 - base.c2 : 0, p90.stay),
        dim('5秒钩子力', v.c5, base.c5, p90.c5),
        dim('完整完播', v.comp, base.comp, p90.comp),
        dim('互动粘性', v.inter, base.interNr, p90.inter),
        dim('涨粉转化', v.sub10k, base.sub10k, p90.sub10k)
      ]
    };
  }

  function diagnose(v) {
    const g = [], b = [];
    const m = {
      c2: base.c2, c5: base.c5, comp: base.comp, inter: base.interNr, sub10k: base.sub10k
    };
    if (isNum(v.c5) && v.c5 >= pctile(statVideos.map((x) => x.c5).filter(isNum), 0.75)) g.push(`5 秒钩子够硬：${fmtPct(v.c5)}，进了账号前 25%（均值 ${fmtPct(m.c5)}）`);
    if (isNum(v.c2) && v.stay >= 1 - pctile(statVideos.map((x) => x.c2).filter(isNum), 0.25)) g.push(`2 秒留存 ${fmtPct(v.stay)}，开头没把人赶走`);
    if (v.like > 0 && v.fav / v.like >= 0.3) g.push(`收藏/赞 ${(v.fav / v.like).toFixed(2)}，典型可回看的干货型内容`);
    if (v.inter >= m.inter * 1.4) g.push(`综合互动率 ${fmtPct(v.inter, 2)}，是账号均值 ${fmtPct(m.inter, 2)} 的 ${(v.inter / (m.inter || 1)).toFixed(1)} 倍`);
    if (v.sub10k >= m.sub10k * 1.5 && v.sub > 0) g.push(`每万播涨粉 ${v.sub10k.toFixed(1)} 人，涨粉效率高于均值 ${fmtPct(m.sub10k / 100, 0)} 口径`);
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

  // ---------- 账号策略归纳 ----------
  function strategy(list) {
    const a = agg(list);
    const cats = byCat(list).filter((c) => c.n >= 3);
    const durs = byDur(list).filter((d) => d.n >= 3 && isNum(d.comp));
    const conclusions = [];

    if (cats.length) {
      const best = cats.slice().sort((x, y) => y.sub10k - x.sub10k)[0];
      const bestComp = cats.filter((c) => isNum(c.comp)).sort((x, y) => y.comp - x.comp)[0];
      conclusions.push({
        t: `${best.key} 是涨粉效率最高的题材`,
        d: `${best.n} 条样本，每万播涨粉 ${best.sub10k.toFixed(1)} 人，是区间均值 ${a.sub10k.toFixed(1)} 人的 ${(best.sub10k / (a.sub10k || 1)).toFixed(1)} 倍；同题材平均 5 秒完播 ${fmtPct(best.c5)}、完播 ${fmtPct(best.comp)}。选题预算应该往这里压。`
      });
      if (bestComp && bestComp.key !== best.key) conclusions.push({
        t: `${bestComp.key} 的完播最稳（${fmtPct(bestComp.comp)}）`,
        d: `${bestComp.n} 条样本，2 秒跳出 ${fmtPct(bestComp.c2)}、5 秒完播 ${fmtPct(bestComp.c5)}；但每万播只涨 ${bestComp.sub10k.toFixed(1)} 人——它是留人型，不是涨粉型，适合做承接与信任，不适合当拉新主力。`
      });
    }
    if (durs.length) {
      const best = durs.slice().sort((x, y) => y.comp - x.comp)[0];
      conclusions.push({
        t: `${best.key} 时长区间完播率最稳（${fmtPct(best.comp)}）`,
        d: `${best.n} 条样本，5 秒完播 ${fmtPct(best.c5)}、每万播涨粉 ${best.sub10k.toFixed(1)} 人。再往上加时长，完播是掉还是守，按这个区间做 A/B 才好判断。`
      });
    }
    // 2 秒跳出偏高的共性
    const bounce = list.filter((v) => isNum(v.c2));
    const rates = bounce.map((v) => v.c2);
    const high = pctile(rates, 0.75), low = pctile(rates, 0.25);
    const highBounce = bounce.filter((v) => v.c2 >= high);
    const lowBounce = bounce.filter((v) => v.c2 <= low);
    if (highBounce.length >= 3) {
      const hc = byCat(highBounce).sort((x, y) => y.n - x.n)[0];
      const hd = byDur(highBounce).filter((d) => d.n >= 2).sort((x, y) => y.n - x.n)[0];
      conclusions.push({
        t: `2 秒跳出最高的那一批，问题集中在 ${
          [hc ? hc.key : '', hd ? hd.key : ''].filter(Boolean).join(' / ') || '开头节奏'}`,
        d: `跳出最高的 ${highBounce.length} 条（c2 均值 ${fmtPct(meanV(highBounce, 'c2'))}）对比最低的 ${lowBounce.length} 条（${fmtPct(meanV(lowBounce, 'c2'))}），差距 ${fmtPct(meanV(highBounce, 'c2') - meanV(lowBounce, 'c2'))}。共性不是题材，是前 2 秒没给结论：高跳出组 5 秒完播仅 ${fmtPct(meanV(highBounce, 'c5'))}。`
      });
    }
    return { conclusions: conclusions.slice(0, 3), cats, durs, a };
  }

  function topics(list) {
    const a = agg(list);
    const cats = byCat(list).filter((c) => c.n >= 3);
    const top = list.slice().sort((x, y) => y.view - x.view).slice(0, 5);
    const bestCat = cats.slice().sort((x, y) => y.sub10k - x.sub10k)[0];
    const bestDur = byDur(list).filter((d) => d.n >= 2 && isNum(d.comp)).sort((x, y) => y.comp - x.comp)[0];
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
    ];
    if (isNum(a.c2)) hooks.push(`「别学我这条，${fmtPct(a.c2)} 的人 2 秒就划走了。」——反面教材式开场，最适合你 ${fmtPct(a.c2)} 的平均跳出`);
    return { topics: out, hooks, a };
  }

  function shorten(s, n) { s = s || ''; return s.length > n ? s.slice(0, n) + '…' : s; }

  // ---------- 复盘简报 ----------
  function compareMetric(value, reference, lowerBetter = false) {
    if (!isNum(value) || !isNum(reference)) return '暂无数据';
    if (value === reference) return '持平';
    return (lowerBetter ? value < reference : value > reference) ? '优于基准' : '劣于基准';
  }

  function briefing(list) {
    const a = agg(list);
    const top3 = list.slice().sort((x, y) => y.view - x.view).slice(0, 3);
    const bottom2 = list.filter((v) => v.view >= 300 && isNum(v.comp)).slice().sort((x, y) => x.comp - y.comp).slice(0, 2);
    const st = strategy(list);
    const tp = topics(list);
    const rangeName = { all: '全部历史', 7: '近 7 天', 30: '近 30 天', 90: '近 90 天' }[state.range];
    const lines = [];
    lines.push(`# 抖音创作者作战室 · 数据参谋复盘（${rangeName}）`);
    lines.push('');
    const source = videos.some((v) => v.imported) ? '演示数据和本地补录' : '脱敏合成演示数据集（非真实账号）';
    lines.push(`> 数据源：${source} · 统计截至 ${fmtDateTime(NOW)} · 统计范围 ${a.n} 条有数据作品${state.q ? ` · 关键词「${state.q}」` : ''}${state.cat !== '全部' ? ` · 题材「${state.cat}」` : ''}`);
    lines.push('');
    lines.push('## 一、核心数据总览');
    lines.push('');
    lines.push('| 指标 | 数值 | 账号全量基准 | 判断 |');
    lines.push('| --- | --- | --- | --- |');
    lines.push(`| 总播放量 | ${fmtFull(a.views)} | ${fmtFull(base.view)} | ${a.views === base.view ? '持平' : a.views > base.view ? '高于全量累计' : '低于全量累计'} |`);
    lines.push(`| 平均 2 秒跳出率 | ${fmtPct(a.c2)} | ${fmtPct(base.c2)} | ${compareMetric(a.c2, base.c2, true)} |`);
    lines.push(`| 平均 5 秒完播率 | ${fmtPct(a.c5)} | ${fmtPct(base.c5)} | ${compareMetric(a.c5, base.c5)} |`);
    lines.push(`| 平均整体完播率 | ${fmtPct(a.comp)} | ${fmtPct(base.comp)} | ${compareMetric(a.comp, base.comp)} |`);
    lines.push(`| 综合互动率 | ${fmtPct(a.inter, 2)} | ${fmtPct(base.interNr, 2)} | ${compareMetric(a.inter, base.interNr)} |`);
    lines.push(`| 每万播涨粉 | ${a.sub10k.toFixed(1)} 人 | ${base.sub10k.toFixed(1)} 人 | ${compareMetric(a.sub10k, base.sub10k)} |`);
    lines.push(`| 区间涨粉 / 掉粉 | ${fmtFull(a.subs)} / ${fmtFull(sum(list, (v) => v.unsub))} | — | 净增 ${fmtFull(a.subs - sum(list, (v) => v.unsub))} |`);
    lines.push(`| 主页访问 | ${fmtFull(a.home)} | — | 每万播带来 ${(a.home / Math.max(1, a.views) * 10000).toFixed(1)} 次主页访问 |`);
    lines.push('');
    lines.push('## 二、Top3 标杆拆解');
    lines.push('');
    top3.forEach((v, i) => {
      lines.push(`### ${i + 1}. 《${shorten(v.title, 40)}》`);
      lines.push(`- 播放 ${fmtFull(v.view)}｜2 秒跳出 ${fmtPct(v.c2)}｜5 秒完播 ${fmtPct(v.c5)}｜完播 ${fmtPct(v.comp)}｜平均播放 ${isNum(v.avg) ? v.avg.toFixed(1) : '—'} 秒`);
      lines.push(`- 互动：赞 ${fmtFull(v.like)}｜评 ${fmtFull(v.cmt)}｜藏 ${fmtFull(v.fav)}｜转 ${fmtFull(v.shr)}｜综合互动率 ${fmtPct(v.inter, 2)}｜涨粉 ${v.sub}｜主页访问 ${fmtFull(v.home)}`);
      lines.push(`- 可复用点：${isNum(v.c5) && isNum(base.c5) && v.c5 > base.c5 ? '5 秒钩子高于均值，' : ''}${v.fav / Math.max(1, v.like) >= 0.25 ? '收藏/赞高，属于可回看干货，' : ''}${v.inter > base.interNr ? '互动密度高于均值，' : ''}题材落在「${v.cat}」。`);
      lines.push('');
    });
    lines.push('## 三、Bottom2 低留存急救');
    lines.push('');
    bottom2.forEach((v, i) => {
      lines.push(`### ${i + 1}. 《${shorten(v.title, 40)}》`);
      lines.push(`- 播放 ${fmtFull(v.view)}｜2 秒跳出 ${fmtPct(v.c2)}｜5 秒完播 ${fmtPct(v.c5)}｜完播 ${fmtPct(v.comp)}｜涨粉 ${v.sub}`);
      lines.push(`- 急救：前 2 秒直接改「结论 + 数字」开口；把主体压到 ${byDur(list)[0] && byDur(list)[0].n ? '最短档' : '15-30 秒'}；结尾加一句「想拿这套的直接评论关键词」，把播放转成互动。`);
      lines.push('');
    });
    lines.push('## 四、下期选题清单');
    lines.push('');
    tp.topics.forEach((t, i) => lines.push(`${i + 1}. **${t.t}** —— ${t.d}`));
    lines.push('');
    lines.push('### 开头 5 秒钩子（可直接念）');
    tp.hooks.forEach((h) => lines.push(`- ${h}`));
    lines.push('');
    lines.push('---');
    lines.push(`口径说明：字段口径对齐平台创作者后台指标（view_count / bounce_rate_2s / completion_rate_5s / completion_rate / avg_view_second / like_count / comment_count / favorite_count / share_count / subscribe_count / homepage_visit_count）；示例数据均为合成，CSV 补录仅在本机参与统计。综合互动率与每万播涨粉为前端按区间汇总计算。`);
    return lines.join('\n');
  }

  window.T = {
    D, get NOW() { return NOW; }, videos, statVideos, base, state, importRows,
    CATS, CAT_ORDER, classify,
    rangeWindow, currentList, prevList, allMatched, agg, byCat, byDur, groupStats, bucketSeries,
    DUR_BUCKETS, radarScores, diagnose, strategy, topics, briefing,
    fmtNum, fmtFull, fmtPct, fmtDur, fmtDate, fmtDateTime, median, pctile, shorten, interOf, sub10k
  };
})();
