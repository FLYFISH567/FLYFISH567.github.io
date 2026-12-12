'use strict';
const assert=require('assert/strict'),fs=require('fs'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('themes/flyfish/source/js/seasonal-atmosphere.js','utf8');
function setup({saved,savedWeather,blocked,random}={}){
 const dom=new JSDOM('<html data-theme="dark"><body><nav><button class="theme-toggle">主题</button></nav><footer class="site-footer"></footer><dialog></dialog></body></html>',{runScripts:'outside-only',url:'https://example.test/'}),w=dom.window,doc=w.document;let now=new Date(2026,2,1,9,59).getTime(),hidden=false,id=0;const timers=new Map(),media=new w.EventTarget();media.matches=false;w.matchMedia=()=>media;
 const NativeDate=w.Date;w.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
 let animationTime=0;Object.defineProperty(w.performance,'now',{value:()=>animationTime});const frames=new Map();
 Object.defineProperty(doc,'hidden',{get:()=>hidden});w.setTimeout=(fn,delay)=>{const n=++id;if(delay===250)frames.set(n,fn);else timers.set(n,{fn,at:now+delay});return n;};w.clearTimeout=n=>{timers.delete(n);frames.delete(n);};
 const strikes=[];
 let branches=[],path=[];
 w.requestAnimationFrame=()=>1;
 w.cancelAnimationFrame=()=>{};
 w.HTMLCanvasElement.prototype.getContext=()=>({
   save(){},restore(){},translate(){},scale(){},rotate(){},arc(){},fill(){},fillRect(){},drawImage(){},putImageData(){},
   createImageData(width,height){return {data:new Uint8ClampedArray(width*height*4)};},
   getImageData(x,y,width,height){return this.createImageData(width,height);},
   createRadialGradient(){return {addColorStop(){}};},
   setTransform(){},
   clearRect(){branches=[];},
   beginPath(){path=[];branches.push(path);},
   moveTo(x,y){path.push([x,y]);},
   lineTo(x,y){path.push([x,y]);},
   createLinearGradient(){return {addColorStop(){}};},
   stroke(){}
 });
 w.HTMLElement.prototype.animate=function(keyframes,options){
   const strike={branches,keyframes,duration:options.duration,cancelled:false,cancel(){this.cancelled=true;}};
   strikes.push(strike);
   return strike;
 };
 if(random!==undefined)w.Math.random=()=>random;if(saved)w.localStorage.setItem('flyfish-seasonal-atmosphere',saved);if(savedWeather)w.localStorage.setItem('flyfish-atmosphere-weather',savedWeather);if(blocked)Object.defineProperty(w,'localStorage',{get(){throw Error('unavailable');}});w.eval(source);
 return {w,doc,timers,frames,media,strikes,choose:mode=>doc.querySelector(`[data-seasonal-mode="${mode}"]`).click(),chooseRain:mode=>doc.querySelector(`[data-weather-mode="${mode}"]`).click(),toggleLightning:()=>doc.querySelector('[data-weather-lightning]').click(),setTime(date){now=date.getTime();},visibility(value){hidden=value;doc.dispatchEvent(new w.Event('visibilitychange'));},tick(ms){now+=ms;animationTime+=ms;for(const[n,t]of[...timers])if(t.at<=now){timers.delete(n);t.fn();}},paint(time){animationTime=time;for(const[n,fn]of[...frames]){frames.delete(n);fn();}},close(){w.dispatchEvent(new w.Event('pagehide'));dom.window.close();}};
}
(async()=>{
const s=setup(),root=s.doc.documentElement,layer=s.doc.querySelector('.seasonal-particles');assert.ok(s.doc.querySelector('body>.seasonal-controls .seasonal-settings'));assert.equal(s.doc.querySelector('.site-footer .seasonal-settings'),null);assert.equal(s.doc.querySelector('nav .seasonal-settings'),null);
assert.equal(s.doc.querySelector('[data-seasonal-mode="auto"]').getAttribute('aria-pressed'),'true');assert.equal(s.w.localStorage.getItem('flyfish-seasonal-atmosphere'),null);assert.equal(layer.hidden,false);
assert.equal(root.dataset.atmosphereSeason,'spring');assert.equal(root.dataset.atmosphereTime,'morning');assert.equal(root.dataset.theme,'dark');assert.ok(layer.querySelectorAll('.seasonal-wind-group>span').length>0&&layer.querySelectorAll('.seasonal-wind-group>span').length<=18);s.tick(60000);assert.equal(root.dataset.atmosphereTime,'day');assert.equal(s.timers.size,1);
for(const [month,name] of [[2,'春山初晓'],[5,'夏日清风'],[8,'秋林薄雾'],[11,'雪后初晴'],[0,'雪后初晴']]){
 s.setTime(new Date(2026,month,1,10));
 s.doc.dispatchEvent(new s.w.Event('flyfish:page'));
 assert.equal(s.doc.querySelector('[data-weather-preset][aria-pressed=true]').textContent,name);
 assert.equal(s.w.localStorage.getItem('flyfish-atmosphere-weather'),null);
}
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
for(const [saved,season] of [['off',undefined],['autumn','autumn'],['on','spring'],['invalid','spring']]){
 const reopened=setup({saved});assert.equal(reopened.doc.documentElement.dataset.atmosphereSeason,season);reopened.close();
}
const calendar=setup();
for(const [date,id] of [[new Date(2026,1,17,18),'spring-festival'],[new Date(2026,8,25,19),'mid-autumn'],[new Date(2026,11,25,0),'christmas']]){
 calendar.setTime(date);calendar.doc.dispatchEvent(new calendar.w.Event('flyfish:page'));
 assert.equal(calendar.doc.querySelector('.sky-festival').dataset.art,id);
}
calendar.doc.querySelector('[data-auto-light]').click();assert.equal(calendar.doc.documentElement.dataset.skyCycle,undefined);
calendar.choose('off');assert.equal(calendar.doc.querySelector('.sky-festival').dataset.art,'');calendar.close();
const blocked=setup({blocked:true});assert.equal(blocked.doc.documentElement.dataset.atmosphereSeason,'spring');blocked.choose('winter');assert.equal(blocked.doc.documentElement.dataset.atmosphereSeason,'winter');blocked.close();
const panel=setup({saved:'off',savedWeather:'heavy+lightning'});
const intro=panel.doc.createElement('section');
intro.className='home-intro';
panel.doc.body.prepend(intro);
panel.chooseRain('off');
panel.toggleLightning();
panel.choose('auto');
assert.equal(panel.doc.body.hasAttribute('data-weather-scene'),false,'Season alone keeps the home cover');
const cards=[...panel.doc.querySelectorAll('[data-weather-preset]')];
assert.deepEqual(cards.map(card=>card.textContent),[
 '春山初晓','花间晴虹','烟雨春山','夏日清风','夏夜雷雨','盛夏星夜',
 '秋林薄雾','秋日斜阳','秋夜流星','雪后初晴','极地雪夜','冬夜星河'
]);
for(const [i,card] of cards.entries()){
 card.click();
 assert.equal(panel.doc.body.hasAttribute('data-weather-scene'),true);
 assert.equal(panel.doc.querySelector('[data-weather-preset][aria-pressed=true]'),card);
 assert.equal(panel.doc.documentElement.dataset.atmosphereSeason,['spring','summer','autumn','winter'][Math.floor(i/3)]);
 assert.equal(panel.doc.querySelector('[data-weather-lightning]').getAttribute('aria-pressed'),String(i===4));
 assert.equal(panel.doc.querySelector('[data-weather-rainbow]').getAttribute('aria-pressed'),String(i===1));
 assert.equal(panel.doc.querySelector('.seasonal-sky').hidden,false);
}
intro.remove();
panel.doc.dispatchEvent(new panel.w.Event('flyfish:page'));
assert.equal(panel.doc.body.hasAttribute('data-weather-scene'),true,'The same panorama survives navigation away from home');
panel.doc.body.prepend(intro);
panel.doc.dispatchEvent(new panel.w.Event('flyfish:page'));
assert.equal(panel.doc.body.hasAttribute('data-weather-scene'),true);
panel.doc.querySelector('[data-field=light] button').click();
assert.equal(panel.doc.body.hasAttribute('data-weather-scene'),false,'Turning weather off restores the cover');
cards[1].click();
const restored=setup({saved:panel.w.localStorage.getItem('flyfish-seasonal-atmosphere'),savedWeather:panel.w.localStorage.getItem('flyfish-atmosphere-weather')});
assert.equal(restored.doc.querySelector('[data-weather-preset][aria-pressed=true]').textContent,'花间晴虹');
restored.chooseRain('heavy');
assert.equal(restored.doc.querySelector('[data-weather-preset][aria-pressed=true]'),null);
restored.close();
panel.close();
const snow=setup({saved:'winter'});
const snowflakes=[...snow.doc.querySelectorAll('.seasonal-wind-group>span')];
const [snowFrame]=snow.frames.keys();
assert.equal(snowflakes.length,12);
for(const rain of ['rain','off','heavy','rain','heavy','off']){
 snow.chooseRain(rain);
 const current=[...snow.doc.querySelectorAll('.seasonal-wind-group>span')];
 assert.equal(current.length,snowflakes.length);
 assert.ok(current.every((flake,index)=>flake===snowflakes[index]),'Rain changes preserve the running snowflake nodes');
 assert.ok(snow.frames.has(snowFrame),'Rain changes preserve the pending seasonal wind update');
}
snow.toggleLightning();
assert.equal(snow.doc.querySelector('.seasonal-wind-group>span'),snowflakes[0]);
assert.ok(snow.frames.has(snowFrame));
snow.close();
const weather=setup({saved:'auto',savedWeather:'thunder',random:0});
const weatherRoot=weather.doc.documentElement,backdrop=weather.doc.querySelector('.atmosphere-weather'),motion=backdrop.querySelector('.weather-motion'),rainField=motion.querySelector('.weather-rain');
assert.equal(weatherRoot.dataset.atmosphereSeason,'spring');
assert.equal(weatherRoot.dataset.atmosphereWeather,'rain','The old thunder preset remains light rain with lightning');
assert.equal(weatherRoot.hasAttribute('data-atmosphere-lightning'),true);
assert.equal(backdrop.hidden,false);
assert.equal(motion.hidden,false);
const lightDrops=[...motion.querySelectorAll('.weather-drop')];
assert.equal(lightDrops.length,32);
assert.ok(lightDrops.every(drop=>Math.abs(parseFloat(drop.style.getPropertyValue('--lean')))<1),'Light rain is nearly vertical');
assert.equal(motion.querySelectorAll('.weather-landing').length,4);
assert.equal(motion.querySelectorAll('.weather-splash').length,0,'Drizzle only leaves small ripples');
weather.chooseRain('heavy');
assert.equal(weather.w.localStorage.getItem('flyfish-atmosphere-weather'),'heavy+lightning');
assert.equal(weatherRoot.dataset.atmosphereWeather,'heavy');
assert.equal(weatherRoot.hasAttribute('data-atmosphere-lightning'),true);
assert.equal(motion.querySelectorAll('.weather-drop').length,56);
assert.equal(motion.querySelectorAll('.weather-landing').length,8);
assert.equal(motion.querySelectorAll('.weather-splash').length,8,'Every heavy rain impact can throw a small spray');
const heavyDrops=[...motion.querySelectorAll('.weather-drop')];
assert.ok(Math.max(...heavyDrops.map(drop=>parseFloat(drop.style.getPropertyValue('--length'))))>Math.max(...lightDrops.map(drop=>parseFloat(drop.style.getPropertyValue('--length')))),'Heavy rain has longer foreground drops');
assert.ok(heavyDrops.every(drop=>parseFloat(drop.style.getPropertyValue('--lean'))>0),'Heavy rain drifts in one prevailing direction');
assert.ok(Math.max(...heavyDrops.map(drop=>parseFloat(drop.style.getPropertyValue('--fall'))))<Math.min(...lightDrops.map(drop=>parseFloat(drop.style.getPropertyValue('--fall')))),'Heavy drops fall faster in both layers');
const pendingStrike=[...weather.timers].find(([,timer])=>timer.at-weather.w.Date.now()===1250)?.[0];
assert.ok(pendingStrike);
weather.choose('off');
assert.equal(backdrop.hidden,false,'Weather can run with the season turned off');
assert.ok(heavyDrops.every((drop,index)=>motion.querySelectorAll('.weather-drop')[index]===drop),'Season changes preserve the running rain drop nodes');
assert.ok(weather.timers.has(pendingStrike),'Season changes preserve the pending lightning strike');
assert.equal(weather.frames.size,0,'Weather does not start the seasonal wind loop');
weather.tick(1249);
assert.equal(weather.strikes.length,0);
weather.tick(1);
assert.equal(weather.strikes.length,1);
const flash=weather.strikes[0];
assert.equal(flash.branches.length,22,'One main discharge, seven forks and fourteen fine branches');
assert.equal(flash.branches[0].length,129);
assert.equal(flash.branches.filter(path=>path.length===33).length,7);
for(const path of flash.branches.slice(1)){
 assert.ok(flash.branches.some(parent=>parent.length>path.length&&parent.some(([x,y])=>x===path[0][0]&&y===path[0][1])),'Every fork starts on its parent');
}
assert.equal(flash.keyframes.at(-1).opacity,0);
assert.equal(flash.duration,1120);
weather.tick(4200);
assert.equal(weather.strikes.length,2,'Only one lightning scheduler runs');
weather.chooseRain('off');
assert.equal(rainField.hidden,true);
assert.equal(backdrop.hidden,false,'Lightning may run separately');
weather.toggleLightning();
assert.equal(weather.strikes.at(-1).cancelled,true);
assert.equal(backdrop.hidden,true);
assert.equal(weather.timers.size,0);
weather.chooseRain('rain');
assert.equal(weather.w.localStorage.getItem('flyfish-atmosphere-weather'),'rain');
assert.equal(weather.doc.querySelector('[data-weather-mode=rain]').getAttribute('aria-pressed'),'true');
assert.equal(weather.doc.querySelectorAll('[data-weather-mode][aria-pressed=true]').length,1);
weather.toggleLightning();
assert.equal(weather.doc.querySelector('[data-weather-lightning]').getAttribute('aria-pressed'),'true');
assert.equal(weather.w.localStorage.getItem('flyfish-atmosphere-weather'),'rain+lightning');
weather.doc.body.dataset.view='post';
weather.doc.dispatchEvent(new weather.w.Event('flyfish:page'));
assert.equal(backdrop.hidden,false);
assert.equal(motion.hidden,true,'Articles keep the static weather background');
assert.equal(weather.timers.size,0,'Articles stop the lightning timer');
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
assert.equal(weatherRoot.hasAttribute('data-atmosphere-lightning'),false);
assert.equal(backdrop.hidden,true);
assert.equal(weatherRoot.dataset.atmosphereSeason,'winter');
weather.close();
for(const [mode,min,max] of [['off',7400,11500],['rain',5900,9400],['heavy',4200,6900]]){
  for(const random of [0,.999]){
    const cadence=setup({saved:'off',savedWeather:mode+'+lightning',random});
    cadence.tick(1250);
    const [next]=cadence.timers.values();
    const delay=next.at-cadence.w.Date.now();
    assert.ok(delay>=min&&delay<=max,`${mode} lightning keeps its intended interval`);
    assert.equal(cadence.timers.size,1,'Weather schedules only one future strike');
    cadence.close();
  }
}
const strong=setup({saved:'autumn',savedWeather:'rain',random:0});
strong.doc.querySelector('[data-field=wind] [data-weather-option="2"]').click();
for(const rain of ['rain','heavy']){
 strong.chooseRain(rain);
 assert.equal(strong.doc.querySelector('.weather-gusts').hidden,true,'Rain replaces horizontal wind lines');
 const drops=[...strong.doc.querySelectorAll('.weather-drop')];
 const angles=drops.map(drop=>parseFloat(drop.style.getPropertyValue('--lean')));
 assert.ok(angles.every(angle=>angle>=3&&angle<=8),'Strong wind tilts rain gently');
 const lanes=drops.map(drop=>Number(drop.style.getPropertyValue('--lane')));
 assert.equal(new Set(lanes.map(x=>Math.floor(x*5))).size,5,'Rain covers the whole sky');
}
strong.chooseRain('off');
assert.equal(strong.doc.querySelector('.weather-gusts').hidden,false);
const offsets=[];
for(let i=1;i<=40;i++){
 strong.paint(i*250);
 offsets.push(parseFloat(strong.doc.querySelector('.seasonal-wind-group').style.transform.split('(')[1]));
}
assert.ok(Math.max(...offsets)-Math.min(...offsets)>100,'Strong wind keeps carrying leaves across the margins');
strong.media.matches=true;
strong.media.dispatchEvent(new strong.w.Event('change'));
assert.equal(strong.doc.querySelector('.weather-gusts').hidden,true);
strong.close();
const wind=setup({random:0,savedWeather:'off'});wind.choose('autumn');const getOffset=()=>parseFloat(wind.doc.querySelector('.seasonal-wind-group').style.transform.match(/\((-?[\d.]+)px/)[1]);let early;for(let i=1;i<=240;i++){wind.paint(i*250);if(i===24)early=getOffset();}assert.ok(early>0&&getOffset()<0,'Shared wind can reverse direction smoothly over time');assert.equal(wind.frames.size,1);wind.close();
const gustPeaks={};
for(const season of ['spring','summer','autumn','winter']){
 const local=setup({random:0,savedWeather:'off'});local.choose(season);const allLocal=[...local.doc.querySelectorAll('.seasonal-wind-group>span')],anchorLocal=local.doc.querySelectorAll('.seasonal-wind-group')[season==='winter'?0:2].firstElementChild,items=[anchorLocal,...allLocal.filter(el=>el!==anchorLocal)];
 items.forEach((item,index)=>{item.querySelector('.seasonal-track').getBoundingClientRect=()=>({left:index<2?30:900,top:index===0?200:index===1?250:600});});
 const localX=el=>parseFloat(el.style.transform.match(/translate3d\(([-\d.]+)px/)[1]);let peak=0;
 for(let i=1;i<=112;i++){local.paint(i*250);if(items[0].style.transform)peak=Math.max(peak,Math.abs(localX(items[0])));}
 assert.ok(peak>10,`${season} has a visible local gust`);assert.equal(localX(items[2]),0,`${season} leaves distant particles outside the gust`);assert.equal(localX(items[0]),0,`${season} gust settles back`);assert.equal(local.frames.size,1);gustPeaks[season]=peak;local.close();
}
assert.ok(gustPeaks.autumn>gustPeaks.spring&&gustPeaks.spring>gustPeaks.summer&&gustPeaks.winter>gustPeaks.summer,'Seasonal gusts have distinct strengths');
console.log('PASS: automatic seasons, saved choices, independent seasonal particles, rain and lightning, motion suspension, and calendar changes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
