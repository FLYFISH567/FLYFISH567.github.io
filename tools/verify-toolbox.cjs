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
offset.elements.base.value='2024-01-31';offset.elements.amount.value='1';offset.elements.unit.value='month';submit(offset);
assert.equal(offset.querySelector('output').value,'2024-02-29 · 星期四\n目标月份没有对应日期，已取月末。');
offset.elements.direction.value='-1';offset.elements.unit.value='week';submit(offset);
assert.equal(offset.querySelector('output').value,'2024-01-24 · 星期三');
offset.elements.base.value='0001-01-01';submit(offset);
assert.match(offset.querySelector('output').value,/超出可计算范围/);
click('[data-tool="json"]');click('[data-tool="date"]');assert.equal(offset.elements.base.value,'0001-01-01');
click('[data-tool-clear]');assert.equal(offset.querySelector('output').value,'');assert.equal(doc.activeElement,difference.elements.start);
// New panels keep their own inputs and clear independently.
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
// Simulate the navigation module replacing page content, then dispatching its page lifecycle event.
const replacement=root.cloneNode(true);delete replacement.dataset.toolboxReady;root.replaceWith(replacement);w.document.dispatchEvent(new w.Event('flyfish:page'));const newTool=replacement.querySelector('[data-tool="json"]');newTool.click();assert.equal(replacement.querySelector('[data-tool-workspace]').hidden,false);state.dom.window.close();
console.log('PASS: directory links, local tool open/close and focus, JSON, UTF-8 Base64, URL, timestamps, leap years, date offsets and navigation reinitialization.');
