(() => {
  'use strict';
  if(window.FlyfishSeasonalAtmosphere)return;
  const root=document.documentElement,key='flyfish-seasonal-atmosphere',weatherKey='flyfish-atmosphere-weather';
  const labels={auto:'跟随季节',spring:'春日花瓣',summer:'夏夜流萤',autumn:'秋日落叶',winter:'冬日飘雪',off:'关闭'},times={morning:'清晨',day:'白昼',evening:'黄昏',night:'夜晚'};
  const rainLabels={off:'无雨',rain:'细雨',heavy:'暴雨'};
  const rainStyles={
    rain:{count:16,dropLength:[4,9],nearLength:[8,15],fallDuration:[4.4,6.8],nearDuration:[3.2,5],lean:[-.7,.7],hits:2,hitDuration:5.8,rippleSize:[14,22],splash:false},
    heavy:{count:28,dropLength:[10,21],nearLength:[20,38],fallDuration:[1.65,2.8],nearDuration:[.92,1.72],lean:[1.5,3.5],hits:4,hitDuration:2.45,rippleSize:[23,37],splash:true}
  };
  const valid=value=>Object.hasOwn(labels,value)?value:'auto';
  const recommendations=[
    {name:'春山初晓',season:'spring',sky:0,rain:'off',fog:1,wind:1,light:4,tone:'linear-gradient(#f398af48,#ffc7bd97)'},
    {name:'花间晴虹',season:'spring',sky:1,rain:'rain',fog:0,wind:1,light:0,rainbow:true,tone:'radial-gradient(circle at 42% 110%,transparent 48%,#a6c6ff 51%,#9cebbe 54%,#ffefa4 57%,#ffa48e 60%,transparent 63%)'},
    {name:'烟雨春山',season:'spring',sky:2,rain:'rain',fog:1,wind:1,light:0,tone:'linear-gradient(#adbcc76b,#94abbc8c)'},
    {name:'夏日清风',season:'summer',sky:1,rain:'off',fog:0,wind:1,light:0,tone:'linear-gradient(#7edbbc2b,#acf5d846)'},
    {name:'夏夜雷雨',season:'summer',sky:2,rain:'heavy',fog:0,wind:2,light:1,lightning:true,tone:'radial-gradient(ellipse at 67% 20%,#ccdbffb5,#142443c9 43%,#0d1932c9)'},
    {name:'盛夏星夜',season:'summer',sky:0,rain:'off',fog:0,wind:0,light:2,tone:'linear-gradient(#05184aca,#124a658a)'},
    {name:'秋林薄雾',season:'autumn',sky:2,rain:'off',fog:1,wind:1,light:0,tone:'linear-gradient(#96abbb44,#b2c6decf)'},
    {name:'秋日斜阳',season:'autumn',sky:1,rain:'off',fog:0,wind:2,light:5,tone:'linear-gradient(#ff7b3945,#ffab3433)'},
    {name:'秋夜流星',season:'autumn',sky:0,rain:'off',fog:0,wind:1,light:2,tone:'linear-gradient(155deg,transparent 46%,#eff8ff 48%,transparent 50%),linear-gradient(#0d2156c9,#27335b90)'},
    {name:'雪后初晴',season:'winter',sky:1,rain:'off',fog:0,wind:0,light:0,tone:'radial-gradient(circle at 78% 24%,white 3%,#fff9 4%,transparent 18%)'},
    {name:'极地雪夜',season:'winter',sky:0,rain:'off',fog:0,wind:1,light:3,tone:'linear-gradient(155deg,#071e5099 20%,#27dfb86b 40%,#16477ba1 54%,#291e639c)'},
    {name:'冬夜星河',season:'winter',sky:0,rain:'off',fog:0,wind:0,light:1,tone:'linear-gradient(#091640cf,#2e4374af)'}
  ];
  const options={
    sky:['默认','晴天','多云'],fog:['无雾','薄雾','浓雾'],
    wind:['自然','微风','大风'],light:['关闭','星空','流星雨','极光','朝霞','晚霞']
  };
  const defaults={rain:'off',lightning:false,rainbow:false,sky:0,fog:0,wind:0,light:0};
  // Keep the original rain and lightning values readable across upgrades.
  function readWeather(value){
    if(value==='thunder')value='rain+lightning';
    const [rain,...extras]=String(value).split('+');
    if(!Object.hasOwn(rainLabels,rain))return {...defaults};
    const result={...defaults,rain};
    for(const token of extras){
      if(token==='lightning'||token==='rainbow')result[token]=true;
      const [field,index]=token.split('=');
      if(Object.hasOwn(options,field)&&Number.isInteger(+index)&&options[field][+index])result[field]=+index;
    }
    return result;
  }
  let mode='auto',weather=readWeather(null),timer=0,signature='',pageHidden=false,frame=0,lastFrame=0,windGroups=[],particles=[];
  let seasonalDefault=true;
  try{
    const saved=localStorage.getItem(key),savedWeather=localStorage.getItem(weatherKey);
    mode=valid(saved);
    weather=readWeather(savedWeather);
    seasonalDefault=saved===null&&savedWeather===null;
  }catch{}
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // One shared environment drives all particles. Values are in pixels per second.
  const climates={
    spring:{speed:5,gust:10,duration:4,variation:4,radius:190,push:38,lift:-9},
    summer:{speed:2.5,gust:5,duration:6,variation:4,radius:230,push:18,lift:-4},
    autumn:{speed:7,gust:16,duration:3.5,variation:2.5,radius:210,push:58,lift:-18},
    winter:{speed:6,gust:12,duration:5,variation:3,radius:240,push:32,lift:3}
  };
  const wind={direction:1,speed:0,strength:0,gust:false,gustStrength:0,target:1,changeIn:0,gustIn:18+Math.random()*25,gustTime:0,gustDuration:0,local:null};
  function stopWind(){if(frame)clearTimeout(frame);frame=0;lastFrame=0;}
  function tickWind(){
    frame=0;if(layer.hidden||pageHidden)return;
    frame=setTimeout(tickWind,250);
    // CSS interpolates between infrequent updates without a continuous JS frame loop.
    const time=performance.now();
    const dt=lastFrame?Math.min((time-lastFrame)/1000,.3):0;lastFrame=time;
    const climate=climates[layer.dataset.season];if(!climate)return;
    wind.changeIn-=dt;
    if(wind.changeIn<=0){wind.target=(Math.random()*2-1);wind.changeIn=12+Math.random()*18;}
    wind.direction+=(wind.target-wind.direction)*Math.min(1,dt*.08);
    wind.strength+=(.55+Math.sin(time/9000)*.2-wind.strength)*Math.min(1,dt*.16);
    wind.gustIn-=dt;
    if(!wind.gust&&wind.gustIn<=0){
      wind.gust=true;wind.gustTime=0;wind.gustDuration=climate.duration+Math.random()*climate.variation;
      // Anchor each gust to a visible particle and let it pass through its neighbourhood.
      const visible=particles.map(particle=>({rect:particle.track.getBoundingClientRect()})).filter(item=>item.rect.top>=0&&item.rect.top<innerHeight&&item.rect.left>=0&&item.rect.left<innerWidth);
      const anchor=visible[Math.floor(Math.random()*visible.length)];
      wind.local=anchor?{x:anchor.rect.left,y:anchor.rect.top,direction:Math.random()<.5?-1:1}:null;
    }
    if(wind.gust){wind.gustTime+=dt;wind.gustStrength=Math.sin(Math.PI*Math.min(1,wind.gustTime/wind.gustDuration));if(wind.gustTime>=wind.gustDuration){wind.gust=false;wind.gustStrength=0;wind.gustIn=25+Math.random()*35;}}
    const force=[1,1.7,2.1][weather.wind];
    wind.speed=(climate.speed*wind.strength+climate.gust*wind.gustStrength)*force;
    // Read positions together before updating transforms to avoid repeated layout work.
    const localPositions=wind.local?particles.map(particle=>particle.track.getBoundingClientRect()):[];
    for(const group of windGroups){
      // A soft boundary keeps the motion in the page margins without a visible wrap.
      const edge=Math.max(0,1-Math.abs(group.offset)/150);
      const response=group.response*(1+group.gustResponse*wind.gustStrength);
      group.offset=Math.max(-150,Math.min(150,group.offset+wind.direction*wind.speed*response*dt*(Math.sign(wind.direction)===Math.sign(group.offset)?edge:1)));
      // Keep gusts moving even when the slow ambient drift reaches a margin.
      const sweep=weather.wind===2?Math.min(innerWidth*.09,110)*Math.sin(time*.0009+group.response*2)*group.response:0;
      group.el.style.transform=`translate3d(${(group.offset+sweep).toFixed(2)}px,0,0)`;
    }
    if(wind.local){
      particles.forEach((particle,index)=>{
        const rect=localPositions[index],distance=Math.hypot((rect.left-wind.local.x)*.7,rect.top-wind.local.y);
        const influence=Math.max(0,1-distance/climate.radius),push=force*wind.gustStrength*influence*influence;
        // Winter's breeze wavers gently; autumn gives leaves a more decisive lift.
        const waver=layer.dataset.season==='winter'?1+.18*Math.sin(wind.gustTime*Math.PI*2/wind.gustDuration):1;
        particle.el.style.transform=`translate3d(${(wind.local.direction*climate.push*push*waver).toFixed(2)}px,${(climate.lift*push).toFixed(2)}px,0)`;
      });
      if(!wind.gust){wind.local=null;}
    }
  }
  const controls=document.createElement('div');controls.className='seasonal-controls';
  const scriptURL=document.currentScript?.src||document.baseURI;
  const tree=season=>new URL('../images/seasonal-tree-'+season+'.webp',scriptURL).href;
  controls.innerHTML=`<details class="seasonal-settings">
    <summary aria-label="背景氛围">
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3V1.8M5.6 5.6l-1-1M3 12H1.8M18.4 5.6l1-1M7 13a5.2 5.2 0 0 1 9.6-4"/>
        <path d="M8 21a3.6 3.6 0 1 1 .5-7.16 5.6 5.6 0 0 1 10.9.3A3.45 3.45 0 0 1 19 21Z"/>
      </svg>
      <span data-seasonal-label aria-hidden="true"></span>
    </summary>
    <div class="seasonal-panel">
      <div class="seasonal-panel-title">季节<button type="button" data-seasonal-close>收起面板</button></div>
      <div class="atmosphere-options" role="group" aria-label="季节" data-field="season"></div>
      <div class="seasonal-panel-title">天气</div>
      ${Object.entries({sky:'天空',rain:'降雨',fog:'雾气',wind:'风力'}).map(([field,name])=>
        `<div class="weather-row"><span>${name}</span><div class="atmosphere-options" role="group" aria-label="${name}" data-field="${field}"></div></div>`
      ).join('')}
      <div class="weather-switches">
        <button type="button" data-weather-lightning>雷电<span aria-hidden="true"></span></button>
        <button type="button" data-weather-rainbow>彩虹<span aria-hidden="true"></span></button>
      </div>
      <div class="seasonal-panel-title">特殊天象</div>
      <div class="atmosphere-options" role="group" aria-label="特殊天象" data-field="light"></div>
      <div class="seasonal-panel-title">推荐组合</div>
      <div class="atmosphere-options" role="group" aria-label="推荐组合" data-field="preset"></div>
      <p data-seasonal-note hidden></p>
    </div>
  </details>`;
  document.body.append(controls);
  const details=controls.querySelector('details'),label=controls.querySelector('[data-seasonal-label]'),note=controls.querySelector('[data-seasonal-note]');
  const summary=details.querySelector('summary'),panel=details.querySelector('.seasonal-panel');
  function closePanel(){
    details.open=false;
    summary.focus({preventScroll:true});
  }
  controls.querySelector('[data-seasonal-close]').addEventListener('click',closePanel);
  details.addEventListener('keydown',event=>{if(event.key==='Escape'&&details.open)closePanel();});
  document.addEventListener('click',event=>{if(details.open&&!details.contains(event.target))details.open=false;});
  details.addEventListener('focusout',event=>{
    if(event.relatedTarget&&!details.contains(event.relatedTarget))details.open=false;
  });
  const layer=document.createElement('div');layer.className='seasonal-particles';layer.setAttribute('aria-hidden','true');layer.hidden=true;
  const weatherLayer=document.createElement('div');
  weatherLayer.className='atmosphere-weather';
  weatherLayer.setAttribute('aria-hidden','true');
  weatherLayer.hidden=true;
  const weatherMotion=document.createElement('div');
  weatherMotion.className='weather-motion';
  weatherMotion.hidden=true;
  weatherMotion.innerHTML=`<div class="weather-rain" hidden>
    <div class="weather-edge weather-edge-left"></div><div class="weather-edge weather-edge-right"></div>
  </div><div class="weather-strike"><canvas width="0" height="0"></canvas></div>`;
  const rainField=weatherMotion.querySelector('.weather-rain');
  const strike=weatherMotion.querySelector('.weather-strike');
  const strikeCanvas=strike.querySelector('canvas');
  weatherLayer.append(weatherMotion);
  const skyCanvas=document.createElement('canvas');
  skyCanvas.className='seasonal-sky';
  skyCanvas.setAttribute('aria-hidden','true');
  skyCanvas.hidden=true;
  const gusts=document.createElement('div');
  gusts.className='weather-gusts';
  gusts.setAttribute('aria-hidden','true');
  gusts.innerHTML='<i></i>'.repeat(6);
  document.body.append(skyCanvas,layer,weatherLayer,gusts);


  const preferencesKey='flyfish-sky-settings',cityKey='flyfish-approx-city';
  const cities={'北京':[39.9,116.4],'上海':[31.2,121.5],'广州':[23.1,113.3],'深圳':[22.5,114.1],'海口':[20,110.3],'南昌':[28.7,115.9],'杭州':[30.3,120.2],'成都':[30.6,104.1],'武汉':[30.6,114.3],'南京':[32.1,118.8],'长沙':[28.2,113],'西安':[34.3,108.9],'重庆':[29.6,106.6],'昆明':[25,102.7],'贵阳':[26.6,106.7],'哈尔滨':[45.8,126.6],'乌鲁木齐':[43.8,87.6],'拉萨':[29.7,91.1]};
  let autoLight=true,locationChoice='ip',favorites=[],approximate,locating=false,lookup;
  try{
    const data=JSON.parse(localStorage.getItem(preferencesKey)||'{}');
    autoLight=data.autoLight!==false;
    if(['clock','ip',...Object.keys(cities)].includes(data.city))locationChoice=data.city;
    if(Array.isArray(data.favorites))favorites=data.favorites.filter(x=>x&&typeof x.name==='string'&&typeof x.weather==='string');
    approximate=JSON.parse(sessionStorage.getItem(cityKey)||'null');
  }catch{}
  const tabBar=document.createElement('div');
  tabBar.className='sky-tabs';
  tabBar.innerHTML='<button type="button" aria-pressed="true">天气</button><button type="button" aria-pressed="false">昼夜与声音</button>';
  const main=document.createElement('div'),extra=document.createElement('div');
  main.className='sky-settings';extra.className='sky-extra';extra.hidden=true;
  tabBar.append(panel.querySelector('[data-seasonal-close]'));
  main.append(...panel.childNodes);
  main.insertAdjacentHTML('beforeend','<div class="seasonal-panel-title">我的天气</div><form class="sky-save"><input required maxlength="18" aria-label="天气名称" placeholder="输入名称"><button type="submit">收藏当前天气</button></form><div class="sky-saved"></div>');
  extra.innerHTML='<div class="weather-switches"><button type="button" data-auto-light>自动昼夜<span aria-hidden="true"></span></button></div>'+
    '<label class="city-choice">位置<select><option value="ip">按 IP 估算城市</option><option value="clock">仅设备时间</option></select></label>'+
    '<p data-location-note></p><p data-sun-times></p>'+
    '<div class="seasonal-panel-title">天气与音乐</div><div class="sky-pairs"><button type="button">雨夜自习</button><button type="button">夏日午后</button></div>'+
    '<p>点击组合会播放歌单和环境音。歌曲可在随身音乐中暂停。</p>'+
    '<div class="seasonal-panel-title">环境音<button type="button" data-silence>关闭环境音</button></div><div class="sound-mix"></div>';
  const feedback=document.createElement('p');feedback.setAttribute('role','status');feedback.className='sky-feedback';
  panel.append(tabBar,main,extra,feedback);
  const city=extra.querySelector('select'),autoButton=extra.querySelector('[data-auto-light]');
  for(const name of Object.keys(cities))city.add(new Option(name,name));
  city.value=locationChoice;
  [...tabBar.children].slice(0,2).forEach((button,i)=>button.addEventListener('click',()=>{
    main.hidden=!!i;extra.hidden=!i;feedback.textContent='';panel.scrollTop=0;
    tabBar.children[0].setAttribute('aria-pressed',String(!i));tabBar.children[1].setAttribute('aria-pressed',String(!!i));
  }));
  function persist(){
    try{localStorage.setItem(preferencesKey,JSON.stringify({city:locationChoice,autoLight,favorites}));}
    catch{feedback.textContent='存储不可用，更改只在本页有效。';}
  }
  function renderFavorites(){
    const box=main.querySelector('.sky-saved');box.replaceChildren();
    for(const item of favorites){
      const apply=document.createElement('button'),remove=document.createElement('button');
      apply.type=remove.type='button';apply.textContent=item.name;remove.textContent='删除';remove.setAttribute('aria-label','删除天气 '+item.name);
      apply.onclick=()=>{
        mode=valid(item.mode);weather=readWeather(item.weather);save('preset');feedback.textContent='已切换到「'+item.name+'」';
      };
      remove.onclick=()=>{
        favorites=favorites.filter(x=>x!==item);renderFavorites();feedback.textContent='已删除「'+item.name+'」';persist();
        main.querySelector('input').focus();
      };
      box.append(apply,remove);
    }
  }
  function weatherTokens(){
    const tokens=[weather.rain];
    if(weather.lightning)tokens.push('lightning');
    if(weather.rainbow)tokens.push('rainbow');
    for(const field of Object.keys(options))if(weather[field])tokens.push(field+'='+weather[field]);
    return tokens.join('+');
  }
  main.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const input=main.querySelector('input'),name=input.value.trim();
    if(!name||favorites.some(x=>x.name===name)){feedback.textContent=name?'名称已存在，请换一个。':'请填写名称。';input.focus();return;}
    favorites.push({mode:mode==='auto'?root.dataset.atmosphereSeason:mode,name,weather:weatherTokens()});
    input.value='';feedback.textContent='已收藏「'+name+'」';renderFavorites();persist();panel.scrollTop=panel.scrollHeight;
  };
  renderFavorites();
  autoButton.onclick=()=>{afternoon=false;autoLight=!autoLight;persist();update();locate();};
  city.onchange=()=>{afternoon=false;locationChoice=city.value;persist();update();locate();};
  async function locate(){
    lookup?.abort();
    if(!autoLight||mode==='off'||locationChoice!=='ip'||approximate||!window.fetch)return;
    const request=lookup=new AbortController(),timeout=setTimeout(()=>request.abort(),4500);
    locating=true;update();
    try{
      const response=await fetch('https://free.freeipapi.com/api/json',{signal:request.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!response.ok)return;
      const {cityName,latitude,longitude}=await response.json();
      if(!cityName||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return;
      approximate={name:String(cityName).slice(0,50),coords:[latitude,longitude].map(x=>Math.round(x*10)/10)};
      try{sessionStorage.setItem(cityKey,JSON.stringify(approximate));}catch{}
    }catch{/* Offline or blocked: keep the device clock and show the fallback below. */}
    finally{clearTimeout(timeout);if(lookup===request){locating=false;update();}}
  }
  // NOAA fractional-year approximation. Sunrise/sunset use the device's UTC offset.
  function sunTimes(date,[lat,lon]){
    const year=date.getFullYear(),day=(Date.UTC(year,date.getMonth(),date.getDate())-Date.UTC(year,0,1))/86400000;
    const rad=Math.PI/180,g=2*Math.PI*day/(new Date(year,1,29).getMonth()===1?366:365);
    const {cos,sin,tan,acos}=Math;
    const equation=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
    const decl=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g);
    const span=4*acos(cos(90.833*rad)/(cos(lat*rad)*cos(decl))-tan(lat*rad)*tan(decl))/rad;
    if(!Number.isFinite(span))return null;
    const noon=720-4*lon-equation-date.getTimezoneOffset();
    return [Math.round(noon-span),Math.round(noon+span)];
  }
  function daylight(now){
    const ip=locationChoice==='ip',coords=ip?approximate?.coords:cities[locationChoice];
    const sun=coords&&sunTimes(now,coords);
    const clock=value=>[Math.floor(value/60),value%60].map(n=>String(n).padStart(2,'0')).join(':');
    autoButton.setAttribute('aria-pressed',String(autoLight));
    city.disabled=!autoLight;
    extra.querySelector('[data-location-note]').textContent=autoLight&&ip?'FreeIPAPI 会收到你的 IP，仅用来估算城市。':'';
    const info=extra.querySelector('[data-sun-times]');
    const minute=now.getHours()*60+now.getMinutes();
    const [rise,set]=sun||[330,1140];
    const sinceRise=(minute-rise+1440*2)%1440;
    const time=sun?(sinceRise>=1395||sinceRise<75?'morning':sinceRise<set-rise-60?'day':sinceRise<set-rise+45?'evening':'night')
      :minute<300?'night':minute<600?'morning':minute<1020?'day':minute<1200?'evening':'night';
    info.textContent=!autoLight?'自动昼夜已关闭。':mode==='off'?'季节已关闭，昼夜与节日效果暂停。':
      sun?(ip?approximate.name:locationChoice)+' · 日出 '+clock((rise+2880)%1440)+' · 日落 '+clock((set+2880)%1440)+'（设备时间）':
      (ip?(locating?'正在估算城市，':'城市暂不可用，'):'')+'使用设备时间 · '+times[time];
    if(autoLight&&!seasonalDefault&&(weather.light||afternoon)&&mode!=='off')info.textContent+=' 手动场景优先。';
    return time;
  }
  const festive=document.createElement('div');festive.className='sky-festival';festive.setAttribute('aria-hidden','true');
  document.body.append(festive);
  function festivalOn(date){
    const solar={'1-1':['new-year','元旦'],'10-1':['national-day','国庆'],'12-25':['christmas','圣诞']};
    const lunar=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric',day:'numeric'}).formatToParts(date);
    const month=lunar.find(p=>p.type==='month')?.value,day=lunar.find(p=>p.type==='day')?.value;
    if(month==='1'&&day==='1')return ['spring-festival','春节'];
    if(month==='8'&&day==='15')return ['mid-autumn','中秋'];
    return solar[(date.getMonth()+1)+'-'+date.getDate()];
  }
  function festivalArt(id){
    if(festive.dataset.art===(id||''))return;
    festive.dataset.art=id||'';festive.replaceChildren();
    if(id==='spring-festival'){
      for(const side of ['left','right']){
        const burst=document.createElement('div');burst.className='sky-burst '+side;
        for(let i=0;i<18;i++){
          const spark=document.createElement('i');spark.style.transform='rotate('+i*20+'deg) translateY(-54px)';burst.append(spark);
        }
        festive.append(burst);
      }
    }else if(id==='christmas'){
      for(let i=0;i<28;i++){
        const snow=document.createElement('i');snow.style.left=(i*37%100)+'%';snow.style.top=(i*17%100)+'%';
        snow.style.animationDelay=-i*.73+'s';festive.append(snow);
      }
    }
  }

  // Generate independent, loopable textures locally. No audio starts before a gesture.
  let audioContext;
  const sounds=[];
  let afternoon=false;
  async function switchSound(sound,on){
    sound.button.setAttribute('aria-pressed',String(on));
    if(!on){
      if(sound.source){sound.source.stop();sound.source.disconnect();sound.gain.disconnect();sound.source=null;}
      return;
    }
    try{
      audioContext??=new AudioContext();
      await audioContext.resume();
      if(sound.source||sound.button.getAttribute('aria-pressed')!=='true')return;
      const ctx=audioContext,rate=ctx.sampleRate;
      const buffer=ctx.createBuffer(2,rate*12,rate);
      for(let channel=0;channel<2;channel++){
        const out=buffer.getChannelData(channel);
        let low=0,mid=0,pop=0,pitch=0;
        for(let i=0;i<out.length;i++){
          const t=i/rate,white=Math.random()*2-1;
          low+=.018*(white-low);mid+=.15*(white-mid);
          if(Math.random()<sound.hits/rate){pop=Math.random();pitch=900+Math.random()*2400;}
          pop*=sound.kind==='fire'?.992:.997;
          const wave=Math.sin(Math.PI*t/3);
          switch(sound.kind){
            case 'rain':out[i]=.21*white+.45*mid+pop*.12*Math.sin(t*pitch*6.28);break;
            case 'sea':out[i]=(low*2+mid*.55+white*.08)*(.6+.37*wave);break;
            case 'wind':out[i]=low*(1.6+.7*Math.sin(Math.PI*t/6)+.25*wave);break;
            case 'fire':out[i]=low*.92+pop*white*.8+mid*.12;break;
          }
        }
      }
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;source.loop=true;gain.gain.value=sound.slider.valueAsNumber*.48;
      source.connect(gain).connect(ctx.destination);source.start();
      sound.source=source;sound.gain=gain;
    }catch{sound.button.setAttribute('aria-pressed','false');feedback.textContent='环境音无法开启，请检查浏览器的声音权限。';}
  }
  for(const [kind,name,hits] of [['rain','雨声',120],['sea','海浪',0],['wind','风声',0],['fire','篝火',10]]){
    const button=document.createElement('button'),slider=document.createElement('input');
    button.type='button';button.textContent=name;button.setAttribute('aria-pressed','false');
    slider.type='range';slider.min=0;slider.max=1;slider.step=.01;slider.value=.36;slider.setAttribute('aria-label',name+'音量');
    const sound={kind,button,slider,hits};
    button.onclick=()=>switchSound(sound,button.getAttribute('aria-pressed')!=='true');
    slider.oninput=()=>sound.gain?.gain.setTargetAtTime(slider.valueAsNumber*.48,audioContext.currentTime,.02);
    sounds.push(sound);extra.querySelector('.sound-mix').append(button,slider);
  }
  function silence(){for(const sound of sounds)switchSound(sound,false);}
  window.FlyfishAmbience=sounds.map(sound=>({
    name:sound.button.textContent,
    get enabled(){return sound.button.getAttribute('aria-pressed')==='true';},
    setEnabled:on=>switchSound(sound,on),
    get volume(){return sound.slider.value;},
    set volume(value){sound.slider.value=value;sound.slider.oninput();}
  }));
  extra.querySelector('[data-silence]').onclick=silence;
  document.addEventListener('flyfish:quiet',silence);
  window.addEventListener('pagehide',silence);
  extra.querySelectorAll('.sky-pairs button').forEach((button,i)=>button.onclick=()=>{
    mode='summer';weather=i?{...defaults,sky:1,wind:1}:{...defaults,sky:2,rain:'rain',light:1};
    save('preset',!!i);silence();switchSound(sounds[i],true);
    feedback.textContent='已切换到「'+button.textContent+'」';
    document.dispatchEvent(new CustomEvent('flyfish:music-scene',{detail:{id:i?'18530890597':'18530770239',status:text=>feedback.textContent=text}}));
  });

  function save(field,dayScene=false){
    afternoon=dayScene;
    const wasDefault=seasonalDefault;
    seasonalDefault=false;
    try{
      if(field==='season'||field==='preset')localStorage.setItem(key,mode);
      if(wasDefault||field!=='season'){
        localStorage.setItem(weatherKey,weatherTokens());
      }
    }catch{} // Private browsing may only allow in-memory preferences.
    update();
  }
  const choices=[];
  function addChoice(field,value,name){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=name;
    if(field==='season')button.dataset.seasonalMode=value;
    else if(field==='rain')button.dataset.weatherMode=value;
    else button.dataset.weatherOption=value;
    button.addEventListener('click',()=>{
      if(field==='season'){mode=value;if(mode==='off')silence();locate();}
      else weather[field]=value;
      save(field);
    });
    panel.querySelector('[data-field="'+field+'"]').append(button);
    choices.push({field,value,button});
  }
  for(const id of ['off','auto','spring','summer','autumn','winter'])addChoice('season',id,labels[id]);
  for(const [id,name] of Object.entries(rainLabels))addChoice('rain',id,name);
  for(const [field,names] of Object.entries(options))names.forEach((name,i)=>addChoice(field,i,name));
  for(const field of ['lightning','rainbow']){
    const button=panel.querySelector('[data-weather-'+field+']');
    button.addEventListener('click',()=>{weather[field]=!weather[field];save(field);});
    choices.push({field,value:true,button});
  }
  const presets=recommendations.map(({name,tone,season,...settings})=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.weatherPreset=name;
    button.textContent=name;
    button.style.backgroundImage=`linear-gradient(transparent 5%,#06152dbd 75%,#06152de0),${tone},url("${tree(season)}")`;
    button.addEventListener('click',()=>{
      const wasOff=mode==='off';mode=season;
      if(wasOff)locate();
      weather={...defaults,...settings};
      save('preset');
    });
    panel.querySelector('[data-field=preset]').append(button);
    return {button,season,settings:{...defaults,...settings}};
  });

  let renderedRain='',strikeTimer=0,strikeAnimation,lastStrike=-Infinity,scheduledRain;
  const between=(min,max)=>min+Math.random()*(max-min);
  function buildRain(style){
    for(const [side,edge] of [...rainField.children].entries()){
      const water=document.createElement('div');
      water.className='weather-water';
      for(let index=0;index<style.hits;index++){
        const hit=document.createElement('i');
        hit.className='weather-landing';
        const duration=style.hitDuration+between(0,1.55);
        const x=19+index*62/(style.hits-1)+between(-4,4);
        hit.style.cssText=`--landing-x:${x}%;--landing-y:${between(44,72)}%;--cycle:${duration}s;--start:${-duration*(index+between(.3,.85))/style.hits}s;--ring-size:${between(...style.rippleSize)}px`;
        if(style.splash){
          const splash=document.createElement('span');
          splash.className='weather-splash';
          hit.append(splash);
        }
        water.append(hit);
      }
      edge.replaceChildren(water);
      for(let index=0;index<style.count;index++){
        const near=index%4===2||index%4===3;
        const drop=document.createElement('span');
        const duration=between(...(near?style.nearDuration:style.fallDuration));
        const length=between(...(near?style.nearLength:style.dropLength));
        // Interleave the two sets across the sky, even with fewer drops on mobile.
        const lane=((index*5)%style.count+(side+between(.1,.9))/2)/style.count;
        const lean=(between(...style.lean)+[0,1.5,4.5][weather.wind])*(near?1:.8);
        drop.className='weather-drop';
        drop.dataset.depth=near?'near':'far';
        drop.style.cssText=`--lane:${lane};--fall:${duration}s;--phase:${between(-duration,0)}s;--length:${length}px;--lean:${lean}deg;--strength:${near?between(.43,.72):between(.23,.45)}`;
        edge.append(drop);
      }
    }
  }

  function paintGlow(x,y,rx,ry,color,c){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }

  const strikeIntervals={off:[7400,11500],rain:[5900,9400],heavy:[4200,6900]};
  function scheduleStrike(){
    const delay=Number.isFinite(lastStrike)?lastStrike+between(...strikeIntervals[weather.rain])-performance.now():1250;
    clearTimeout(strikeTimer);
    strikeTimer=setTimeout(showStrike,Math.max(1250,delay));
    scheduledRain=weather.rain;
  }

  // Subdivide a fresh channel for each flash. Forks start on the parent channel.
  function lightningChannels(x,y,endX,endY,span){
    const channels=[];
    function split(a,b,depth,out){
      if(!depth){out.push(b);return;}
      const dx=b[0]-a[0],dy=b[1]-a[1],bend=between(-.23,.23),along=between(.4,.6);
      const mid=[a[0]+dx*along-dy*bend,a[1]+dy*along+dx*bend];
      split(a,mid,depth-1,out);
      split(mid,b,depth-1,out);
    }
    function branch(a,b,level){
      const points=[a];
      split(a,b,7-2*level,points);
      channels.push({points,a,b,level});
      const count=[7,2,0][level];
      for(let i=0;i<count;i++){
        const from=points[Math.floor((points.length-1)*(.09+.77*(i+Math.random())/count))];
        const len=span*(level?between(.035,.09):between(.10,.28));
        const side=level?Math.sign(b[0]-a[0]):i%2?1:-1;
        branch(from,[from[0]+len*side*between(.42,1),Math.min(endY,from[1]+len*between(.2,1.1))],level+1);
      }
    }
    branch([x,y],[endX,endY],0);
    return channels;
  }
  function showStrike(){
    strikeTimer=0;
    if(weatherMotion.hidden||!weather.lightning)return;
    const ctx=strikeCanvas.getContext('2d');
    if(!ctx)return;
    const w=weatherMotion.clientWidth||innerWidth,h=weatherMotion.clientHeight||innerHeight;
    const span=Math.min(w,h),hero=document.querySelector('.home-intro')?.getBoundingClientRect();
    const openSky=hero&&hero.bottom>h*.45;
    const margin=document.querySelector('[data-page-content]')?.getBoundingClientRect().left||w*.12;
    const side=Math.random()<.5;
    const x=openSky?w*between(.56,.84):side?margin*.6:w-margin*.6;
    const y=h*between(.014,.09),endY=h*between(.60,.73);
    const endX=openSky?x+(x>w*.72?-1:1)*span*between(.12,.29):x+(side?-1:1)*margin*.23;
    const scale=Math.min(1.22,Math.max(.69,span/660));
    const density=Math.min(window.devicePixelRatio||1,2);
    strikeCanvas.width=Math.round(w*density);
    strikeCanvas.height=Math.round(h*density);
    ctx.setTransform(density,0,0,density,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.lineCap=ctx.lineJoin='round';
    paintGlow(x,y,span*.59,h*.36,'#829cff87',ctx);
    paintGlow(x,y,span*.30,h*.16,'#d0deffa6',ctx);
    for(let i=0;i<9;i++){
      paintGlow(x+span*between(-.26,.26),y+h*between(-.06,.06),span*between(.08,.22),h*between(.048,.098),'#cacfff3a',ctx);
    }
    paintGlow(endX,endY,span*.14,h*.066,'#bacaff62',ctx);
    for(const {points,a,b,level} of lightningChannels(x,y,endX,endY,span)){
      const width=scale*[1.8,1,.72][level];
      ctx.globalAlpha=[1,.78,.54][level];
      ctx.beginPath();ctx.moveTo(...a);
      for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
      if(level<2){
        const aura=ctx.createLinearGradient(...a,...b);
        aura.addColorStop(0,'#a9beff00');aura.addColorStop(.16,'#a6bfff85');
        aura.addColorStop(.65,'#92afff80');aura.addColorStop(1,'#a9beff00');
        ctx.strokeStyle=aura;ctx.lineWidth=width*(level?1.9:2.35);
        ctx.shadowColor='#91afff';ctx.shadowBlur=level?4:10;ctx.stroke();
      }
      const core=ctx.createLinearGradient(...a,...b);
      core.addColorStop(0,level?'#eaf4ff':'#d7e1ff00');
      core.addColorStop(.14,'#ffffff');core.addColorStop(.7,level?'#d8e6ff72':'#f4faff');
      core.addColorStop(1,'#c3d8ff00');
      ctx.lineWidth=width;ctx.strokeStyle=core;
      ctx.shadowColor='#a4baff';ctx.shadowBlur=level?0:5;ctx.stroke();ctx.shadowBlur=0;
    }
    ctx.globalAlpha=1;
    paintGlow(x,y,span*.105,h*.08,'#e7edffbe',ctx);
    strikeAnimation?.cancel();
    strikeAnimation=strike.animate([{opacity:0},{offset:.13,opacity:1},{offset:.26,opacity:.51},{offset:.53,opacity:.1},{opacity:0}],{duration:1120});
    lastStrike=performance.now();
    scheduleStrike();
  }

  function createSky(){
    const ctx=skyCanvas.getContext('2d');
    let w=0,h=0,t=0,drift=0,season,night,bow=null;
    let animation=0,last=0,previousLight=0;
    const unit=n=>Math.max(0,Math.min(1,n));
    let seed=7891;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    const points=Array.from({length:650},()=>({x:random(),y:random(),z:random(),a:random()*6.28}));
    const wrap=(x,max)=>(x%max+max)%max;
    const glow=(x,y,rx,ry,color,c=ctx)=>paintGlow(x,y,rx,ry,color,c);
    function aurora(){
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(let j=0;j<2;j++){
        for(let x=0;x<w;x+=2){
          const u=x/w,v=u*8+t*.095+j*1.9;
          const y=h*(.265+j*.089+.091*Math.sin(v)+.042*Math.sin(1.93*v+t*.14)+.014*Math.cos(4.2*v));
          const L=h*(.26+.06*Math.cos(v*3)+.038*Math.sin(u*205+9*Math.cos(u*49)+t*.38)**2);
          const amp=Math.sin(Math.PI*u)**.72*(.61+.14*Math.cos(v*3.2)+.07*Math.sin(u*910+7*Math.sin(v*3)+t*.35)+.035*Math.sin(u*1510));
          const g=ctx.createLinearGradient(0,y-L,0,y+L*.22);
          g.addColorStop(0,'transparent');g.addColorStop(.36,j?'#665ef031':'#9865f04a');
          g.addColorStop(.69,j?'#4a95ef72':'#25dbb282');g.addColorStop(.8,j?'#75e3fb99':'#61ffcee3');
          g.addColorStop(.85,j?'#4094fa59':'#28dfaf96');g.addColorStop(1,'transparent');
          ctx.globalAlpha=amp*(j?.72:1);ctx.fillStyle=g;ctx.fillRect(x,y-L,2,L*1.22)
        }
      }
      ctx.restore()
    }
    // Only rebuild the sky masks when the background or its cover crop changes.
    function makeBow(){
      const layer=document.createElement('canvas');
      layer.width=w;layer.height=h;
      const c=layer.getContext('2d');
      const radius=Math.min(w*.62,h*.62);
      const cx=w*.94-radius*.92,cy=Math.min(h*.28+radius,h*.76+radius*.35);
      const g=c.createRadialGradient(cx,cy,0,cx,cy,radius*1.32);
      // Diffuse light inside the primary, a darker gap, then a much fainter reversed spectrum.
      for(const [r,color] of [
        [0,'#fff1c000'],[.80,'#fff7ca0c'],[.925,'#f5faff32'],[.944,'#dcc3ff48'],
        [.956,'#ae94ff68'],[.967,'#62adff81'],[.978,'#66e4d178'],[.989,'#b7ee927b'],
        [1,'#ffe98c9c'],[1.012,'#ffaf70a6'],[1.023,'#ff827991'],[1.036,'#ff9d892f'],
        [1.05,'#50487710'],[1.12,'#373e5814'],[1.153,'#58435d0b'],[1.175,'#ff96802c'],
        [1.194,'#ffe49933'],[1.212,'#80efc92b'],[1.23,'#9abbff29'],[1.25,'#c8a1ff19'],[1.28,'#c8a1ff00']
      ])g.addColorStop(r/1.32,color);
      const img=backdrop;
      if(season&&img.complete&&img.naturalWidth){
        c.drawImage(img,...panorama());
        const mask=c.getImageData(0,0,w,h),data=mask.data;
        for(let k=0;k<data.length;k+=4){
          const r=data[k],b=data[k+2];
          const sky=unit((b-r+3)/48)*unit((b-120)/100);
          data[k+3]=255*(.09+.91*Math.max(sky,.68*unit((b-202)/48)));
        }
        c.putImageData(mask,0,0);
        c.globalCompositeOperation='source-in';
      }
      c.fillStyle=g;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='destination-in';
      const fade=c.createLinearGradient(0,0,0,Math.min(cy,h*.8));
      for(const [at,alpha] of [[0,0],[.22,.7],[.48,1],[.68,.95],[.85,.46],[1,0]])
        fade.addColorStop(at,'rgba(0,0,0,'+alpha+')');
      c.fillStyle=fade;c.fillRect(0,0,w,h);
      return layer
    }
    const backdrop=new Image();
    backdrop.onload=()=>{bow=skyMask=solarDisk=twilight=null;draw()};
    function drawBow(){
      if(!bow)bow=makeBow();
      ctx.save();
      ctx.globalAlpha=(night?.68:1)*(.95+.05*Math.cos(t*.48));
      ctx.drawImage(bow,0,0);
      ctx.restore()
    }
    function panorama(){
      const img=backdrop;
      if(!season||!img.complete||!img.naturalWidth)return null;
      const scale=Math.max(w/img.width,h/img.height),dw=img.width*scale,dh=img.height*scale;
      return [(w-dw)*(innerWidth<=850?.26:.5),(h-dh)/2,dw,dh]
    }
    let twilight=null,skyMask=null,solarDisk=null,meteorStart=0;
    function skyCutout(){
      if(skyMask)return skyMask;
      const layer=document.createElement('canvas'),c=layer.getContext('2d');
      layer.width=w;layer.height=h;
      const crop=panorama();
      if(crop){
        c.drawImage(backdrop,...crop);
        const mask=c.getImageData(0,0,w,h),p=mask.data;
        for(let k=0;k<p.length;k+=4){
          const red=p[k],blue=p[k+2];
          const clear=unit((blue-red+8)/55)*unit((blue-135)/85);
          const cloud=unit((blue-203)/45);
          p[k+3]=255*Math.max(clear,cloud)
        }
        c.putImageData(mask,0,0)
      }else c.fillRect(0,0,w,h);
      solarDisk=null;skyMask=layer;
      return layer
    }
    // A small noise field gives the high clouds tapered edges. It is cached with the sky.
    function wisps(c,horizon,dusk){
      const veil=document.createElement('canvas');
      veil.width=512;veil.height=180;
      const v=veil.getContext('2d'),pixels=v.createImageData(512,180);
      function noise(u,v){
        const a=Math.floor(u),b=Math.floor(v);
        const x=u-a,y=v-b,i=wrap(a+b*67,points.length);
        const row=j=>points[j%points.length].x*(1-x)+points[(j+1)%points.length].x*x;
        return row(i)*(1-y)+row(i+67)*y
      }
      for(let j=0;j<180;j++)for(let i=0;i<512;i++){
        const u=i/512,v=j/180;
        const k=v+.055*Math.sin(u*5)+.025*noise(u*6,v*8);
        const value=.48*noise(4*u,24*k)+.27*noise(11*u,53*k)+.16*noise(28*u,99*k)+.09*noise(68*u,170*k);
        const alpha=unit((value-.48)*3.9)*Math.sin(v*Math.PI)**2;
        const off=(j*512+i)*4;
        pixels.data[off]=255;pixels.data[off+1]=dusk?164:225;pixels.data[off+2]=dusk?152:233;
        pixels.data[off+3]=alpha*(dusk?125:96)
      }
      v.putImageData(pixels,0,0);
      c.drawImage(veil,0,horizon*.13,w,horizon*.88)
    }
    function paintTwilight(){
      const dusk=weather.light===5;
      const layer=document.createElement('canvas'),c=layer.getContext('2d');
      layer.width=w;layer.height=h;
      const x=w*(dusk?.82:w<580?.59:.44);
      const crop=panorama();
      let horizon=h*.76;
      if(crop){
        const [left,top,width,height]=crop;
        const u=unit((x-left)/width);
        const ridges=[
          [.64,.64,.68,.72,.76,.78,.79,.80,.78],
          [.71,.75,.74,.75,.78,.79,.82,.85,.83],
          [.72,.73,.75,.78,.78,.78,.80,.81,.82],
          [.73,.75,.75,.75,.76,.75,.74,.72,.70]
        ][['spring','summer','autumn','winter'].indexOf(season)];
        const i=Math.min(7,Math.floor(u*8));
        horizon=top+height*(ridges[i]+(ridges[i+1]-ridges[i])*(u*8-i))
      }
      const r=Math.max(7,Math.min(26,h*.026,w*.032));
      const y=Math.min(horizon-r*(dusk?1.15:1.9),h*(w<650&&h<490?.655:.755));
      const g=c.createLinearGradient(0,0,0,horizon);
      const palette=dusk?
        [[0,'#302e6db0'],[.35,'#705899bc'],[.61,'#b6659ac7'],[.8,'#f27887e0'],[.96,'#ff9c8fd4'],[1,'#ffa69568']]:
        [[0,'#669fdb6b'],[.38,'#a5bce198'],[.62,'#dcc6e5aa'],[.82,'#ffb6c6c2'],[1,'#ffd6bf78']];
      for(const [p,color] of palette)g.addColorStop(p,color);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      wisps(c,horizon,dusk);
      function bloom(rx,ry,color){
        c.save();c.translate(x,y);c.scale(rx,ry);
        const grad=c.createRadialGradient(0,0,0,0,0,1);
        grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+'00');
        c.fillStyle=grad;c.fillRect(-1,-1,2,2);c.restore()
      }
      bloom(w*.46,h*.25,dusk?'#ff625c9e':'#ffc6afb8');
      bloom(r*8,r*4,dusk?'#ff9975be':'#fff2ccce');
      bloom(r*3.8,r*3.6,dusk?'#ffbb7cab':'#fff1cebb');
      c.globalCompositeOperation='destination-in';c.drawImage(skyCutout(),0,0);
      c.globalCompositeOperation='source-over';
      const fade=c.createLinearGradient(0,horizon-.03*h,0,horizon+.04*h);
      fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000');
      c.globalCompositeOperation='destination-out';c.fillStyle=fade;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='source-over';
      bloom(r*5,r*1.6,dusk?'#ff997683':'#ffefe290');
      const disk=c.createLinearGradient(0,y-r,0,y+r);
      disk.addColorStop(0,dusk?'#fff9da':'#fffef7');disk.addColorStop(1,dusk?'#ffcca3':'#fff2cf');
      c.fillStyle=disk;c.shadowBlur=r*.85;c.shadowColor=dusk?'#ffaf80':'#fff2c1';
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
      return layer
    }
    function meteorShower(){
      // Stagger the trails, with only one bright head at a time. Keep the tail on the line of travel.
      const elapsed=t-meteorStart;
      const spacing=4.5,index=Math.floor(elapsed/spacing);
      for(let n=index-1;n<=index;n++){
        if(n<0)continue;
        const age=elapsed-n*spacing;
        const p=points[(n*17+3)%points.length],flight=3.45+p.z*.45;
        if(age>flight+1.55)continue;
        const low=season==='summer'||season==='autumn',compact=w<650&&h<490;
        const x0=w*(.90+.085*p.x);
        const y0=h*((low?.34:season?.22:.08)+.13*p.y);
        const dx=-Math.min(w*(compact?.45:.40+.12*p.z),h*.78);
        const dy=Math.min(h*(compact?.63:.70)-y0,-dx*(.44+.09*p.x));
        const progress=unit(age/flight),tail=unit((age-2.4)/flight);
        const x=x0+dx*progress,y=y0+dy*progress,X=x0+dx*tail,Y=y0+dy*tail;
        const alpha=unit(age/.58)*unit((flight+1.55-age)/1.85);
        const size=Math.min(1.25,Math.max(.86,h/690));
        ctx.save();ctx.globalAlpha=alpha;
        ctx.shadowBlur=7*size;ctx.shadowColor='#78bcff';
        const angle=Math.atan2(Y-y,X-x),length=Math.hypot(Y-y,X-x);
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        const streak=ctx.createLinearGradient(0,0,length,0);
        streak.addColorStop(0,'#faffff');streak.addColorStop(.18,'#cdeaffef');
        streak.addColorStop(.58,'#9ec9ff95');streak.addColorStop(1,'#91b9fb00');
        ctx.fillStyle=streak;ctx.beginPath();ctx.moveTo(0,-1.25*size);
        ctx.lineTo(length,-.3);ctx.lineTo(length,.3);ctx.lineTo(0,1.25*size);
        ctx.fill();ctx.restore();
        ctx.shadowBlur=0;ctx.globalAlpha=alpha*unit((flight-age)/.7);
        glow(x,y,12*size,12*size,'#9bddff97');glow(x,y,4*size,4*size,'#ffffff');
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,1.55*size,0,Math.PI*2);ctx.fill();
        ctx.restore()
      }
    }
    function sunlight(){
      const mask=skyCutout();
      if(!solarDisk){
        // Find a clear gap near the preferred position using a small copy of the sky mask.
        const layer=document.createElement('canvas'),c=layer.getContext('2d');
        layer.width=64;layer.height=48;
        c.imageSmoothingQuality='high';
        c.drawImage(mask,0,0,64,48);
        const pixels=c.getImageData(0,0,64,48).data;
        const idealX=.78,idealY=season==='winter'||!season?.27:season==='summer'?.52:.43;
        let best=-Infinity,x=0,y=0;
        for(let j=9;j<29;j++)for(let i=1;i<63;i++){
          const u=(i+.5)/64,v=(j+.5)/48;
          if(u<.55||u>.94)continue;
          let clear=0;
          for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
            clear+=pixels[4*((j+dy)*64+i+dx)+3];
          const score=clear/(9*255)-3*((u-idealX)**2+(v-idealY)**2);
          if(score>best){best=score;x=u*w;y=v*h}
        }
        const halo=Math.ceil(Math.min(w,h)*.162);
        layer.width=layer.height=2*halo;
        const light=c.createRadialGradient(halo,halo,0,halo,halo,halo);
        for(const [at,color] of [[0,'#fffdf5fa'],[.092,'#fffdf4f5'],[.115,'#fff8deaf'],
          [.17,'#fff4d96b'],[.32,'#fff0d439'],[.63,'#fff8ed12'],[1,'#fff8ed00']])
          light.addColorStop(at,color);
        c.fillStyle=light;c.fillRect(0,0,2*halo,2*halo);
        c.globalCompositeOperation='destination-in';
        c.drawImage(mask,halo-x,halo-y);
        solarDisk={layer,left:x-halo,top:y-halo}
      }
      ctx.save();
      ctx.globalAlpha=(weather.rain==='heavy'?.28:weather.rain!=='off'?.65:1)*[1,.85,.46][weather.fog];
      ctx.drawImage(solarDisk.layer,solarDisk.left,solarDisk.top);
      ctx.restore()
    }
    // Composite mist as a single layer so overlapping banks never turn opaque.
    const mist=document.createElement('canvas'),fogContext=mist.getContext('2d');
    mist.width=400;mist.height=200;
    function drawMist(){
      const thin=weather.fog===1;
      fogContext.clearRect(0,0,400,200);
      for(let i=0;i<24;i++){
        const p=points[i];
        const x=wrap(p.x*640+drift*170/w+Math.sin(t*.13+p.a)*14,640)-120;
        const y=thin?121+43*p.y:78+94*p.y;
        glow(x,y,119,thin?11+15*p.z:20+30*p.z,thin?'#dceafb97':'#dceafbbd',fogContext)
      }
      ctx.save();ctx.globalAlpha=thin?.25:.61;
      ctx.drawImage(mist,0,0,w,h);ctx.restore()
    }
    function skyEffects(){
      if(night){
        for(const {x,y,z,a} of points){
          if(y>.72||(weather.light===2&&z<.58))continue;
          ctx.globalAlpha=(.54+.36*Math.sin(a+t*.6))*(1-y);
          ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(w*x,h*y,.32+z**4*1.18,0,Math.PI*2);ctx.fill();
          if(z>.96)glow(w*x,h*y,5,5,'#bce3ffb0')
        }
        ctx.globalAlpha=1;
        if(weather.light===2){
          ctx.save();ctx.globalCompositeOperation='destination-in';
          ctx.drawImage(skyCutout(),0,0);ctx.restore();
          meteorShower()
        }
        if(weather.light===3)aurora()
      }
      if(weather.light>=4){
        if(!twilight)twilight=paintTwilight();
        ctx.save();ctx.globalAlpha=weather.rain==='heavy'?.58:weather.sky===2?.83:1;
        ctx.drawImage(twilight,0,0);ctx.restore()
      }else if(weather.sky===1&&!night) sunlight();
      if(weather.sky===2){
        for(let i=0;i<(w<720?13:30);i++){
          const p=points[i];glow(wrap(p.x*(w+440)+drift*.3,w+440)-220,h*p.y*.34,w*(.12+p.z*.21),h*(.055+p.x*.094),night?'#7994af49':'#edf5ff36')
        }
      }
      if(weather.rainbow)drawBow();
      if(weather.fog)drawMist();
    }

    function draw(){
      if(skyCanvas.hidden||pageHidden||document.hidden)return;
      ctx.clearRect(0,0,w,h);
      skyEffects();
    }
    function animate(now){
      animation=requestAnimationFrame(animate);
      if(now-last<40)return;
      const dt=Math.min(.1,(now-last)/1000);
      last=now;t+=dt;
      drift+=dt*[8+18*Math.sin(t*.31),24,-85-25*Math.sin(t*.9)][weather.wind];
      draw();
    }
    return function sync(paused){
      if(animation)cancelAnimationFrame(animation);
      animation=0;
      if(skyCanvas.hidden){
        bow=skyMask=twilight=solarDisk=null;
        skyCanvas.width=skyCanvas.height=0;
        previousLight=0;
        return;
      }
      const nextSeason=root.dataset.atmosphereSeason;
      const scale=Math.min(1,1440/innerWidth,1080/innerHeight);
      const width=Math.round(innerWidth*scale),height=Math.round(innerHeight*scale);
      if(width!==skyCanvas.width||height!==skyCanvas.height||nextSeason!==season){
        w=skyCanvas.width=width;
        h=skyCanvas.height=height;
        bow=skyMask=twilight=solarDisk=null;
        if(nextSeason&&season!==nextSeason)backdrop.src=tree(nextSeason);
        season=nextSeason;
      }
      night=(weather.light>=1&&weather.light<=3)||root.dataset.skyCycle==='night';
      if(previousLight!==weather.light)twilight=null;
      if(weather.light===2&&(previousLight!==2||paused))meteorStart=t-(paused?1.85:.3);
      previousLight=weather.light;
      draw();
      if(!paused&&(night||weather.sky===2||weather.fog)){
        last=performance.now();
        animation=requestAnimationFrame(animate);
      }
    };
  }

  let syncSky;
  function syncEffects(){
    const quiet=pageHidden||document.hidden||document.body.dataset.view==='study'||reduced?.matches||root.dataset.effects==='light'||root.dataset.opening||document.querySelector('dialog[open]');
    const post=!pageHidden&&document.body.dataset.view==='post';
    festive.classList.toggle('is-static',!!quiet||post);
    skyCanvas.hidden=!(weather.sky||weather.fog||weather.rainbow||weather.light);
    if(skyCanvas.hidden)delete root.dataset.atmosphereSky;
    else{
      root.dataset.atmosphereSky=['','night','night','night','dawn','dusk'][weather.light]||['mist','sun','clouds'][weather.sky];
      syncSky??=createSky();
    }
    syncSky?.(quiet||post);
    layer.style.opacity=root.dataset.atmosphereSeason==='summer'&&(weather.rain==='heavy'||weather.light===2||weather.sky===1)?.34:1;
    weatherMotion.hidden=!!quiet||weatherLayer.hidden||post;
    rainField.hidden=weather.rain==='off';
    const rainSignature=weather.rain+weather.wind;
    if(!weatherMotion.hidden&&!rainField.hidden&&renderedRain!==rainSignature){
      buildRain(rainStyles[weather.rain]);
      renderedRain=rainSignature;
    }
    if(weatherMotion.hidden||!weather.lightning){
      clearTimeout(strikeTimer);
      strikeTimer=0;
      strikeAnimation?.cancel();
      strikeAnimation=null;
    }else if(!strikeTimer||scheduledRain!==weather.rain){
      scheduleStrike();
    }
    layer.hidden=!!quiet||post||mode==='off';
    layer.dataset.wind=weather.wind;
    gusts.hidden=!!quiet||post||weather.wind!==2||weather.rain!=='off';
    if(layer.hidden){stopWind();return;}
    const season=root.dataset.atmosphereSeason;
    const count=innerWidth<611?8:root.dataset.effects==='lively'?18:12,next=season+count;
    if(signature===next){if(!frame)frame=setTimeout(tickWind,250);return;}signature=next;layer.replaceChildren();layer.dataset.season=season;particles=[];wind.local=null;
    windGroups=[.55,.9,1.25].map((response,index)=>{const el=document.createElement('div');el.className='seasonal-wind-group';layer.append(el);return {el,offset:0,response,gustResponse:index===2?.55:0};});
    for(let i=0;i<count;i++){
      const particle=document.createElement('span'),track=document.createElement('span'),shape=document.createElement('i');track.className='seasonal-track';track.append(shape);particle.append(track);
      if(season==='winter'){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.3');svg.setAttribute('stroke-linecap','round');
        const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M3.6 10.6l4.1-1.1-1.1-4.1M20.4 13.4l-4.1 1.1 1.1 4.1M6.6 18.6l1.1-4.1-4.1-1.1M17.4 5.4l-1.1 4.1 4.1 1.1');svg.append(path);shape.append(svg);
      }
      if(season==='autumn'){
        // A small vector leaf keeps its silhouette and veins at every display density.
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 32');svg.setAttribute('focusable','false');
        const blade=document.createElementNS(svg.namespaceURI,'path');blade.setAttribute('class','leaf-blade');blade.setAttribute('d','M12 2C18 6 22 12 21 18C20 24 16 27 12 28C8 27 4 24 3 18C2 12 6 6 12 2Z');
        const veins=document.createElementNS(svg.namespaceURI,'path');veins.setAttribute('class','leaf-veins');veins.setAttribute('d','M12 7v23M12 16 7 12M12 20l6-5M12 24l-5-4');svg.append(blade,veins);shape.append(svg);particle.dataset.leafTone=['gold','amber','russet'][i%3];
      }
      const size=season==='summer'?3+Math.random()*2.5:season==='winter'?9+Math.random()*13:season==='autumn'?9+Math.random()*6:7+Math.random()*6;
      const duration=season==='summer'?20+Math.random()*16:season==='winter'?18+(22-size)*1.2+Math.random()*8:16+Math.random()*16;
      particle.style.cssText=`--x:${i%2?88+Math.random()*11:1+Math.random()*11}vw;--s:${size}px;--duration:${duration}s;--delay:${-Math.random()*duration}s;--drift:${Math.round((Math.random()-.5)*100)}px;--turn:${Math.round(Math.random()*300)}deg;--flutter:${4+Math.random()*4}s;--float-x:${12+Math.random()*24}px;--float-y:${15+Math.random()*65}vh;--float-rise:${20+Math.random()*35}px;--glow-duration:${3+Math.random()*4}s;--glow-delay:${-Math.random()*7}s`;
      if(season==='autumn'&&i%4===0)particle.classList.add('seasonal-twirl');
      const group=season==='winter'?Math.min(2,Math.floor((size-9)/13*3)):i%4===0?2:i%2;
      windGroups[group].el.append(particle);particles.push({el:particle,track});
    }
    if(!frame)frame=setTimeout(tickWind,250);
  }
  function update(){
    clearTimeout(timer);timer=0;
    const now=new Date(),month=now.getMonth();
    const currentSeason=month<=1||month===11?'winter':month<=4?'spring':month<=7?'summer':'autumn';
    const season=mode==='auto'?currentSeason:mode;
    // With no preferences, follow the first recommendation of the local season.
    const time=daylight(now);
    const first=presets.find(preset=>preset.season===currentSeason);
    if(seasonalDefault){
      weather={...first.settings};
      if(autoLight&&weather.light===4&&time!=='morning')weather.light=0;
    }
    for(const {button,field,value} of choices){
      button.setAttribute('aria-pressed',String((field==='season'?mode:weather[field])===value));
    }
    let activePreset='';
    for(const {button,season,settings} of presets){
      const match=seasonalDefault?button===first.button:season===mode&&Object.keys(defaults).every(field=>weather[field]===settings[field]);
      button.setAttribute('aria-pressed',String(match));
      if(match)activePreset=button.textContent;
    }
    weatherLayer.hidden=weather.rain==='off'&&!weather.lightning;
    const customWeather=Object.keys(defaults).some(field=>weather[field]!==defaults[field]);
    document.body.toggleAttribute('data-weather-scene',customWeather);
    if(weather.rain==='off')delete root.dataset.atmosphereWeather;
    else root.dataset.atmosphereWeather=weather.rain;
    root.toggleAttribute('data-atmosphere-lightning',weather.lightning);

    if(autoLight&&mode!=='off'&&(!weather.light||seasonalDefault))root.dataset.skyCycle=afternoon?'day':time;
    else delete root.dataset.skyCycle;
    const activeLabels=[];
    let description='';
    if(mode==='off'){
      delete root.dataset.atmosphereSeason;
      delete root.dataset.atmosphereTime;
      delete root.dataset.atmosphereFestival;
    }else{
      root.dataset.atmosphereSeason=season;
      if(autoLight)root.dataset.atmosphereTime=time;else delete root.dataset.atmosphereTime;
      const festival=festivalOn(now);
      if(festival)root.dataset.atmosphereFestival=festival[0];else delete root.dataset.atmosphereFestival;
      activeLabels.push(labels[season]);if(autoLight)activeLabels.push(times[time]);
      if(mode==='auto')description='按本地日期自动换季。';
      if(festival)description+=`今天有${festival[1]}的色彩点缀。`;
      if(!pageHidden&&!document.hidden){const next=new Date(now);next.setMinutes(autoLight?now.getMinutes()+1:60,0,0);timer=setTimeout(update,Math.max(1000,next-now));}
    }
    if(weather.rain!=='off')activeLabels.push(rainLabels[weather.rain]);
    if(weather.lightning)activeLabels.push('雷电');
    if(weather.rainbow)activeLabels.push('彩虹');
    for(const field of Object.keys(options))if(weather[field])activeLabels.push(options[field][weather[field]]);
    festivalArt(root.dataset.atmosphereFestival);
    const descriptionLabels=activeLabels.join(' · ');
    label.textContent='背景氛围 · '+(activePreset||(activeLabels.length>3?'自定义天气':descriptionLabels||'关'));
    summary.setAttribute('aria-label',label.textContent);
    syncEffects();
    if(activeLabels.length&&(reduced?.matches||root.dataset.effects==='light'))description='已减少动效，当前显示静态氛围。';
    else if((!weatherLayer.hidden||!skyCanvas.hidden)&&document.body.dataset.view==='post')description+='文章页使用静态天气背景。';
    note.textContent=description;
    note.hidden=!description;
  }
  window.addEventListener('storage',event=>{
    if(event.key!==key&&event.key!==weatherKey&&event.key!==null)return;
    if(event.key===null){
      mode='auto';
      seasonalDefault=true;
    }else{
      if(seasonalDefault)weather={...defaults};
      seasonalDefault=false;
      if(event.key===key)mode=valid(event.newValue);
      else weather=readWeather(event.newValue);
    }
    update();
  });
  document.addEventListener('visibilitychange',update);document.addEventListener('flyfish:effectschange',update);
  document.addEventListener('flyfish:page',()=>{details.open=false;update();});
  window.addEventListener('resize',syncEffects);window.addEventListener('pageshow',()=>{pageHidden=false;update();});window.addEventListener('pagehide',()=>{pageHidden=true;clearTimeout(timer);timer=0;syncEffects();});
  reduced?.addEventListener('change',update);
  new MutationObserver(syncEffects).observe(root,{attributes:true,attributeFilter:['data-opening','data-effects']});
  const dialogObserver=new MutationObserver(syncEffects);
  function observeDialogs(){dialogObserver.disconnect();document.querySelectorAll('dialog').forEach(dialog=>dialogObserver.observe(dialog,{attributes:true,attributeFilter:['open']}));}
  document.addEventListener('flyfish:page',observeDialogs);observeDialogs();
  window.FlyfishSeasonalAtmosphere=true;update();locate();
})();
