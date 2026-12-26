'use strict';
const fs=require('fs'),assert=require('assert/strict'),{JSDOM}=require('jsdom'),{TextEncoder,TextDecoder}=require('util');
const html=fs.readFileSync('public/toolbox/index.html','utf8'),source=fs.readFileSync('themes/flyfish/source/js/toolbox.js','utf8');
function setup(markup=html){const dom=new JSDOM(markup,{url:'https://example.com/toolbox/',runScripts:'outside-only'}),w=dom.window;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.HTMLElement.prototype.scrollIntoView=function(){};w.eval(source);return {w,doc:w.document,dom};}
const state=setup(),{w,doc}=state,root=doc.querySelector('[data-toolbox]'),workspace=doc.querySelector('[data-tool-workspace]'),input=doc.querySelector('[data-tool-input]'),output=doc.querySelector('[data-tool-output]');
const click=s=>doc.querySelector(s).click();const links=[...doc.querySelectorAll('.toolbox-site')];assert.ok(links.length>=12);assert.ok(links.some(a=>a.href==='https://chat.deepseek.com/'));assert.ok(links.some(a=>a.href==='https://www.bilibili.com/'));assert.ok(links.every(a=>a.target==='_blank' && a.rel.includes('noopener') && a.href.startsWith('https://')));
assert.equal(workspace.hidden,true);click('[data-tool="json"]');assert.equal(workspace.hidden,false);assert.equal(doc.querySelector('[data-tool="json"]').getAttribute('aria-expanded'),'true');input.value='{"hello":"世界"}';click('[data-tool-action="primary"]');assert.deepEqual(JSON.parse(output.value),{hello:'世界'});assert.match(output.value,/\n/);
const formatted=output.value;click('[data-tool="base64"]');assert.equal(input.value,'');assert.equal(output.value,'');click('[data-tool="json"]');assert.equal(input.value,'{"hello":"世界"}');assert.equal(output.value,formatted);
input.value='{bad';click('[data-tool-action="primary"]');assert.match(doc.querySelector('[data-tool-status]').textContent,/转换失败/);assert.equal(output.value,'');
click('[data-tool="base64"]');input.value='小鱼';click('[data-tool-action="primary"]');const encoded=output.value;input.value=encoded;click('[data-tool-action="secondary"]');assert.equal(output.value,'小鱼');
click('[data-tool="url"]');input.value='鱼 & 海';click('[data-tool-action="primary"]');input.value=output.value;click('[data-tool-action="secondary"]');assert.equal(output.value,'鱼 & 海');
click('[data-tool="time"]');input.value='1700000000';click('[data-tool-action="primary"]');assert.match(output.value,/2023-11-14T22:13:20\.000Z/);click('[data-tool-close]');assert.equal(workspace.hidden,true);assert.equal(doc.activeElement.dataset.tool,'time');
click('[data-tool="time"]');assert.equal(input.value,'1700000000');assert.match(output.value,/2023-11-14T22:13:20\.000Z/);
for(const value of ['2026-02-30 10:00:00','2025-02-29T10:00:00Z','2026-11-12 24:01','2026-11-12 09:00+08:60']){
  input.value=value;click('[data-tool-action="secondary"]');assert.equal(output.value,'');assert.match(doc.querySelector('[data-tool-status]').textContent,/转换失败/);
}
input.value='2024-02-29 10:00:00+08:00';click('[data-tool-action="secondary"]');assert.match(output.value,new RegExp(String(Date.UTC(2024,1,29,2))));
click('[data-tool-clear]');click('[data-tool="url"]');click('[data-tool="time"]');assert.equal(input.value,'');assert.equal(output.value,'');
click('[data-tool="date"]');
const difference=doc.querySelector('[data-date-difference]'),offset=doc.querySelector('[data-date-offset]');
const submit=form=>form.dispatchEvent(new w.Event('submit',{cancelable:true}));
assert.equal(difference.elements.start.value,offset.elements.base.value);
assert.match(difference.elements.start.value,/^\d{4}-\d{2}-\d{2}$/);
difference.elements.start.value='2024-01-31';difference.elements.end.value='2024-02-29';submit(difference);
assert.equal(difference.querySelector('output').value,'相差 29 天\n4 周 1 天 · 1 个月 0 天');
difference.elements.start.value='2024-03-11';difference.elements.end.value='2024-03-09';submit(difference);
assert.match(difference.querySelector('output').value,/相差 -2 天.*结束日期在前/s);
const shift=({base,time='',direction='1',months='',weeks='',days='',hours=''})=>{
  for(const [name,value] of Object.entries({base,time,direction,months,weeks,days,hours})) offset.elements[name].value=value;
  offset.elements.hours.dispatchEvent(new w.Event('input',{bubbles:true}));
  submit(offset);
  return offset.querySelector('output').value;
};
assert.equal(shift({base:'2026-12-14',days:4}),'2026-12-18 · 星期五');
assert.equal(shift({base:'2024-01-31',months:1}),'2024-02-29 · 星期四\n目标月份没有对应日期，已取月末。');
assert.equal(shift({base:'2024-01-31',direction:'-1',weeks:1}),'2024-01-24 · 星期三');
assert.equal(shift({base:'2026-12-31',time:'23:00',hours:2}),'2027-01-01 01:00 · 星期五');
assert.equal(shift({base:'2026-12-14',time:'10:30',hours:1}),'2026-12-14 11:30 · 星期一');
assert.equal(shift({base:'2026-01-31',time:'23:30',months:1,weeks:2,days:3,hours:2}),
  '2026-03-18 01:30 · 星期三\n按月推算时已取月末 2026-02-28。');
assert.equal(shift({base:'2026-03-31',direction:'-1',months:1,weeks:1,days:2,hours:1}),
  '2026-02-18 23:00 · 星期三\n按月推算时已取月末 2026-02-28。');
const dateHint=offset.querySelector('[data-date-hint]');
assert.match(dateHint.textContent,/00:00/);
assert.equal(shift({base:'2026-12-14',time:'10:30',direction:'-1',hours:1}),'2026-12-14 09:30 · 星期一');
assert.equal(dateHint.textContent,'');
const clearDate=doc.querySelector('[data-tool-clear]');
clearDate.focus();clearDate.click();
assert.equal(doc.activeElement,clearDate);
assert.deepEqual([...new w.FormData(offset).values()],[difference.elements.start.value,'','1','','','','']);
assert.equal(difference.elements.end.value,'');
assert.equal(offset.querySelector('output').value,'');
assert.equal(difference.querySelector('output').value,'');
for(const months of ['1e2','-7','1.5']){
  assert.equal(shift({base:'2026-12-14',months,days:1}),'');
  assert.equal(offset.elements.months.validity.valid,false);
}
clearDate.click();
assert.equal(dateHint.textContent,'');
assert.equal(offset.checkValidity(),true);
assert.match(shift({base:'2026-12-14'}),/大于 0/);
assert.match(shift({base:'2026-12-14',days:0}),/大于 0/);
assert.match(shift({base:'0001-01-01',direction:'-1',hours:1}),/超出可计算范围/);
click('[data-tool="json"]');click('[data-tool="date"]');assert.equal(offset.elements.base.value,'0001-01-01');
clearDate.click();assert.equal(offset.querySelector('output').value,'');
// New panels keep their own inputs and clear independently.
const diffPanel=doc.querySelector('[data-extra=diff]'),result=diffPanel.querySelector('pre');
const [before,after]=diffPanel.querySelectorAll('textarea');
const diffStatus=diffPanel.querySelector('[role=status]');
w.eval(fs.readFileSync('public'+JSON.parse(root.dataset.libraries).diff,'utf8'));
diffPanel.dataset.ready='true';
click('[data-tool=diff]');
function compare(left,right){
  before.value=left;after.value=right;
  click('[data-compare]');
}
const highlights=selector=>Array.from(result.querySelectorAll(selector),node=>node.textContent);
compare('高级版套餐\ntext1 === text2\nfound.','专业版套餐\ntextA === textB\nfound!');
assert.deepEqual(highlights('.removed'),['高级','1','2','.']);
assert.deepEqual(highlights('.inserted'),['专业','A','B','!']);
assert.equal(result.children.length,6);
assert.equal(result.firstElementChild.textContent,'− 高级版套餐');
assert.equal(result.firstElementChild.className,'');
assert.equal(diffStatus.textContent,'新增 3 行，删除 3 行。');
const original='start\n  // Please review\n  return "found!";\nend';
const edited='start\n  // Please carefully review\n  console.log("start");\n  return "found!!";\nend';
compare(original,edited);
assert.deepEqual(highlights('pre > .inserted'),['+   console.log("start");']);
assert.deepEqual(highlights('span .inserted'),['carefully ','!']);
assert.deepEqual(highlights('.removed'),[]);
click('[data-swap]');assert.equal(result.hidden,true);
click('[data-compare]');
assert.deepEqual(highlights('pre > .removed'),['−   console.log("start");']);
assert.deepEqual(highlights('span .removed'),['carefully ','!']);
compare('x1\ny1','x2\ny2');
assert.deepEqual(highlights('.removed'),['1','1']);
assert.deepEqual(highlights('.inserted'),['2','2']);
compare('<b>😀</b>','<b>😃</b>');
assert.equal(result.querySelector('b'),null);
assert.deepEqual(highlights('.removed'),['😀']);
assert.deepEqual(highlights('.inserted'),['😃']);
compare('a b','a  b');
assert.deepEqual(highlights('.inserted'),[' ']);
compare('end','end\n');
assert.equal(result.firstElementChild.textContent,'− end 〔末尾无换行〕');
assert.deepEqual(highlights('.inserted,.removed'),[]);
compare('first','first\nlast');
assert.deepEqual(highlights('pre > span'),['  first','+ last']);
assert.equal(diffStatus.textContent,'新增 1 行，删除 0 行。');
compare('','one\n\ntwo');
assert.deepEqual(highlights('pre > .inserted'),['+ one','+ ','+ two']);
before.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(result.hidden,true);
compare('same','same');assert.equal(diffStatus.textContent,'两段文本相同。');
click('[data-tool-clear]');click('[data-compare]');assert.equal(diffStatus.textContent,'请先输入要比较的内容。');
click('[data-tool=text]');
const processPanel=doc.querySelector('[data-extra=text]');
const [raw,processed]=processPanel.querySelectorAll('textarea');
raw.value='b\n  a\n\nb\na';
for(const name of ['trim','empty','dedup'])click('[data-extra=text] [name='+name+']');
const sort=processPanel.querySelector('select');sort.value='asc';sort.dispatchEvent(new w.Event('input',{bubbles:true}));
assert.equal(processed.value,'a\nb');
assert.equal(doc.querySelectorAll('[data-tool]').length,10);assert.equal(doc.querySelector('[data-tool=hash],[data-extra=hash]'),null);
click('[data-tool=image]');assert.equal(doc.querySelector('[data-extra=image] select').value,'webp');
click('[data-tool=text]');assert.equal(processed.value,'a\nb');click('[data-tool-clear]');assert.equal(processed.value,'');
click('[data-tool=json]');assert.equal(input.value,'{bad');assert.equal(output.value,'');
for(const route of Object.values(JSON.parse(root.dataset.libraries)))assert.ok(fs.existsSync('public'+route),route);
// Inject pristine markup, as a real in-site navigation does, rather than cloning live form controls.
function revisit(){
  doc.dispatchEvent(new w.CustomEvent('flyfish:before-page'));
  const next=new w.DOMParser().parseFromString(html,'text/html').querySelector('[data-toolbox]');
  doc.querySelector('[data-toolbox]').replaceWith(doc.importNode(next,true));
  doc.dispatchEvent(new w.CustomEvent('flyfish:page'));
}
input.value='{"draft":"只在此标签页"}';click('[data-tool-action=primary]');
const expected=output.value;
revisit();
assert.equal(doc.querySelector('[data-tool="json"]').getAttribute('aria-expanded'),'true');
assert.equal(doc.querySelector('[data-tool-input]').value,input.value);
assert.equal(doc.querySelector('[data-tool-output]').value,expected);
assert.equal(w.localStorage.length,0);
click('[data-tool-clear]');click('[data-tool-close]');revisit();
assert.equal(doc.querySelector('[data-tool-workspace]').hidden,true);
click('[data-tool=json]');assert.equal(doc.querySelector('[data-tool-input]').value,'');
click('[data-tool=base64]');assert.equal(doc.querySelector('[data-tool-input]').value,encoded);
state.dom.window.close();
console.log('PASS: directory links, local tool open/close and focus, JSON, UTF-8 Base64, URL, timestamps, leap years, date offsets, inline text diff and navigation reinitialization.');
