/* CSV input shared by the offline page and the multi-file application. */
(function () {
  'use strict';

  function fail(line, message) {
    throw new Error('第 ' + line + ' 行，' + message);
  }

  // Pick one separator from the header, then honor quoted fields across physical lines.
  function readRecords(text) {
    const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const records = [];
    let line = 1, start = 1, separator = '';
    let fields = [], value = '', quoted = false, closed = false;
    function finishField() {
      fields.push(closed ? value : value.trim());
      value = '';
      closed = false;
    }
    for (let i = 0; i <= source.length; i++) {
      const ch = source[i];
      if (quoted) {
        if (ch === undefined) fail(start, '引号未闭合');
        if (ch === '"' && source[i + 1] === '"') { value += '"'; i++; }
        else if (ch === '"') { quoted = false; closed = true; }
        else {
          if (ch === '\n') line++;
          value += ch;
        }
        continue;
      }
      if (!records.length && !separator && [',', ';', '\t'].includes(ch)) separator = ch;
      if (ch === '\n' || ch === undefined) {
        if (fields.length || value.trim() || closed) {
          finishField();
          records.push({ line: start, fields });
          fields = [];
        }
        value = '';
        start = ++line;
      } else if (ch === separator) {
        finishField();
      } else if (closed) {
        if (!/\s/.test(ch)) fail(start, '闭合引号后应为分隔符或换行');
      } else if (ch === '"') {
        if (value.trim()) fail(start, '字段中的双引号需要转义');
        value = '';
        quoted = true;
      } else {
        value += ch;
      }
    }
    if (records.length < 2) throw new Error('CSV 至少需要表头和一行数据');
    return records;
  }

  const aliases = {
    title: ['标题', '文案', 'biaoti'], date: ['日期', '发布时间', 'time', 't', 'shijian'],
    view: ['播放', '播放量', 'play', 'bofang'], dur: ['时长', 'duration', 'shichang'],
    c2: ['2s跳出', '跳出率', 'retain2', 'miao2'], c5: ['5s完播', '5秒完播', 'win5', 'miao5'],
    comp: ['完播', '完播率', 'wanbo'], avg: ['平均播放', '平均播放时长'],
    like: ['点赞'], cmt: ['评论', 'comment'], fav: ['收藏', 'favorite'],
    shr: ['转发', 'share'], sub: ['涨粉'], home: ['主页访问'],
  };
  const canonical = new Map();
  for (const [key, names] of Object.entries(aliases)) {
    for (const name of names) canonical.set(name, key);
  }

  function timestamp(raw, line) {
    if (/^\d{10}$/.test(raw)) return Number(raw);
    if (/^\d{13}$/.test(raw)) return Math.floor(Number(raw) / 1000);
    const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{1,2}):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(raw);
    if (!parts) fail(line, 'date 请填日期、日期时间或 10/13 位时间戳');
    const [, year, month, day, hour = '0', minute = '00', second = '00', zone = '+08:00'] = parts;
    const pad = (x) => x.padStart(2, '0');
    const date = [year, pad(month), pad(day)].join('-');
    const midnight = new Date(date + 'T00:00:00Z');
    const ms = Date.parse(date + 'T' + pad(hour) + ':' + minute + ':' + second + zone);
    if (!Number.isFinite(ms) || Number(hour) > 23 || !Number.isFinite(+midnight)
        || midnight.toISOString().slice(0, 10) !== date) fail(line, 'date 不是有效日期时间');
    return Math.floor(ms / 1000);
  }

  function numeric(raw, line, key) {
    if (!raw) return null;
    const text = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(raw) ? raw.replace(/,/g, '') : raw;
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) {
      fail(line, key + ' 需要非负数');
    }
    const value = Number(text);
    if (value > Number.MAX_SAFE_INTEGER || (value === 0 && /[1-9]/.test(text))) fail(line, key + ' 超出范围');
    return value;
  }

  function rate(raw, line, key) {
    if (!raw) return null;
    const percent = /[%％]$/.test(raw);
    const n = numeric(percent ? raw.slice(0, -1).trim() : raw, line, key);
    if (n === null || n > 100) fail(line, key + ' 应在 0% 到 100% 之间');
    const value = percent || n > 1 ? n / 100 : n;
    if (n > 0 && value === 0) fail(line, key + ' 超出范围');
    return value;
  }

  function duration(raw, line) {
    if (!raw) return 0;
    let ms;
    if (raw.includes(':')) {
      const parts = /^(?:(\d+):)?(\d+):([0-5]?\d(?:\.\d{1,3})?)$/.exec(raw);
      if (!parts || (parts[1] != null && +parts[2] > 59)) fail(line, 'dur 请填毫秒数或分:秒');
      ms = ((Number(parts[1] || 0) * 60 + Number(parts[2])) * 60 + Number(parts[3])) * 1000;
    } else {
      ms = numeric(raw, line, 'dur');
    }
    if (!Number.isSafeInteger(Math.round(ms))) fail(line, 'dur 超出范围');
    return Math.round(ms);
  }

  // Normalize the entire batch first. Consumers never see a partially validated file.
  function parseCSV(text) {
    const [header, ...records] = readRecords(text);
    const names = header.fields.map((s) => s.trim().toLowerCase()).map((k) => canonical.get(k) || k);
    if (!names.includes('title') && names.includes('desc')) names[names.indexOf('desc')] = 'title';
    if (new Set(names).size !== names.length) fail(header.line, '表头有重复列');
    for (const key of ['title', 'date', 'view']) {
      if (!names.includes(key)) fail(header.line, '缺少必需列 ' + key);
    }
    return records.map(({ fields, line }) => {
      if (fields.length !== names.length) fail(line, '列数应为 ' + names.length + '，实际为 ' + fields.length);
      const row = Object.create(null);
      names.forEach((name, i) => { row[name] = name === 'title' ? fields[i] : fields[i].trim(); });
      if (!row.title.trim() || !row.date || !row.view) fail(line, 'title、date 和 view 都必须填写');
      const view = numeric(row.view, line, 'view');
      if (!Number.isSafeInteger(view) || /\.\d*[1-9]/.test(row.view)) fail(line, 'view 需要非负整数');
      const result = {
        title: row.title, t: timestamp(row.date, line), view, dur: duration(row.dur, line),
        desc: row.desc || row.title,
      };
      for (const key of ['c2', 'c5', 'comp']) result[key] = rate(row[key], line, key);
      result.avg = numeric(row.avg, line, 'avg');
      for (const key of ['like', 'cmt', 'fav', 'shr', 'sub', 'home']) {
        const count = numeric(row[key], line, key);
        if (count !== null && (!Number.isSafeInteger(count) || /\.\d*[1-9]/.test(row[key]))) {
          fail(line, key + ' 需要非负整数');
        }
        result[key] = count;
      }
      return result;
    });
  }

  // The textarea holds the entire file. A pending reader may populate it only while current.
  function bindDialog({ toggle, apply, toast }) {
    const get = (id) => document.getElementById(id);
    const editor = get('csvMd'), file = get('csvFile'), submit = get('csvDo');
    let pending = null;
    function cancelRead() {
      const reader = pending;
      pending = null;
      if (reader && reader.readyState === 1) reader.abort();
      submit.disabled = false;
    }
    function show(visible) {
      cancelRead();
      file.value = '';
      editor.value = '';
      toggle(visible);
    }
    get('csvBtn').addEventListener('click', () => show(true));
    get('csvClose').addEventListener('click', () => show(false));
    get('csvModal').addEventListener('click', (e) => { if (e.target === get('csvModal')) show(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
    editor.addEventListener('input', () => { cancelRead(); file.value = ''; });
    file.addEventListener('change', () => {
      const source = file.files && file.files[0];
      if (!source) return;
      cancelRead();
      editor.value = '';
      submit.disabled = true;
      const reader = new FileReader();
      pending = reader;
      reader.onload = () => {
        if (pending !== reader) return;
        pending = null;
        submit.disabled = false;
        editor.value = String(reader.result || '');
        toast('已读取文件 ' + source.name);
      };
      reader.onerror = reader.onabort = () => {
        if (pending !== reader) return;
        pending = null;
        file.value = '';
        submit.disabled = false;
        toast('读取失败，请重新选择文件或粘贴 CSV', 'bad');
      };
      try { reader.readAsText(source, 'utf-8'); }
      catch { reader.onerror(); }
    });
    submit.addEventListener('click', () => {
      if (pending) return;
      if (!editor.value.trim()) return toast('先粘贴 CSV 内容或选择文件', 'bad');
      let rows;
      try { rows = parseCSV(editor.value); }
      catch (err) { toast('CSV 解析失败，' + err.message, 'bad'); return; }
      apply(rows);
      show(false);
    });
  }

  if (typeof module === 'object' && module.exports) module.exports = { parseCSV };
  else window.WarroomCSV = { bindDialog, parseCSV };
})();
