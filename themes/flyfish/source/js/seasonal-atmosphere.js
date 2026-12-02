(() => {
  'use strict';
  if(window.FlyfishSeasonalAtmosphere)return;
  const root=document.documentElement,key='flyfish-seasonal-atmosphere',weatherKey='flyfish-atmosphere-weather',footer=document.querySelector('.site-footer');
  if(!footer)return;
  const labels={auto:'跟随季节',spring:'春日花瓣',summer:'夏夜流萤',autumn:'秋日落叶',winter:'冬日飘雪',off:'关闭'},times={morning:'清晨',day:'白昼',evening:'黄昏',night:'夜晚'};
  const rainLabels={off:'无雨',rain:'细雨',heavy:'暴雨'};
  const rainStyles={
    rain:{count:16,dropLength:[4,9],nearLength:[8,15],fallDuration:[4.4,6.8],nearDuration:[3.2,5],drift:[-3.5,3.5],hits:2,hitDuration:5.8,rippleSize:[14,22],splash:false},
    heavy:{count:28,dropLength:[12,25],nearLength:[23,49],fallDuration:[1.65,2.8],nearDuration:[.92,1.72],drift:[-32,-10],hits:4,hitDuration:2.45,rippleSize:[23,37],splash:true}
  };
  const valid=value=>value==='on'?'auto':Object.hasOwn(labels,value)?value:'off';
  function readWeather(value){
    if(value==='thunder')return {rain:'rain',lightning:true};
    const [rain,lightning]=String(value??'').split('+');
    return Object.hasOwn(rainLabels,rain)?{rain,lightning:lightning==='lightning'}:{rain:'off',lightning:false};
  }
  let mode='off',weather=readWeather(null),timer=0,signature='',pageHidden=false,frame=0,lastFrame=0,windGroups=[],particles=[];
  try{mode=valid(localStorage.getItem(key));weather=readWeather(localStorage.getItem(weatherKey));}catch{}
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
    wind.speed=climate.speed*wind.strength+climate.gust*wind.gustStrength;
    // Read positions together before updating transforms to avoid repeated layout work.
    const localPositions=wind.local?particles.map(particle=>particle.track.getBoundingClientRect()):[];
    for(const group of windGroups){
      // A soft boundary keeps the motion in the page margins without a visible wrap.
      const edge=Math.max(0,1-Math.abs(group.offset)/150);
      const response=group.response*(1+group.gustResponse*wind.gustStrength);
      group.offset=Math.max(-150,Math.min(150,group.offset+wind.direction*wind.speed*response*dt*(Math.sign(wind.direction)===Math.sign(group.offset)?edge:1)));
      group.el.style.transform=`translate3d(${group.offset.toFixed(2)}px,0,0)`;
    }
    if(wind.local){
      particles.forEach((particle,index)=>{
        const rect=localPositions[index],distance=Math.hypot((rect.left-wind.local.x)*.7,rect.top-wind.local.y);
        const influence=Math.max(0,1-distance/climate.radius),push=wind.gustStrength*influence*influence;
        // Winter's breeze wavers gently; autumn gives leaves a more decisive lift.
        const waver=layer.dataset.season==='winter'?1+.18*Math.sin(wind.gustTime*Math.PI*2/wind.gustDuration):1;
        particle.el.style.transform=`translate3d(${(wind.local.direction*climate.push*push*waver).toFixed(2)}px,${(climate.lift*push).toFixed(2)}px,0)`;
      });
      if(!wind.gust){wind.local=null;}
    }
  }
  const controls=document.createElement('div');controls.className='seasonal-controls';
  controls.innerHTML=`<details class="seasonal-settings">
    <summary>背景氛围<span data-seasonal-label></span></summary>
    <div class="seasonal-panel">
      <p class="seasonal-panel-title" id="atmosphere-season-label">季节</p>
      <div class="atmosphere-options" role="group" aria-labelledby="atmosphere-season-label"></div>
      <p class="seasonal-panel-title" id="atmosphere-weather-label">天气</p>
      <div class="weather-settings" role="group" aria-labelledby="atmosphere-weather-label">
        <p class="weather-rain-label" id="atmosphere-rain-label">降雨</p>
        <div class="atmosphere-options" role="group" aria-labelledby="atmosphere-rain-label"></div>
        <button class="weather-lightning-toggle" type="button" aria-pressed="false" data-weather-lightning>雷电<span aria-hidden="true"></span></button>
      </div>
      <p data-seasonal-note hidden></p>
    </div>
  </details>`;
  footer.append(controls);const details=controls.querySelector('details'),label=controls.querySelector('[data-seasonal-label]'),note=controls.querySelector('[data-seasonal-note]');
  const [group,rainGroup]=controls.querySelectorAll('.atmosphere-options');
  const lightningToggle=controls.querySelector('[data-weather-lightning]');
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
  </div><div class="weather-strike"><canvas width="600" height="440"></canvas></div>`;
  const rainField=weatherMotion.querySelector('.weather-rain');
  const strike=weatherMotion.querySelector('.weather-strike');
  const strikeCanvas=strike.querySelector('canvas');
  weatherLayer.append(weatherMotion);
  document.body.append(layer,weatherLayer);
  for(const id of ['off','auto','spring','summer','autumn','winter']){const button=document.createElement('button');button.type='button';button.dataset.seasonalMode=id;button.textContent=labels[id];button.addEventListener('click',()=>{mode=id;try{localStorage.setItem(key,id);}catch{}update();});group.append(button);}
  function saveWeather(){
    try{localStorage.setItem(weatherKey,weather.rain+(weather.lightning?'+lightning':''));}catch{}
    update();
  }
  for(const [id,name] of Object.entries(rainLabels)){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.weatherMode=id;
    button.textContent=name;
    button.addEventListener('click',()=>{
      weather.rain=id;
      saveWeather();
    });
    rainGroup.append(button);
  }
  lightningToggle.addEventListener('click',()=>{
    weather.lightning=!weather.lightning;
    saveWeather();
  });

  let renderedRain='',strikeTimer=0,strikeAnimation,lastStrike=-Infinity,scheduledRain;
  const between=(min,max)=>min+Math.random()*(max-min);
  function buildRain(style){
    for(const edge of rainField.children){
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
        const drift=between(...style.drift)*(near?1:.56);
        drop.className='weather-drop';
        drop.dataset.depth=near?'near':'far';
        drop.style.cssText=`--lane:${between(5,95)}%;--fall:${duration}s;--phase:${between(-duration,0)}s;--length:${length}px;--slide:${drift}px;--lean:${-drift*.23}deg;--strength:${near?between(.48,.85):between(.23,.49)}`;
        edge.append(drop);
      }
    }
  }

  // Silhouettes borrow the branching forms of cloud and ground flashes in NSSL photographs.
  const bolts=[
    {name:'stepped',duration:460,strength:.92,channels:[
      [[229,8],[231,33],[221,45],[236,68],[229,89],[248,112],[243,129],[258,151],[256,165],[271,194]],
      [[236,68],[253,73],[259,92],[273,99],[279,112]],
      [[248,112],[224,124],[214,149],[192,164]],
      [[258,151],[274,152],[285,171]]
    ]},
    {name:'cloud-bridge',duration:510,strength:.82,channels:[
      [[291,29],[277,42],[270,37],[252,50],[238,44],[230,58],[218,56],[208,72],[192,69],[177,88]],
      [[270,37],[263,57],[248,75],[250,86],[235,105]],
      [[238,44],[237,32],[223,30],[216,22]],
      [[218,56],[211,65],[202,62],[188,74]]
    ]},
    {name:'descending-fork',duration:430,strength:.96,channels:[
      [[256,5],[268,27],[259,45],[273,65],[250,80],[252,101],[234,116],[242,135],[216,162],[212,192]],
      [[250,80],[267,92],[271,112],[287,123],[287,142]],
      [[234,116],[218,117],[211,132],[191,141],[177,167]],
      [[216,162],[227,171],[220,187]]
    ]},
    {name:'split-run',duration:490,strength:.90,channels:[
      [[206,10],[223,27],[219,45],[242,59],[235,76],[261,94],[254,111],[272,130],[270,156],[292,176]],
      [[235,76],[218,91],[220,104],[203,122],[208,143],[186,179]],
      [[218,91],[203,88],[196,95],[179,92],[165,106]],
      [[254,111],[279,112],[284,122],[299,125]]
    ]},
    {name:'anvil-web',duration:570,strength:.83,channels:[
      [[298,65],[282,60],[275,70],[258,63],[248,76],[235,74],[228,87],[211,78],[192,88],[179,81],[158,94]],
      [[282,60],[277,47],[263,46],[251,32],[236,35],[227,24]],
      [[258,63],[254,90],[240,103],[235,113],[222,110],[209,130]],
      [[228,87],[225,100],[212,101],[204,115],[191,119],[176,139]],
      [[235,74],[222,66],[211,64],[209,52],[189,48]],
      [[192,88],[181,99],[168,104],[155,116]]
    ]},
    {name:'twin-strike',duration:400,strength:.94,mainCount:2,channels:[
      [[244,13],[241,31],[251,41],[245,57],[259,65],[256,82],[270,100],[265,117],[280,135],[276,157],[288,181]],
      [[241,31],[226,46],[230,59],[212,73],[218,91],[209,109],[221,126],[213,145],[226,161],[222,183]],
      [[270,100],[279,105],[282,115],[295,119]],
      [[212,73],[198,80],[199,91],[185,99]]
    ]},
    {name:'diagonal-fan',duration:530,strength:.91,channels:[
      [[297,21],[285,38],[271,41],[266,54],[252,59],[245,79],[228,87],[231,101],[217,112],[219,130],[201,143],[196,164]],
      [[266,54],[264,72],[276,82],[273,94],[287,105],[290,124]],
      [[245,79],[235,73],[222,76],[212,64],[202,67],[194,57]],
      [[228,87],[211,91],[203,107],[188,110],[182,122],[165,128]],
      [[217,112],[226,123],[233,137],[248,142],[254,156]]
    ]},
    {name:'veiled-thread',duration:590,strength:.59,channels:[
      [[289,49],[280,44],[268,53],[260,50],[251,62],[241,59],[235,69],[224,66],[214,78],[203,75]],
      [[268,53],[266,66],[256,75],[258,89],[247,99]],
      [[241,59],[230,52],[224,57],[213,49]],
      [[235,69],[231,86],[220,93],[216,107],[201,113]]
    ]}
  ];
  const strikeIntervals={off:[7400,11500],rain:[5900,9400],heavy:[4200,6900]};
  let boltQueue=[],lastBolt;
  function nextBolt(){
    if(!boltQueue.length){
      boltQueue=bolts.slice();
      for(let index=boltQueue.length-1;index>0;index--){
        const other=Math.floor(Math.random()*(index+1));
        [boltQueue[index],boltQueue[other]]=[boltQueue[other],boltQueue[index]];
      }
      if(boltQueue.at(-1)===lastBolt){
        const end=boltQueue.length-1;
        [boltQueue[end],boltQueue[0]]=[boltQueue[0],boltQueue[end]];
      }
    }
    lastBolt=boltQueue.pop();
    return lastBolt;
  }

  function scheduleStrike(){
    const delay=Number.isFinite(lastStrike)?lastStrike+between(...strikeIntervals[weather.rain])-performance.now():1250;
    clearTimeout(strikeTimer);
    strikeTimer=setTimeout(showStrike,Math.max(1250,delay));
    scheduledRain=weather.rain;
  }
  function traceChannel(ctx,points,fray){
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(let index=1;index<points.length;index++){
      const [x,y]=points[index-1],[nextX,nextY]=points[index];
      const dx=nextX-x,dy=nextY-y,distance=Math.hypot(dx,dy);
      const segments=Math.ceil(distance/5.5);
      for(let segment=1;segment<segments;segment++){
        const t=segment/segments;
        const shift=between(-fray,fray);
        ctx.lineTo(x+dx*t-dy/distance*shift,y+dy*t+dx/distance*shift);
      }
      ctx.lineTo(nextX,nextY);
    }
  }

  function showStrike(){
    strikeTimer=0;
    if(weatherMotion.hidden||!weather.lightning)return;
    const ctx=strikeCanvas.getContext('2d');
    if(!ctx)return;
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,300,220);
    ctx.lineJoin='bevel';
    ctx.lineCap='round';
    const bolt=nextBolt();
    strike.dataset.side=strike.dataset.side==='right'?'left':'right';
    strike.dataset.shape=bolt.name;
    bolt.channels.forEach((points,index)=>{
      const isBranch=index>=(bolt.mainCount??1);
      traceChannel(ctx,points,isBranch?1.1:2.4);
      const glow=ctx.createLinearGradient(...points[0],...points.at(-1));
      glow.addColorStop(0,'#8398d800');
      glow.addColorStop(.28,isBranch?'#91a4e357':'#91a8e49c');
      glow.addColorStop(.67,isBranch?'#8797d139':'#8298d47c');
      glow.addColorStop(1,'#8398d800');
      ctx.strokeStyle=glow;
      ctx.lineWidth=isBranch?1.65:3.15;
      ctx.shadowColor='#8498e289';
      ctx.shadowBlur=isBranch?3:7;
      ctx.stroke();

      ctx.shadowBlur=0;
      const core=ctx.createLinearGradient(...points[0],...points.at(-1));
      core.addColorStop(0,isBranch?'#e9ebff9a':'#e9ebff10');
      core.addColorStop(.16,isBranch?'#e9ebffc8':'#f9f8ff');
      core.addColorStop(.41,isBranch?'#e8e9ff78':'#f0f2ffbb');
      core.addColorStop(.61,isBranch?'#e7e9ff46':'#fbfaff');
      core.addColorStop(.84,isBranch?'#e7e9ff22':'#edeeff9a');
      core.addColorStop(1,'#e7e9ff00');
      ctx.strokeStyle=core;
      ctx.lineWidth=isBranch?Math.max(.42,.88-index*.13):index===0?1.38:1.05;
      ctx.stroke();
    });
    strikeAnimation?.cancel();
    const envelope=[[0,0],[.08,1],[.16,.81],[.37,.36],[.68,.10],[1,0]];
    strikeAnimation=strike.animate(envelope.map(([offset,opacity])=>({offset,opacity:opacity*bolt.strength})),{duration:bolt.duration,easing:'linear'});
    lastStrike=performance.now();
    scheduleStrike();
  }
  function syncEffects(){
    const quiet=pageHidden||document.hidden||reduced?.matches||root.dataset.effects==='light'||root.dataset.opening||document.querySelector('dialog[open]');
    weatherMotion.hidden=!!quiet||weatherLayer.hidden||document.body.dataset.view==='post';
    rainField.hidden=weather.rain==='off';
    if(!weatherMotion.hidden&&!rainField.hidden&&renderedRain!==weather.rain){
      buildRain(rainStyles[weather.rain]);
      renderedRain=weather.rain;
    }
    if(weatherMotion.hidden||!weather.lightning){
      clearTimeout(strikeTimer);
      strikeTimer=0;
      strikeAnimation?.cancel();
      strikeAnimation=null;
    }else if(!strikeTimer||scheduledRain!==weather.rain){
      scheduleStrike();
    }
    layer.hidden=!!quiet||mode==='off';
    if(layer.hidden){stopWind();return;}
    const season=root.dataset.atmosphereSeason;
    const seasonalCount=innerWidth<611?8:root.dataset.effects==='lively'?18:12;
    const count=weather.rain==='heavy'?Math.ceil(seasonalCount*2/3):seasonalCount,next=season+count;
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
    group.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.seasonalMode===mode)));
    rainGroup.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.weatherMode===weather.rain)));
    lightningToggle.setAttribute('aria-pressed',String(weather.lightning));
    weatherLayer.hidden=weather.rain==='off'&&!weather.lightning;
    if(weather.rain==='off')delete root.dataset.atmosphereWeather;
    else root.dataset.atmosphereWeather=weather.rain;
    root.toggleAttribute('data-atmosphere-lightning',weather.lightning);

    const activeLabels=[];
    let description='';
    if(mode==='off'){
      delete root.dataset.atmosphereSeason;
      delete root.dataset.atmosphereTime;
      delete root.dataset.atmosphereFestival;
    }else{
      const now=new Date(),month=now.getMonth(),hour=now.getHours(),season=mode==='auto'?(month<=1||month===11?'winter':month<=4?'spring':month<=7?'summer':'autumn'):mode;
      const time=hour>=5&&hour<10?'morning':hour>=10&&hour<17?'day':hour>=17&&hour<20?'evening':'night';
      root.dataset.atmosphereSeason=season;root.dataset.atmosphereTime=time;
      const festival={'1-1':['new-year','元旦'],'10-1':['national-day','国庆'],'12-25':['christmas','圣诞']}[`${month+1}-${now.getDate()}`];
      if(festival)root.dataset.atmosphereFestival=festival[0];else delete root.dataset.atmosphereFestival;
      activeLabels.push(labels[season],times[time]);
      if(mode==='auto')description='按本地日期自动换季。';
      if(festival)description+=`今天有${festival[1]}的色彩点缀。`;
      if(!pageHidden&&!document.hidden){const next=new Date(now);next.setMinutes(60,0,0);timer=setTimeout(update,Math.max(1000,next-now));}
    }
    if(weather.rain!=='off')activeLabels.push(rainLabels[weather.rain]);
    if(weather.lightning)activeLabels.push('雷电');
    label.textContent=` · ${activeLabels.join(' · ')||'关'}`;
    if(activeLabels.length&&(reduced?.matches||root.dataset.effects==='light'))description='已减少动效，当前显示静态氛围。';
    else if(!weatherLayer.hidden&&document.body.dataset.view==='post')description+='文章页使用静态天气背景。';
    note.textContent=description;
    note.hidden=!description;
    syncEffects();
  }
  window.addEventListener('storage',event=>{
    if(event.key===key)mode=valid(event.newValue);
    else if(event.key===weatherKey)weather=readWeather(event.newValue);
    else return;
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
  window.FlyfishSeasonalAtmosphere=true;update();
})();
