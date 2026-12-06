(() => {
  'use strict';
  function init() {
  const root = document.querySelector('[data-toolbox]');
  if (!root || root.dataset.toolboxReady) return;
  root.dataset.toolboxReady = 'true';
  const input = root.querySelector('[data-tool-input]'), output = root.querySelector('[data-tool-output]'), status = root.querySelector('[data-tool-status]');
  const title = root.querySelector('[data-tool-title]'), label = root.querySelector('[data-tool-input-label]');
  const primary = root.querySelector('[data-tool-action="primary"]'), secondary = root.querySelector('[data-tool-action="secondary"]'), now = root.querySelector('[data-tool-now]');
  const textTool = root.querySelector('[data-tool-text]'), dateTool = root.querySelector('[data-tool-date]');
  const configs = {
    json: ['格式化', '压缩'],
    url: ['编码', '解码'],
    base64: ['编码', '解码'],
    time: ['时间戳 → 日期', '日期 → 时间戳']
  };
  const workspace = root.querySelector('[data-tool-workspace]');
  const toolButtons = [...root.querySelectorAll('[data-tool]')];
  const drafts = new Map();
  let active, dateInitialized = false;
  function selectTool(button) {
    const key = button.dataset.tool;
    if (active && active !== 'date') drafts.set(active, {input: input.value, output: output.value});
    active = key;
    workspace.hidden = false;
    toolButtons.forEach(item => item.setAttribute('aria-expanded', String(item === button)));
    title.textContent = button.querySelector('strong').textContent;
    textTool.hidden = key === 'date'; dateTool.hidden = key !== 'date';
    if (key === 'date') {
      if (!dateInitialized) { resetDateTool(); dateInitialized = true; }
    } else {
      const draft = drafts.get(key);
      [primary.textContent, secondary.textContent] = configs[key];
      now.hidden = key !== 'time';
      label.textContent = key === 'time' ? '时间戳或日期' : '输入内容';
      input.placeholder = key === 'time' ? '1700000000 或 2026-11-12 10:00:00+08:00' : '';
      input.value = draft?.input ?? ''; output.value = draft?.output ?? ''; status.textContent = '';
    }
    title.focus({preventScroll:true}); workspace.scrollIntoView({behavior:'auto',block:'nearest'});
  }
  toolButtons.forEach(button => button.addEventListener('click', () => selectTool(button)));
  root.querySelector('[data-tool-close]').addEventListener('click', () => { workspace.hidden = true; toolButtons.forEach(button => button.setAttribute('aria-expanded', 'false')); toolButtons.find(button => button.dataset.tool === active)?.focus(); });
  const difference = dateTool.querySelector('[data-date-difference]'), offset = dateTool.querySelector('[data-date-offset]');
  const dayMs = 86400000;
  function resetDateTool() {
    const local = new Date();
    const today = [local.getFullYear(), local.getMonth() + 1, local.getDate()].map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
    for (const form of [difference, offset]) {
      form.reset();
      form.querySelector('output').value = '';
      form.querySelector('[data-date-today]').value = today;
    }
  }
  function shiftMonths(date, months) {
    const result = new Date(date);
    result.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    result.setUTCDate(Math.min(date.getUTCDate(), result.getUTCDate()));
    return result;
  }
  // The inputs are calendar dates. UTC arithmetic keeps every day the same length.
  function bindDateForm(form, calculate) {
    const result = form.querySelector('output');
    form.addEventListener('input', () => { result.value = ''; });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (form.checkValidity()) result.value = calculate(form.elements);
    });
  }
  bindDateForm(difference, fields => {
    const start = new Date(fields.start.valueAsNumber), end = new Date(fields.end.valueAsNumber);
    const days = (end - start) / dayMs, absolute = Math.abs(days);
    const [earlier, later] = days < 0 ? [end, start] : [start, end];
    let months = (later.getUTCFullYear() - earlier.getUTCFullYear()) * 12 + later.getUTCMonth() - earlier.getUTCMonth();
    if (shiftMonths(earlier, months) > later) months--;
    const remainingDays = (later - shiftMonths(earlier, months)) / dayMs;
    return `相差 ${days} 天\n${Math.floor(absolute / 7)} 周 ${absolute % 7} 天 · ${months} 个月 ${remainingDays} 天${days < 0 ? '（结束日期在前）' : ''}`;
  });
  bindDateForm(offset, fields => {
    const date = new Date(fields.base.valueAsNumber);
    const amount = fields.amount.valueAsNumber * Number(fields.direction.value);
    const unit = fields.unit.value;
    const result = unit === 'month' ? shiftMonths(date, amount) : new Date(+date + amount * (unit === 'week' ? 7 : 1) * dayMs);
    if (!(result.getUTCFullYear() >= 1 && result.getUTCFullYear() <= 9999)) return '结果超出可计算范围（0001–9999 年）。';
    const weekday = result.toLocaleDateString('zh-CN', {weekday:'long', timeZone:'UTC'});
    const clamped = unit === 'month' && result.getUTCDate() !== date.getUTCDate();
    return `${result.toISOString().slice(0, 10)} · ${weekday}${clamped ? '\n目标月份没有对应日期，已取月末。' : ''}`;
  });
  function parseDate(raw) {
    const parts = /^(\d{4})([-/])(\d{2})\2(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(raw);
    if (!parts) throw new Error('请使用 YYYY-MM-DD 或 YYYY-MM-DD HH:mm[:ss] 格式');
    const [, year, , month, day, hour = '00', minute = '00', second = '00', fraction = '', zone = ''] = parts;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const monthLength = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(month) - 1];
    if (!monthLength || Number(day) < 1 || Number(day) > monthLength || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
      throw new Error('日期或时间不存在');
    }
    const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${fraction}${zone.toUpperCase()}`);
    if (Number.isNaN(date.getTime())) throw new Error('日期或时区格式不正确');
    if (!zone && (date.getDate() !== Number(day) || date.getHours() !== Number(hour) || date.getMinutes() !== Number(minute))) {
      throw new Error('此时间在本地时区不存在，请注明时区');
    }
    return date;
  }
  function convert(action) {
    const value = input.value;
    if (!value.trim()) { status.textContent = '请先输入内容。'; output.value = ''; return; }
    try {
      let result;
      if (active === 'json') result = JSON.stringify(JSON.parse(value), null, action === 'primary' ? 2 : 0);
      if (active === 'url') result = action === 'primary' ? encodeURIComponent(value) : decodeURIComponent(value);
      if (active === 'base64') {
        if (action === 'primary') { const bytes = new TextEncoder().encode(value); let binary = ''; bytes.forEach(byte => { binary += String.fromCharCode(byte); }); result = btoa(binary); }
        else { const text = value.replace(/\s/g, ''); if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text)) throw new Error('Base64 格式不正确'); const binary = atob(text); result = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(binary, char => char.charCodeAt(0))); }
      }
      if (active === 'time') {
        if (action === 'primary') { const raw = value.trim(); if (!/^-?\d+(?:\.\d+)?$/.test(raw)) throw new Error('请输入数字时间戳'); const number = Number(raw), date = new Date(Math.abs(number) < 1e11 ? number * 1000 : number); if (Number.isNaN(date.getTime())) throw new Error('时间戳超出范围'); result = `${date.toLocaleString('zh-CN', {hour12: false})}（本地时间）\n${date.toISOString()}（UTC）`; }
        else { const date = parseDate(value.trim()); result = `秒：${Math.floor(date.getTime() / 1000)}\n毫秒：${date.getTime()}`; }
      }
      output.value = result; status.textContent = '';
    } catch (error) { output.value = ''; status.textContent = `转换失败：${error.message || '请检查输入内容'}`; }
  }
  primary.addEventListener('click', () => convert('primary')); secondary.addEventListener('click', () => convert('secondary'));
  now.addEventListener('click', () => { input.value = String(Math.floor(Date.now() / 1000)); convert('primary'); });
  root.querySelector('[data-tool-clear]').addEventListener('click', () => {
    if (active === 'date') { resetDateTool(); difference.elements.start.focus(); return; }
    input.value = ''; output.value = ''; status.textContent = ''; input.focus();
  });
  root.querySelector('[data-tool-copy]').addEventListener('click', async () => {
    const value = output.value, tool = active;
    if (!value) { status.textContent = '还没有可复制的结果。'; return; }
    try {
      await navigator.clipboard.writeText(value);
      if (active === tool && output.value === value && !workspace.hidden) status.textContent = '已复制结果。';
    } catch {
      if (active !== tool || output.value !== value || workspace.hidden) return;
      output.focus(); output.select(); status.textContent = '请手动复制选中的结果。';
    }
  });
  }
  init();
  document.addEventListener('flyfish:page', init);
})();
