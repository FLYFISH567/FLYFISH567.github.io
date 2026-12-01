'use strict';
const assert=require('assert/strict'),fs=require('fs'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('themes/flyfish/source/js/seasonal-atmosphere.js','utf8');
function setup({saved,savedWeather,blocked,random}={}){
 const dom=new JSDOM('<html data-theme="dark"><body><nav><button class="theme-toggle">主题</button></nav><footer class="site-footer"></footer><dialog></dialog></body></html>',{runScripts:'outside-only',url:'https://example.test/'}),w=dom.window,doc=w.document;let now=new Date(2026,2,1,9,59).getTime(),hidden=false,id=0;const timers=new Map(),media=new w.EventTarget();media.matches=false;w.matchMedia=()=>media;
 const NativeDate=w.Date;w.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
 let animationTime=0;Object.defineProperty(w.performance,'now',{value:()=>animationTime});const frames=new Map();
 Object.defineProperty(doc,'hidden',{get:()=>hidden});w.setTimeout=(fn,delay)=>{const n=++id;if(delay===250)frames.set(n,fn);else timers.set(n,{fn,at:now+delay});return n;};w.clearTimeout=n=>{timers.delete(n);frames.delete(n);};
 if(random!==undefined)w.Math.random=()=>random;if(saved)w.localStorage.setItem('flyfish-seasonal-atmosphere',saved);if(savedWeather)w.localStorage.setItem('flyfish-atmosphere-weather',savedWeather);if(blocked)Object.defineProperty(w,'localStorage',{get(){throw Error('unavailable');}});w.eval(source);
 return {w,doc,timers,frames,media,choose:mode=>doc.querySelector(`[data-seasonal-mode="${mode}"]`).click(),chooseWeather:mode=>doc.querySelector(`[data-weather-mode="${mode}"]`).click(),setTime(date){now=date.getTime();},visibility(value){hidden=value;doc.dispatchEvent(new w.Event('visibilitychange'));},tick(ms){now+=ms;for(const[n,t]of[...timers])if(t.at<=now){timers.delete(n);t.fn();}},paint(time){animationTime=time;for(const[n,fn]of[...frames]){frames.delete(n);fn();}},close(){w.dispatchEvent(new w.Event('pagehide'));dom.window.close();}};
}
(async()=>{
const s=setup(),root=s.doc.documentElement,layer=s.doc.querySelector('.seasonal-particles');assert.ok(s.doc.querySelector('.site-footer .seasonal-settings'));assert.equal(s.doc.querySelector('nav .seasonal-settings'),null);assert.equal(layer.hidden,true);assert.equal(s.timers.size,0);
s.choose('auto');assert.equal(root.dataset.atmosphereSeason,'spring');assert.equal(root.dataset.atmosphereTime,'morning');assert.equal(root.dataset.theme,'dark');assert.ok(layer.querySelectorAll('.seasonal-wind-group>span').length>0&&layer.querySelectorAll('.seasonal-wind-group>span').length<=18);s.tick(60000);assert.equal(root.dataset.atmosphereTime,'day');assert.equal(s.timers.size,1);
assert.equal(s.frames.size,1);s.paint(100);s.paint(150);assert.match(layer.querySelector('.seasonal-wind-group').style.transform,/translate3d/);assert.equal(s.frames.size,1,'Only one wind update is scheduled');
for(const season of ['spring','summer','autumn','winter']){s.choose(season);assert.equal(layer.dataset.season,season);assert.equal(root.dataset.atmosphereSeason,season);assert.equal(s.doc.querySelectorAll('[data-seasonal-mode][aria-pressed=true]').length,1);if(season==='winter'){assert.equal(layer.querySelectorAll('svg').length,layer.querySelectorAll('.seasonal-wind-group>span').length,'Every winter particle is a vector snow crystal');for(const svg of layer.querySelectorAll('svg'))assert.ok(svg.querySelector('path').getAttribute('d').includes('M12 2v20'));}else if(season==='autumn'){assert.equal(layer.querySelectorAll('.leaf-blade').length,layer.querySelectorAll('.seasonal-wind-group>span').length);assert.equal(layer.querySelectorAll('.leaf-veins').length,layer.querySelectorAll('.leaf-blade').length);assert.equal(layer.querySelectorAll('[data-leaf-tone]').length,layer.querySelectorAll('.leaf-blade').length);}else{assert.equal(layer.querySelectorAll('svg').length,0);if(season==='summer')for(const item of layer.querySelectorAll('.seasonal-wind-group>span')){assert.ok(item.style.getPropertyValue('--glow-duration'));assert.ok(item.style.getPropertyValue('--glow-delay'));assert.ok(item.style.getPropertyValue('--float-y'));}}}
s.visibility(true);assert.equal(s.timers.size,0);assert.equal(s.frames.size,0);assert.equal(layer.hidden,true);s.visibility(false);assert.equal(layer.hidden,false);assert.equal(s.frames.size,1);
root.dataset.effects='light';s.doc.dispatchEvent(new s.w.Event('flyfish:effectschange'));assert.equal(layer.hidden,true);assert.equal(s.frames.size,0);root.dataset.effects='standard';s.doc.dispatchEvent(new s.w.Event('flyfish:effectschange'));s.media.matches=true;s.media.dispatchEvent(new s.w.Event('change'));assert.equal(layer.hidden,true);assert.equal(s.frames.size,0);s.media.matches=false;s.media.dispatchEvent(new s.w.Event('change'));assert.equal(layer.hidden,false);
s.doc.querySelector('dialog').setAttribute('open','');await Promise.resolve();assert.equal(layer.hidden,true);s.doc.querySelector('dialog').removeAttribute('open');await Promise.resolve();assert.equal(layer.hidden,false);
const replacement=s.doc.createElement('dialog');s.doc.querySelector('dialog').replaceWith(replacement);s.doc.dispatchEvent(new s.w.Event('flyfish:page'));replacement.setAttribute('open','');await Promise.resolve();assert.equal(s.frames.size,0,'Dialogs introduced by navigation suspend wind');replacement.removeAttribute('open');await Promise.resolve();assert.equal(s.frames.size,1);
s.w.dispatchEvent(new s.w.Event('pagehide'));assert.equal(s.frames.size,0);s.w.dispatchEvent(new s.w.Event('resize'));assert.equal(s.frames.size,0,'Resize cannot restart a hidden page');s.w.dispatchEvent(new s.w.Event('pageshow'));assert.equal(s.frames.size,1);
Object.defineProperty(s.w,'innerWidth',{value:390,configurable:true});s.w.dispatchEvent(new s.w.Event('resize'));assert.equal(layer.querySelectorAll('.seasonal-wind-group>span').length,8);root.dataset.effects='lively';s.doc.dispatchEvent(new s.w.Event('flyfish:effectschange'));assert.equal(layer.querySelectorAll('.seasonal-wind-group>span').length,8);Object.defineProperty(s.w,'innerWidth',{value:1200,configurable:true});s.w.dispatchEvent(new s.w.Event('resize'));assert.equal(layer.querySelectorAll('.seasonal-wind-group>span').length,18);root.dataset.effects='standard';s.doc.dispatchEvent(new s.w.Event('flyfish:effectschange'));assert.equal(layer.querySelectorAll('.seasonal-wind-group>span').length,12);
s.choose('auto');for(const[date,id]of[[new Date(2026,9,1,12),'national-day'],[new Date(2026,11,25,12),'christmas'],[new Date(2027,0,1,12),'new-year']]){s.setTime(date);s.doc.dispatchEvent(new s.w.Event('flyfish:page'));assert.equal(root.dataset.atmosphereFestival,id);assert.equal(root.dataset.theme,'dark');}
s.setTime(new Date(2027,0,2,0));s.w.dispatchEvent(new s.w.Event('pageshow'));assert.equal(root.dataset.atmosphereFestival,undefined);s.w.eval(source);assert.equal(s.doc.querySelectorAll('.seasonal-settings').length,1);assert.equal(s.doc.querySelectorAll('.seasonal-particles').length,1);
s.w.dispatchEvent(new s.w.StorageEvent('storage',{key:'flyfish-seasonal-atmosphere',newValue:'off'}));assert.equal(root.dataset.atmosphereSeason,undefined);assert.equal(layer.hidden,true);assert.equal(s.frames.size,0);s.close();
const old=setup({saved:'on'});assert.equal(old.doc.documentElement.dataset.atmosphereSeason,'spring');old.close();const blocked=setup({blocked:true});blocked.choose('winter');assert.equal(blocked.doc.documentElement.dataset.atmosphereSeason,'winter');blocked.close();
const weather=setup({saved:'auto',savedWeather:'thunder'});
const weatherRoot=weather.doc.documentElement,backdrop=weather.doc.querySelector('.atmosphere-weather'),motion=backdrop.querySelector('.weather-motion');
assert.equal(weatherRoot.dataset.atmosphereSeason,'spring');
assert.equal(weatherRoot.dataset.atmosphereWeather,'thunder');
assert.equal(backdrop.hidden,false);
assert.equal(motion.hidden,false);
assert.equal(motion.querySelectorAll('.weather-drop').length,16);
weather.choose('off');
assert.equal(backdrop.hidden,false,'Weather can run with the season turned off');
assert.equal(weather.frames.size,0,'Weather alone uses CSS animations');
weather.chooseWeather('rain');
assert.equal(weather.w.localStorage.getItem('flyfish-atmosphere-weather'),'rain');
assert.equal(weather.doc.querySelector('[data-weather-mode=rain]').getAttribute('aria-pressed'),'true');
assert.equal(weather.doc.querySelectorAll('[data-weather-mode][aria-pressed=true]').length,1);
weather.doc.body.dataset.view='post';
weather.doc.dispatchEvent(new weather.w.Event('flyfish:page'));
assert.equal(backdrop.hidden,false);
assert.equal(motion.hidden,true,'Articles keep the static weather background');
weather.doc.body.dataset.view='home';
weather.doc.dispatchEvent(new weather.w.Event('flyfish:page'));
assert.equal(motion.hidden,false);
weather.media.matches=true;
weather.media.dispatchEvent(new weather.w.Event('change'));
assert.equal(backdrop.hidden,false);
assert.equal(motion.hidden,true);
weather.media.matches=false;
weather.doc.querySelector('dialog').setAttribute('open','');
await Promise.resolve();
assert.equal(motion.hidden,true);
weather.doc.querySelector('dialog').removeAttribute('open');
await Promise.resolve();
assert.equal(motion.hidden,false);
weather.visibility(true);assert.equal(motion.hidden,true);
weather.visibility(false);assert.equal(motion.hidden,false);
weather.choose('winter');
weather.w.dispatchEvent(new weather.w.StorageEvent('storage',{key:'flyfish-atmosphere-weather',newValue:'unsupported'}));
assert.equal(weatherRoot.dataset.atmosphereWeather,undefined);
assert.equal(backdrop.hidden,true);
assert.equal(weatherRoot.dataset.atmosphereSeason,'winter');
weather.close();
const wind=setup({random:0});wind.choose('autumn');const getOffset=()=>parseFloat(wind.doc.querySelector('.seasonal-wind-group').style.transform.match(/\((-?[\d.]+)px/)[1]);let early;for(let i=1;i<=240;i++){wind.paint(i*250);if(i===24)early=getOffset();}assert.ok(early>0&&getOffset()<0,'Shared wind can reverse direction smoothly over time');assert.equal(wind.frames.size,1);wind.close();
const gustPeaks={};
for(const season of ['spring','summer','autumn','winter']){
 const local=setup({random:0});local.choose(season);const allLocal=[...local.doc.querySelectorAll('.seasonal-wind-group>span')],anchorLocal=local.doc.querySelectorAll('.seasonal-wind-group')[season==='winter'?0:2].firstElementChild,items=[anchorLocal,...allLocal.filter(el=>el!==anchorLocal)];
 items.forEach((item,index)=>{item.querySelector('.seasonal-track').getBoundingClientRect=()=>({left:index<2?30:900,top:index===0?200:index===1?250:600});});
 const localX=el=>parseFloat(el.style.transform.match(/translate3d\(([-\d.]+)px/)[1]);let peak=0;
 for(let i=1;i<=112;i++){local.paint(i*250);if(items[0].style.transform)peak=Math.max(peak,Math.abs(localX(items[0])));}
 assert.ok(peak>10,`${season} has a visible local gust`);assert.equal(localX(items[2]),0,`${season} leaves distant particles outside the gust`);assert.equal(localX(items[0]),0,`${season} gust settles back`);assert.equal(local.frames.size,1);gustPeaks[season]=peak;local.close();
}
assert.ok(gustPeaks.autumn>gustPeaks.spring&&gustPeaks.spring>gustPeaks.summer&&gustPeaks.winter>gustPeaks.summer,'Seasonal gusts have distinct strengths');
console.log('PASS: independent season and weather previews, bounded particles, motion/dialog/visibility suspension, theme preservation, calendar and storage fallback.');
})().catch(error=>{console.error(error);process.exitCode=1;});
