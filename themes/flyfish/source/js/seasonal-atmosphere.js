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
    const force=[1,1.4,2.75][weather.wind];
    wind.speed=(climate.speed*wind.strength+climate.gust*wind.gustStrength)*force;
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
    <summary>背景氛围<span data-seasonal-label></span></summary>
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
  footer.append(controls);
  const details=controls.querySelector('details'),label=controls.querySelector('[data-seasonal-label]'),note=controls.querySelector('[data-seasonal-note]');
  const summary=details.querySelector('summary'),panel=details.querySelector('.seasonal-panel');
  function closePanel(){
    details.open=false;
    summary.focus({preventScroll:true});
  }
  controls.querySelector('[data-seasonal-close]').addEventListener('click',closePanel);
  details.addEventListener('keydown',event=>{if(event.key==='Escape'&&details.open)closePanel();});
  document.addEventListener('click',event=>{if(details.open&&!details.contains(event.target))details.open=false;});
  function fitPanel(){
    if(details.open)panel.style.maxHeight=Math.max(140,summary.getBoundingClientRect().top-92)+'px';
  }
  details.addEventListener('toggle',fitPanel);
  window.addEventListener('resize',fitPanel);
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
  const skyCanvas=document.createElement('canvas');
  skyCanvas.className='seasonal-sky';
  skyCanvas.setAttribute('aria-hidden','true');
  skyCanvas.hidden=true;
  document.body.append(skyCanvas,layer,weatherLayer);

  function save(field){
    try{
      if(field==='season'||field==='preset')localStorage.setItem(key,mode);
      if(field!=='season'){
        const tokens=[weather.rain];
        if(weather.lightning)tokens.push('lightning');
        if(weather.rainbow)tokens.push('rainbow');
        for(const field of Object.keys(options))if(weather[field])tokens.push(field+'='+weather[field]);
        localStorage.setItem(weatherKey,tokens.join('+'));
      }
    }catch{} // Private browsing may only allow in-memory preferences.
    update();
    // Switching the home panorama changes the height of the content above the footer.
    if(details.open&&summary.getBoundingClientRect().bottom>innerHeight){
      footer.scrollIntoView({block:'end',behavior:'instant'});
    }
    fitPanel();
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
      if(field==='season')mode=value;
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
      mode=season;
      weather={...defaults,...settings};
      save('preset');
    });
    panel.querySelector('[data-field=preset]').append(button);
    return {button,season,settings:{...defaults,...settings}};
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
        const drift=(between(...style.drift)-[0,5,30][weather.wind])*(near?1:.56);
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
  const strikeRegions=[
    {name:'top'},
    {name:'left-upper',side:'left',height:[.14,.30]},
    {name:'right-upper',side:'right',height:[.14,.30]},
    {name:'left-middle',side:'left',height:[.36,.57]},
    {name:'right-middle',side:'right',height:[.36,.57]}
  ];
  const largeBolts=[
    {name:'sky-crawler',sky:{width:[.91,.96],height:[.095,.125],maxHeight:110},duration:570,strength:.95,channels:[
      [[.99,.16],[.95,.22],[.91,.18],[.89,.40],[.84,.52],[.80,.41],[.76,.46],[.71,.33],[.67,.51],[.62,.50],[.58,.66],[.54,.53],[.50,.56],[.47,.41],[.42,.35],[.39,.51],[.35,.52],[.31,.64],[.27,.46],[.23,.43],[.20,.30],[.16,.39],[.13,.25],[.09,.40],[.06,.39],[.01,.53]],
      [[.89,.40],[.86,.60],[.82,.64],[.79,.86],[.74,.83],[.71,.97]],
      [[.71,.33],[.67,.24],[.65,.10],[.61,.16],[.57,.05],[.54,.12]],
      [[.58,.66],[.54,.78],[.51,.74],[.48,.93],[.44,.90]],
      [[.39,.51],[.35,.33],[.33,.35],[.29,.19],[.25,.22]],
      [[.23,.43],[.19,.61],[.16,.58],[.13,.78],[.08,.83],[.05,.94]]
    ]},
    {name:'bent-descent',duration:520,strength:.94,core:1.85,channels:[
      [[.80,.02],[.75,.10],[.65,.14],[.73,.18],[.54,.27],[.62,.31],[.34,.38],[.17,.46],[.12,.52],[.31,.58],[.25,.63],[.48,.70],[.40,.76],[.62,.81],[.59,.88],[.78,.96],[.72,.99]],
      [[.65,.14],[.47,.16],[.44,.21],[.25,.27],[.16,.36]],
      [[.34,.38],[.54,.42],[.49,.47],[.67,.51],[.70,.58],[.87,.62]],
      [[.12,.52],[.04,.60],[.12,.65],[.08,.73]],
      [[.48,.70],[.66,.73],[.73,.79],[.88,.81],[.95,.88]],
      [[.70,.58],[.61,.61],[.65,.67],[.57,.71]]
    ]},
    {name:'diagonal-sweep',diagonal:true,duration:560,strength:.96,core:1.9,channels:[
      [[.03,.04],[.10,.08],[.18,.09],[.17,.16],[.26,.21],[.23,.26],[.35,.31],[.42,.30],[.46,.39],[.56,.45],[.53,.53],[.65,.56],[.74,.60],[.70,.67],[.82,.70],[.84,.77],[.92,.80],[.89,.87],[.97,.91],[.99,.98]],
      [[.18,.09],[.25,.05],[.30,.08],[.37,.05],[.42,.10]],
      [[.35,.31],[.36,.42],[.43,.47],[.41,.54],[.49,.60]],
      [[.56,.45],[.65,.41],[.72,.44],[.79,.39],[.83,.43],[.91,.40]],
      [[.74,.60],[.81,.58],[.87,.62],[.94,.60],[.96,.66]],
      [[.84,.77],[.80,.84],[.83,.88],[.79,.94],[.82,.98]]
    ]},
    {name:'long-fork',duration:560,strength:.98,channels:[
      [[.46,.01],[.50,.08],[.39,.13],[.44,.19],[.35,.24],[.55,.30],[.53,.34],[.63,.41],[.52,.48],[.59,.53],[.41,.59],[.46,.65],[.32,.70],[.40,.75],[.29,.81],[.33,.87],[.19,.93],[.23,.99]],
      [[.44,.19],[.58,.23],[.71,.22],[.78,.29],[.91,.32],[.86,.37]],
      [[.35,.24],[.26,.29],[.30,.35],[.18,.40],[.20,.46],[.07,.50]],
      [[.63,.41],[.76,.44],[.70,.50],[.83,.56],[.79,.63],[.91,.69]],
      [[.41,.59],[.31,.61],[.22,.59],[.18,.65],[.07,.71]],
      [[.40,.75],[.56,.79],[.53,.86],[.65,.92],[.61,.97]]
    ]},
    {name:'broken-arc',sky:{width:[.76,.88],height:[.14,.18],maxHeight:152},duration:545,strength:.91,core:1.55,channels:[
      [[.99,.77],[.95,.66],[.91,.69],[.88,.46],[.83,.49],[.80,.32],[.76,.40],[.72,.23],[.67,.28],[.63,.16],[.58,.25],[.53,.18],[.48,.31],[.45,.23],[.42,.31],[.38,.25],[.34,.39],[.30,.33],[.26,.45],[.27,.57],[.21,.53],[.16,.69],[.13,.65],[.11,.80],[.05,.87],[.01,.97]],
      [[.88,.46],[.85,.22],[.80,.24],[.77,.12],[.70,.13],[.66,.08]],
      [[.72,.23],[.69,.42],[.62,.45],[.59,.61],[.51,.64],[.48,.81]],
      [[.58,.25],[.54,.09],[.47,.12],[.44,.05],[.39,.09]],
      [[.34,.39],[.31,.20],[.26,.23],[.18,.11],[.13,.16],[.06,.10]],
      [[.21,.53],[.22,.72],[.17,.78],[.20,.91],[.16,.95]]
    ]},
    {name:'split-descent',duration:600,strength:.98,core:1.85,mainCount:2,channels:[
      [[.62,.02],[.57,.10],[.64,.18],[.47,.24],[.50,.29],[.38,.37],[.47,.43],[.31,.49],[.34,.55],[.22,.61],[.27,.66],[.14,.73],[.22,.78],[.11,.87],[.17,.91],[.08,.99]],
      [[.47,.24],[.66,.30],[.59,.35],[.74,.42],[.69,.46],[.86,.53],[.78,.60],[.88,.68],[.83,.77],[.95,.86],[.86,.91],[.90,.98]],
      [[.38,.37],[.23,.34],[.18,.40],[.07,.39],[.04,.46]],
      [[.31,.49],[.19,.52],[.15,.50],[.09,.57],[.05,.57]],
      [[.74,.42],[.82,.37],[.84,.31],[.92,.30],[.95,.23]],
      [[.78,.60],[.66,.65],[.72,.72],[.60,.77],[.64,.81],[.52,.92]],
      [[.22,.78],[.30,.79],[.27,.87],[.36,.92],[.33,.98]]
    ]}
  ];
  const boltQueue=[],regionQueue=[];
  let lastBolt,lastRegion,smallStrikeCount=0,largeStrikeIndex=0;
  function nextStrikeChoice(choices,queue,previous){
    if(!queue.length){
      queue.push(...choices);
      for(let index=queue.length-1;index>0;index--){
        const other=Math.floor(Math.random()*(index+1));
        [queue[index],queue[other]]=[queue[other],queue[index]];
      }
      if(queue.at(-1)===previous){
        const end=queue.length-1;
        [queue[end],queue[0]]=[queue[0],queue[end]];
      }
    }
    return queue.pop();
  }

  function positionStrike(bolt,region,area){
    const {width,height,content,headerBottom}=area;
    const side=region.side??(Math.random()<.5?'left':'right');
    const gutter=Math.min(width/3,Math.max(width<611?32:78,side==='left'?content.left:width-content.right));
    const margin=width<611?3:8;
    // The original shapes use one edge of the canvas. Fit the visible branches into the gutter.
    const points=bolt.channels.flat(),xs=points.map(([x])=>x),ys=points.map(([,y])=>y);
    const minX=Math.max(0,Math.min(...xs)-5),maxX=Math.min(300,Math.max(...xs)+5);
    const minY=Math.max(0,Math.min(...ys)-5),maxY=Math.max(117,Math.max(...ys)+5);
    const visualWidth=maxX-minX,visualHeight=maxY-minY;
    const scale=region.side
      ?Math.min(1.25,(gutter-margin*2)/visualWidth,height*.34/visualHeight)
      :Math.min(.82,width*.19/visualWidth,Math.min(76,height*.10)/visualHeight);
    const spread=region.side?between(margin,gutter-margin-visualWidth*scale):between(width*.16,width*.84-visualWidth*scale);
    const visibleLeft=region.side==='right'?width-spread-visualWidth*scale:spread;
    const visibleTop=region.height
      ?between(region.height[0]*height,region.height[1]*height)
      :between(Math.max(10,headerBottom-30),Math.max(10,headerBottom-30)+Math.min(20,height*.036));
    return {
      side,region:region.name,width:300*scale,
      left:visibleLeft-(side==='left'?300-maxX:minX)*scale,
      top:Math.min(visibleTop,height*.74-visualHeight*scale)-minY*scale
    };
  }

  function largeStrike(area,index){
    const bolt=largeBolts[index%largeBolts.length];
    const {sky,diagonal}=bolt;
    const {width,height,content,headerBottom}=area;
    const side=index%4<2?'right':'left';
    const gutter=side==='left'?content.left:width-content.right;
    const narrow=width<611;
    const inset=narrow?2:5;
    const diagonalWidth=narrow?Math.min(width*.23,Math.max(44,gutter*2.4))
      :Math.min(width*.38,Math.max(width*.30,gutter*1.4));
    const canvasWidth=sky?width*between(...sky.width)
      :diagonal?diagonalWidth
      :Math.min(184,Math.max(narrow?30:76,gutter-20));
    const canvasHeight=sky?Math.min(sky.maxHeight,height*between(...sky.height))
      :height*(diagonal?between(.32,.39):between(.55,.61));
    const offset=between(inset,Math.max(inset,gutter-canvasWidth-6));
    const left=sky?between(8,width-canvasWidth-8):side==='left'?offset:width-canvasWidth-offset;
    const top=sky
      ?Math.min(Math.max(10,headerBottom-Math.min(60,canvasHeight*.68)),height*.74-canvasHeight)
      :height*between(.065,.11);
    return {
      ...bolt,side,region:sky?'across':`${side}-${diagonal?'diagonal':'long'}`,large:true,
      width:canvasWidth,height:canvasHeight,left,top,
      channels:bolt.channels.map(points=>points.map(([x,y])=>[x*canvasWidth,y*canvasHeight]))
    };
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
    const width=weatherMotion.clientWidth||innerWidth,height=weatherMotion.clientHeight||innerHeight;
    const area={
      width,height,
      content:document.querySelector('[data-page-content]')?.getBoundingClientRect()??{left:0,right:width},
      headerBottom:document.querySelector('.site-header')?.getBoundingClientRect().bottom??0
    };
    let bolt,placement;
    if(smallStrikeCount===3){
      bolt=placement=largeStrike(area,largeStrikeIndex++);
      smallStrikeCount=0;
    }else{
      bolt=lastBolt=nextStrikeChoice(bolts,boltQueue,lastBolt);
      lastRegion=nextStrikeChoice(strikeRegions,regionQueue,lastRegion);
      placement=positionStrike(bolt,lastRegion,area);
      smallStrikeCount++;
    }
    const canvasWidth=bolt.large?placement.width:300,canvasHeight=bolt.large?placement.height:220;
    if(strikeCanvas.width!==Math.round(canvasWidth*2))strikeCanvas.width=Math.round(canvasWidth*2);
    if(strikeCanvas.height!==Math.round(canvasHeight*2))strikeCanvas.height=Math.round(canvasHeight*2);
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,strikeCanvas.width/2,strikeCanvas.height/2);
    ctx.lineJoin='round';
    ctx.lineCap='round';
    strike.style.left=`${placement.left}px`;
    strike.style.top=`${placement.top}px`;
    strike.style.width=`${placement.width}px`;
    strike.dataset.side=placement.side;
    strike.dataset.region=placement.region;
    strike.dataset.shape=bolt.name;
    strike.toggleAttribute('data-large',!!bolt.large);
    // Light the cloud around the channel origin without flashing the whole page.
    const [x,y]=bolt.channels[0][0];
    const radius=Math.min(canvasWidth,canvasHeight)*.38;
    const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
    halo.addColorStop(0,'#e7edff99');
    halo.addColorStop(.35,'#a6bfff45');
    halo.addColorStop(1,'#829cff00');
    ctx.fillStyle=halo;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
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
      ctx.lineWidth=isBranch?Math.max(.42,.88-index*.13)
        :bolt.large?(index===0?bolt.core??1.7:1.25)
        :index===0?1.38:1.05;
      ctx.stroke();
    });
    strikeAnimation?.cancel();
    const envelope=[[0,0],[.08,1],[.16,.81],[.37,.36],[.68,.10],[1,0]];
    strikeAnimation=strike.animate(envelope.map(([offset,opacity])=>({offset,opacity:opacity*bolt.strength})),{duration:bolt.duration,easing:'linear'});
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
    function glow(x,y,rx,ry,color,c=ctx){
      c.save();c.translate(x,y);c.scale(rx,ry);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
    }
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
      drift+=dt*[8+18*Math.sin(t*.31),24,116+48*Math.sin(t*1.25)][weather.wind];
      draw();
    }
    return function sync(paused,post){
      if(animation)cancelAnimationFrame(animation);
      animation=0;
      if(skyCanvas.hidden){
        bow=skyMask=twilight=solarDisk=null;
        skyCanvas.width=skyCanvas.height=0;
        previousLight=0;
        return;
      }
      const nextSeason=post?undefined:root.dataset.atmosphereSeason;
      const scale=Math.min(1,1440/innerWidth,1080/innerHeight);
      const width=Math.round(innerWidth*scale),height=Math.round(innerHeight*scale);
      if(width!==skyCanvas.width||height!==skyCanvas.height||nextSeason!==season){
        w=skyCanvas.width=width;
        h=skyCanvas.height=height;
        bow=skyMask=twilight=solarDisk=null;
        if(nextSeason&&season!==nextSeason)backdrop.src=tree(nextSeason);
        season=nextSeason;
      }
      night=weather.light>=1&&weather.light<=3;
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
    const quiet=pageHidden||document.hidden||reduced?.matches||root.dataset.effects==='light'||root.dataset.opening||document.querySelector('dialog[open]');
    const post=!pageHidden&&document.body.dataset.view==='post';
    skyCanvas.hidden=!(weather.sky||weather.fog||weather.rainbow||weather.light);
    if(skyCanvas.hidden)delete root.dataset.atmosphereSky;
    else{
      root.dataset.atmosphereSky=['','night','night','night','dawn','dusk'][weather.light]||['mist','sun','clouds'][weather.sky];
      syncSky??=createSky();
    }
    syncSky?.(quiet||post,post);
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
    layer.hidden=!!quiet||mode==='off';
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
    for(const {button,field,value} of choices){
      button.setAttribute('aria-pressed',String((field==='season'?mode:weather[field])===value));
    }
    let activePreset='';
    for(const {button,season,settings} of presets){
      const match=season===mode&&Object.keys(defaults).every(field=>weather[field]===settings[field]);
      button.setAttribute('aria-pressed',String(match));
      if(match)activePreset=button.textContent;
    }
    weatherLayer.hidden=weather.rain==='off'&&!weather.lightning;
    const customWeather=Object.keys(defaults).some(field=>weather[field]!==defaults[field]);
    document.body.toggleAttribute('data-weather-scene',customWeather&&!!document.querySelector('.home-intro'));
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
    if(weather.rainbow)activeLabels.push('彩虹');
    for(const field of Object.keys(options))if(weather[field])activeLabels.push(options[field][weather[field]]);
    const descriptionLabels=activeLabels.join(' · ');
    label.textContent=' · '+(activePreset||(activeLabels.length>3?'自定义天气':descriptionLabels||'关'));
    summary.title=descriptionLabels;
    if(activeLabels.length&&(reduced?.matches||root.dataset.effects==='light'))description='已减少动效，当前显示静态氛围。';
    else if((!weatherLayer.hidden||!skyCanvas.hidden)&&document.body.dataset.view==='post')description+='文章页使用静态天气背景。';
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
