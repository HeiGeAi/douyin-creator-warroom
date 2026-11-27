/* 图表层：纯 SVG 精密绘制，无第三方图表依赖，视觉与全局瑞士清透 × 品牌翡翠绿体系一致 */
(function () {
  const C = {
    ice: '#3B82F6',
    green: '#07C160',
    amber: '#D97706',
    coral: '#E11D48',
    dim: 'rgba(100,116,139,.48)'
  };

  function spark(series, opt) {
    opt = opt || {};
    const w = opt.w || 88, h = opt.h || 28, pad = 3;
    const vals = series.map((d) => d.v);
    const max = Math.max.apply(null, vals.concat([1e-9]));
    const min = Math.min.apply(null, vals.concat([0]));
    const n = Math.max(2, series.length);
    const color = opt.color || C.green;
    const pts = series.map((d, i) => {
      const x = pad + (i / (n - 1)) * (w - pad * 2);
      const y = h - pad - ((d.v - min) / (max - min || 1)) * (h - pad * 2);
      return [x, y];
    });
    if (!pts.length) return '';
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = path + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (h - pad) + ' L' + pts[0][0].toFixed(1) + ' ' + (h - pad) + ' Z';
    const id = 'sg' + Math.random().toString(36).slice(2, 8);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient></defs>
      <path d="${area}" fill="url(#${id})"/>
      <path d="${path}" fill="none" stroke="${color}" stroke-width="1.6" stroke-opacity=".95" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${pts[pts.length - 1][0].toFixed(1)}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="2" fill="${color}"/>
    </svg>`;
  }

  function radar(dims, opt) {
    opt = opt || {};
    const w = opt.w || 300, h = opt.h || 190;
    const cx = w / 2, cy = h / 2 + 2;
    const R = Math.min(w * 0.375, h * 0.375, h / 2 - 22, w / 2 - 36);
    const n = dims.length;
    const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const pt = (i, r) => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r];
    let out = `<svg viewBox="0 0 ${w} ${h}">`;
    for (let ring = 1; ring <= 4; ring++) {
      const r = (R * ring) / 4;
      const pts = dims.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
      out += `<polygon points="${pts}" fill="${ring === 4 ? 'rgba(248,250,252,.7)' : 'none'}" stroke="#E2E8F0" stroke-width="${ring === 4 ? '1' : '.8'}"/>`;
    }
    dims.forEach((_, i) => {
      const p = pt(i, R);
      out += `<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="#E2E8F0" stroke-width=".8"/>`;
    });
    const poly = (vals, color, fill, dash) => {
      const pts = vals.map((v, i) => pt(i, (R * Math.max(2, v)) / 100).map((x) => x.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="${fill}" stroke="${color}" stroke-width="${dash ? '1.2' : '1.8'}" ${dash ? 'stroke-dasharray="3.5 3.5" stroke-opacity=".7"' : ''} stroke-linejoin="round"/>`;
    };
    out += poly(dims.map((d) => d.base), '#94A3B8', 'rgba(148,163,184,.08)', true);
    out += poly(dims.map((d) => d.v), C.green, 'rgba(7,193,96,.16)', false);
    dims.forEach((d, i) => {
      const p = pt(i, R * Math.max(2, d.v) / 100);
      out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#FFFFFF" stroke="${d.na ? '#94A3B8' : C.green}" stroke-width="1.8"/>`;
    });
    dims.forEach((d, i) => {
      const p = pt(i, R + 16);
      const anchor = Math.abs(p[0] - cx) < 8 ? 'middle' : p[0] > cx ? 'start' : 'end';
      out += `<text x="${p[0].toFixed(1)}" y="${(p[1] + 3).toFixed(1)}" text-anchor="${anchor}" font-size="${R < 56 ? 9.8 : 10.5}" font-weight="500" fill="#475569" font-family="-apple-system, PingFang SC, sans-serif">${d.name}</text>`;
    });
    out += '</svg>';
    return out;
  }

  function dualBars(groups, opt) {
    opt = opt || {};
    const w = opt.w || 520, h = opt.h || 132;
    const padL = 32, padR = 14, padT = 20, padB = 28;
    const innerW = w - padL - padR, innerH = Math.max(24, h - padT - padB);
    const maxComp = Math.max.apply(null, groups.map((g) => g.comp).concat([0.001]));
    const maxSub = Math.max.apply(null, groups.map((g) => g.sub10k).concat([0.001]));
    const gw = innerW / Math.max(1, groups.length);
    const barW = Math.min(20, gw * 0.28);
    const gap = 3;
    let out = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">`;
    for (let i = 0; i <= 2; i++) {
      const y = padT + (innerH * i) / 2;
      out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#E4EBF3" stroke-width="1" stroke-dasharray="3 4"/>`;
    }
    out += `<line x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}" stroke="#CBD5E1" stroke-width="1"/>`;
    groups.forEach((g, i) => {
      const cxp = padL + gw * i + gw / 2;
      const hc = (g.comp / (maxComp || 1)) * innerH;
      const hs = (g.sub10k / (maxSub || 1)) * innerH;
      const yC = padT + innerH - hc, yS = padT + innerH - hs;
      const xC = cxp - barW - gap / 2;
      const xS = cxp + gap / 2;
      out += `<rect x="${xC.toFixed(1)}" y="${yC.toFixed(1)}" width="${barW}" height="${Math.max(2, hc).toFixed(1)}" rx="4" fill="#3B82F6" fill-opacity=".86"/>`;
      out += `<rect x="${xS.toFixed(1)}" y="${yS.toFixed(1)}" width="${barW}" height="${Math.max(2, hs).toFixed(1)}" rx="4" fill="#07C160" fill-opacity=".88"/>`;
      out += `<text x="${(xC + barW / 2).toFixed(1)}" y="${(yC - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1E3A8A" font-family="SF Mono, Menlo, monospace">${(g.comp * 100).toFixed(0)}%</text>`;
      out += `<text x="${(xS + barW / 2).toFixed(1)}" y="${(yS - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#065F46" font-family="SF Mono, Menlo, monospace">${g.sub10k.toFixed(0)}</text>`;
      const label = g.key.length > 10 ? g.key.slice(0, 10) + '…' : g.key;
      out += `<text x="${cxp.toFixed(1)}" y="${(h - 13).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="500" fill="#334155" font-family="-apple-system, PingFang SC, sans-serif">${label}</text>`;
      out += `<text x="${cxp.toFixed(1)}" y="${(h - 2).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="#94A3B8" font-family="SF Mono, Menlo, monospace">n=${g.n}</text>`;
    });
    out += `<text x="${padL - 6}" y="${(padT + 4).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#94A3B8" font-family="SF Mono, Menlo, monospace">${(maxComp * 100).toFixed(0)}%</text>`;
    out += `<text x="${padL - 6}" y="${(padT + innerH + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#94A3B8" font-family="SF Mono, Menlo, monospace">0</text>`;
    out += '</svg>';
    return out;
  }

  window.Charts = { spark, radar, dualBars, C };
})();
