(() => {
  'use strict';
  const loaded = new Map();
  function loadAsset(url) {
    if (loaded.has(url)) return loaded.get(url);
    const promise = new Promise((resolve,reject)=>{
      const css=url.endsWith('.css');
      const node=document.createElement(css?'link':'script');
      if(css){node.rel='stylesheet';node.href=url;}else node.src=url;
      node.onload=resolve;
      node.onerror=()=>{loaded.delete(url);node.remove();reject(new Error(url));};
      document.head.append(node);
    });
    loaded.set(url,promise);
    return promise;
  }
  // Match similar lines in order so an insertion doesn't shift every later edit.
  function alignLines(left, right, deadline) {
    if(left.length===1 && right.length===1)return [[0,0]];
    // Adjacent characters distinguish similar code, singles also cover edits like x1 → x2.
    function tokens(line) {
      const chars=Array.from(line.trim() || line);
      const keys=new Set(chars);
      for(let i=1;i<chars.length;i++)keys.add(chars[i-1]+chars[i]);
      return keys;
    }
    const a=left.map(tokens), b=right.map(tokens);
    const scores=Array.from({length:a.length+1},()=>new Float64Array(b.length+1));
    for(let i=1;i<=a.length;i++){
      if(Date.now()>deadline)return;
      for(let j=1;j<=b.length;j++){
        const x=a[i-1], y=b[j-1];
        let common=0;
        for(const token of x)if(y.has(token))common++;
        const similarity=common ? 2*common/(x.size+y.size) : 0;
        scores[i][j]=Math.max(scores[i-1][j],scores[i][j-1],scores[i-1][j-1]+similarity);
      }
    }
    const matches=[];
    let i=a.length, j=b.length;
    while(i && j){
      if(scores[i][j]===scores[i-1][j])i--;
      else if(scores[i][j]===scores[i][j-1])j--;
      else{
        i--; j--;
        matches.push([i,j]);
      }
    }
    return matches.reverse();
  }

  function inlineChanges(left, right, deadline) {
    // Keep inserted words intact, then refine replacements such as text1 → textA.
    const words=window.Diff.diffWordsWithSpace(left,right,{timeout:deadline-Date.now()});
    if(!words)return;
    const changes=[];
    for(let i=0;i<words.length;i++){
      if(words[i].removed && words[i+1]?.added){
        const chars=window.Diff.diffChars(words[i].value,words[i+1].value,{timeout:deadline-Date.now()});
        if(!chars)return;
        for(const part of chars)changes.push(part);
        i++;
      }else changes.push(words[i]);
    }
    return changes;
  }

  function initExtras(root, restoreComparison) {
    const libraries = JSON.parse(root.dataset.libraries);
    const panes = [...root.querySelectorAll('[data-extra]')];
    const pane = key => root.querySelector('[data-extra="'+key+'"]');
    const report = (panel, message) => { panel.querySelector('[role=status]').textContent = message; };
    const preview = panel => panel.querySelector('[data-preview]');
    const image = pane('image'), diff = pane('diff'), text = pane('text');
    const md = pane('markdown'), math = pane('latex');
    const dependencies = {markdown:['marked','dompurify'], latex:['temml','mathStyle'], diff:['diff']};

    function show(key) {
      for(const panel of panes) panel.hidden = panel.dataset.extra !== key;
      if(dependencies[key]){
        const panel = pane(key);
        if (!panel.dataset.ready) {
          report(panel,'正在加载工具…');
          Promise.all(dependencies[key].map(id => loadAsset(libraries[id]))).then(() => {
            panel.dataset.ready='true';
            report(panel,'');
            if(panel!==diff) render(panel);
            else if(restoreComparison)panel.querySelector('[data-compare]').click();
          }).catch(() => report(panel,'工具未能加载，请重新选择此工具重试。'));
        }
      }
    }
    function render(panel) {
      if(!panel.dataset.ready)return;
      const output=preview(panel), raw=panel.querySelector('textarea').value;
      output.replaceChildren();
      report(panel,'');
      if(!raw.trim())return;
      try {
        if(panel===math){
          const source=raw.trim().replace(/^\$\$([\s\S]*)\$\$$|^\$([^$]*)\$$|^\\\[([\s\S]*)\\\]$|^\\\(([\s\S]*)\\\)$/, '$1$2$3$4');
          window.temml.render(source,output,{displayMode:true,trust:false,throwOnError:true,maxExpand:1000});
        } else {
          // Preview only formatting. Pasted HTML and remote resources stay inert.
          const renderer=new window.marked.Renderer();
          renderer.html=()=> '';
          renderer.image=({text})=>'［图片 '+String(text||'').replaceAll('<','&lt;')+'］';
          const html=window.marked.parse(raw,{renderer,gfm:true});
          const fragment=window.DOMPurify.sanitize(html,{
            ALLOWED_TAGS:['h1','h2','h3','h4','h5','h6','p','ul','ol','li','hr','br','pre','code','strong','em','del','a','table','thead','tbody','tr','th','td','blockquote'],
            ALLOWED_ATTR:['start','align'],ALLOW_DATA_ATTR:false,RETURN_DOM_FRAGMENT:true
          });
          output.append(fragment);
        }
      }catch(error){output.replaceChildren();report(panel,(panel===math?'公式格式有误，':'无法预览，')+error.message.slice(0,150));}
    }
    for(const panel of [md,math]){
      let timer;
      panel.querySelector('textarea').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>render(panel),140);};
    }
    md.querySelector('[data-export-md]').onclick=()=>{
      const value=md.querySelector('textarea').value;
      if(!value.trim()){report(md,'请先输入 Markdown。');return;}
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([value],{type:'text/markdown;charset=utf-8'}));
      link.download='文章.md';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
    for(const button of root.querySelectorAll('[data-copy-field]')){
      const panel=button.closest('[data-extra]');
      button.onclick=async()=>{
        const field=panel.querySelector('textarea[readonly]')||panel.querySelector('textarea');
        if(!field.value){report(panel,'还没有可复制的内容。');return;}
        try{await navigator.clipboard.writeText(field.value);report(panel,'已复制。');}
        catch{field.focus();field.select();report(panel,'请手动复制选中的内容。');}
      };
    }

    const [before,after]=diff.querySelectorAll('textarea'), result=diff.querySelector('pre');
    function resetDiff(){restoreComparison=false;result.replaceChildren();result.hidden=true;report(diff,'');}
    diff.oninput=resetDiff;
    diff.querySelector('[data-swap]').onclick=()=>{[before.value,after.value]=[after.value,before.value];resetDiff();};
    diff.querySelector('[data-compare]').onclick=()=>{
      resetDiff();
      if(!diff.dataset.ready){show('diff');return;}
      if(before.value===after.value){report(diff,before.value?'两段文本相同。':'请先输入要比较的内容。');return;}
      const differentEnd=before.value.endsWith('\n')!==after.value.endsWith('\n');
      const timeout=800, deadline=Date.now()+timeout;
      // Appending a line to "a" should not report "a" itself as a replacement.
      const parts=window.Diff.diffLines(before.value,after.value,{
        timeout,maxEditLength:3000,ignoreNewlineAtEof:!differentEnd
      });
      const tooLarge=()=>report(diff,'差异过多，请分段对比。');
      if(!parts)return tooLarge();
      const output=document.createDocumentFragment();
      let added=0,removed=0;
      const lines=part=>part.value.replace(/\n$/,'').split('\n');
      function appendLine(part,values,index,changes){
        const row=document.createElement('span');
        const kind=part.added?'inserted':'removed';
        row.append(part.added?'+ ':'− ');
        if(changes){
          for(const change of changes){
            if(part.added?change.removed:change.added)continue;
            if(!change.added && !change.removed)row.append(change.value);
            else{
              const mark=document.createElement('span');
              mark.className=kind;
              mark.textContent=change.value;
              row.append(mark);
            }
          }
        }else{
          row.className=kind;
          row.append(values[index]);
        }
        if(differentEnd && index===values.length-1 && !part.value.endsWith('\n'))row.append(' 〔末尾无换行〕');
        output.append(row);
      }
      for(let p=0;p<parts.length;p++){
        const part=parts[p];
        if(!part.added && !part.removed){
          const block=document.createElement('span');
          block.textContent=lines(part).map(line=>'  '+line).join('\n');
          output.append(block);
          continue;
        }
        const oldPart=part.removed?part:null;
        let newPart=part.added?part:null;
        if(oldPart && parts[p+1]?.added)newPart=parts[++p];
        const left=oldPart?lines(oldPart):[], right=newPart?lines(newPart):[];
        removed+=left.length;
        added+=right.length;
        const matches=oldPart && newPart?alignLines(left,right,deadline):[];
        if(!matches)return tooLarge();
        let i=0, j=0;
        for(const [x,y] of matches){
          while(i<x)appendLine(oldPart,left,i++);
          while(j<y)appendLine(newPart,right,j++);
          const changes=inlineChanges(left[i],right[j],deadline);
          if(!changes)return tooLarge();
          const inline=changes.some(c=>!c.removed && !c.added)?changes:null;
          appendLine(oldPart,left,i++,inline);
          appendLine(newPart,right,j++,inline);
        }
        while(i<left.length)appendLine(oldPart,left,i++);
        while(j<right.length)appendLine(newPart,right,j++);
      }
      result.append(output);
      result.hidden=false;report(diff,'新增 '+added+' 行，删除 '+removed+' 行。');
    };
    const [original,processed]=text.querySelectorAll('textarea');
    function processText(){
      const value=original.value;
      let lines=value?value.split('\n'):[];
      text.querySelector('[data-stats]').textContent=lines.length+' 行 · '+Array.from(value.replace(/\s/g,'')).length+' 字符（不含空白）';
      if(text.querySelector('[name=trim]').checked)lines=lines.map(line=>line.trim());
      if(text.querySelector('[name=empty]').checked)lines=lines.filter(line=>line.trim());
      if(text.querySelector('[name=dedup]').checked)lines=[...new Set(lines)];
      const sort=text.querySelector('select').value;
      if(sort)lines.sort(new Intl.Collator('zh-CN',{numeric:true}).compare);
      if(sort==='desc')lines.reverse();
      processed.value=lines.join('\n');report(text,'');
    }
    text.oninput=processText;processText();

    let imageVersion=0;
    const format=image.querySelector('select'),width=image.querySelector('[type=number]'),quality=image.querySelector('[type=range]');
    const download=image.querySelector('[data-download]'),photo=image.querySelector('img');
    function resetImage(){
      imageVersion++;
      if(download.hasAttribute('href'))URL.revokeObjectURL(download.href);
      download.removeAttribute('href');photo.removeAttribute('src');photo.hidden=download.hidden=true;
      quality.closest('label').hidden=format.value==='png';
      image.querySelector('output').value=quality.value+'%';
      report(image,format.value==='jpeg'?'透明区域将填充为白色。':'');
    }
    image.oninput=resetImage;
    resetImage();
    image.querySelector('[data-convert]').onclick=async()=>{
      resetImage();
      const file=image.querySelector('[type=file]').files[0],version=imageVersion;
      if(!file){report(image,'请先选择图片。');return;}
      if(!width.reportValidity())return;
      const type='image/'+format.value;
      let bitmap;
      try{
        bitmap=await createImageBitmap(file);
        if(version!==imageVersion)return;
        const canvas=document.createElement('canvas');
        canvas.width=Math.min(bitmap.width,width.valueAsNumber||bitmap.width);
        canvas.height=Math.max(1,Math.round(bitmap.height*canvas.width/bitmap.width));
        const ctx=canvas.getContext('2d');
        if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);}
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,quality.valueAsNumber/100));
        if(version!==imageVersion)return;
        if(!blob||blob.type!==type){report(image,'浏览器不支持该输出格式，请尝试其他格式。');return;}
        photo.src=download.href=URL.createObjectURL(blob);
        download.download=file.name.replace(/\.[^.]+$/,'')+'-转换.'+format.value;
        photo.hidden=download.hidden=false;
        const size=n=>n<1024?n+' B':(n/1024).toFixed(1)+' KB';
        report(image,canvas.width+' × '+canvas.height+' 像素 · 原图 '+size(file.size)+' · 输出 '+size(blob.size)+(blob.size>file.size?'，文件变大了，可降低质量或宽度。':''));
      }catch{if(version===imageVersion)report(image,'无法转换图片，请检查格式或尝试更小的图片。');}
      finally{bitmap?.close();}
    };
    document.addEventListener('flyfish:before-page',resetImage,{once:true});
    function clear(key){
      const panel=pane(key);
      for(const field of panel.querySelectorAll('textarea,input,select')){
        if(field.type==='checkbox')field.checked=false;
        else if(field.tagName==='SELECT')field.selectedIndex=0;
        else field.value=field.type==='range'?field.defaultValue:'';
      }
      report(panel,'');
      if(key==='image')resetImage();
      if(key==='diff')resetDiff();
      if(key==='text')processText();
      preview(panel)?.replaceChildren();
      panel.querySelector('textarea:not([readonly]),input')?.focus();
    }
    return {show,clear,hasComparison:()=>restoreComparison||!result.hidden};
  }
  // Keep working copies in this tab. Only plain form values survive a reload.
  const draftKey='flyfish-toolbox-tab-v1';
  let tabDraft,selectedFiles;
  function takeDraft(){
    const memory=tabDraft;
    tabDraft=null;
    try{
      const raw=sessionStorage.getItem(draftKey);
      if(raw)sessionStorage.removeItem(draftKey);
      return memory||(raw&&JSON.parse(raw));
    }catch{
      console.warn('工具箱无法读取标签页草稿，仍可在站内切换工具。');
      return memory;
    }
  }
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
  const saved=takeDraft();
  const drafts=new Map(Object.entries(saved?.drafts||{}));
  const fields=[...root.querySelectorAll('[data-extra] textarea:not([readonly]),[data-extra] input:not([type=file]),[data-extra] select,[data-tool-date] :is(input,select,output)')];
  if(saved?.fields?.length===fields.length)fields.forEach((field,i)=>{
    if(field.type==='checkbox')field.checked=saved.fields[i]===true;
    else if(typeof saved.fields[i]==='string')field.value=saved.fields[i];
  });
  const file=root.querySelector('[data-extra=image] input[type=file]');
  if(selectedFiles?.length)file.files=selectedFiles;
  selectedFiles=null;
  const extras = initExtras(root,saved?.compared);
  let active, dateInitialized = !!saved?.dateInitialized;
  function saveActiveTool(){
    if(configs[active])drafts.set(active,{input:input.value,output:output.value});
  }
  function persist(){
    if(!active&&!saved)return;
    saveActiveTool();
    selectedFiles=file.files;
    tabDraft={
      active:workspace.hidden?null:active,drafts:Object.fromEntries(drafts),dateInitialized,
      fields:fields.map(field=>field.type==='checkbox'?field.checked:field.value),
      compared:extras.hasComparison()
    };
    try{sessionStorage.setItem(draftKey,JSON.stringify(tabDraft));}
    catch{console.warn('浏览器无法暂存工具箱草稿，刷新后无法恢复。');}
  }
  window.addEventListener('pagehide',persist);
  document.addEventListener('flyfish:before-page',()=>{
    persist();
    window.removeEventListener('pagehide',persist);
  },{once:true});
  function selectTool(button,restoring=false) {
    const key = button.dataset.tool;
    saveActiveTool();
    active = key;
    workspace.hidden = false;
    toolButtons.forEach(item => item.setAttribute('aria-expanded', String(item === button)));
    title.textContent = button.querySelector('strong').textContent;
    extras.show(key);
    textTool.hidden = !configs[key]; dateTool.hidden = key !== 'date';
    if (key === 'date') {
      if (!dateInitialized) { resetDateTool(); dateInitialized = true; }
    } else if(configs[key]) {
      const draft = drafts.get(key);
      [primary.textContent, secondary.textContent] = configs[key];
      now.hidden = key !== 'time';
      label.textContent = key === 'time' ? '时间戳或日期' : '输入内容';
      input.placeholder = key === 'time' ? '1700000000 或 2026-11-12 10:00:00+08:00' : '';
      input.value = draft?.input ?? ''; output.value = draft?.output ?? ''; status.textContent = '';
    }
    if(!restoring){title.focus({preventScroll:true});workspace.scrollIntoView({behavior:'auto',block:'nearest'});}
  }
  toolButtons.forEach(button => button.addEventListener('click', () => selectTool(button)));
  root.querySelector('[data-tool-close]').addEventListener('click', () => { workspace.hidden = true; toolButtons.forEach(button => button.setAttribute('aria-expanded', 'false')); toolButtons.find(button => button.dataset.tool === active)?.focus(); });
  const difference = dateTool.querySelector('[data-date-difference]'), offset = dateTool.querySelector('[data-date-offset]');
  const amounts = offset.querySelectorAll('.toolbox-date-amounts input');
  const dateHint = offset.querySelector('[data-date-hint]');
  function updateOffsetHint() {
    const { time, hours } = offset.elements;
    const error = '数量只能填写非负整数，请使用数字 0–9。';
    for (const field of amounts) {
      field.setCustomValidity(field.validity.badInput || /\D/.test(field.value) ? error : '');
    }
    const useMidnight = hours.valueAsNumber > 0 && !time.value && !time.validity.badInput;
    dateHint.textContent = offset.querySelector('.toolbox-date-amounts input:invalid')
      ? error : useMidnight ? '未填写时间，按 00:00 计算。' : '';
  }
  offset.addEventListener('input', updateOffsetHint);
  const dayMs = 86400000;
  function resetDateTool() {
    const local = new Date();
    const today = [local.getFullYear(), local.getMonth() + 1, local.getDate()].map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
    for (const form of [difference, offset]) {
      form.reset();
      form.querySelector('output').value = '';
      form.querySelector('[data-date-today]').value = today;
    }
    updateOffsetHint();
  }
  function shiftMonths(date, months) {
    const result = new Date(date);
    result.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    result.setUTCDate(Math.min(date.getUTCDate(), result.getUTCDate()));
    return result;
  }
  // Treat the entered date and clock time as wall time, independent of DST.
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
    const months = Number(fields.months.value), weeks = Number(fields.weeks.value);
    const days = Number(fields.days.value), hours = Number(fields.hours.value);
    if (!months && !weeks && !days && !hours) return '请至少填写一项大于 0 的数量。';
    const sign = Number(fields.direction.value);
    const date = new Date(fields.base.valueAsNumber + (fields.time.value ? fields.time.valueAsNumber : 0));
    const afterMonths = shiftMonths(date, sign * months);
    const result = new Date(+afterMonths + sign * ((weeks * 7 + days) * dayMs + hours * 3600000));
    if (!(result.getUTCFullYear() >= 1 && result.getUTCFullYear() <= 9999)) return '结果超出可计算范围（0001–9999 年）。';
    const weekday = result.toLocaleDateString('zh-CN', {weekday:'long', timeZone:'UTC'});
    const iso = result.toISOString();
    const time = fields.time.value || hours ? ' ' + iso.slice(11, 16) : '';
    const formatted = `${iso.slice(0, 10)}${time} · ${weekday}`;
    if (afterMonths.getUTCDate() === date.getUTCDate()) return formatted;
    const note = weeks || days || hours
      ? `按月推算时已取月末 ${afterMonths.toISOString().slice(0, 10)}。`
      : '目标月份没有对应日期，已取月末。';
    return `${formatted}\n${note}`;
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
    if (active === 'date') { resetDateTool(); return; }
    if(!configs[active]) { extras.clear(active); return; }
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
  if(dateInitialized)updateOffsetHint();
  const restored=toolButtons.find(button=>button.dataset.tool===saved?.active);
  if(restored)selectTool(restored,true);
  }
  init();
  document.addEventListener('flyfish:page', init);
})();
