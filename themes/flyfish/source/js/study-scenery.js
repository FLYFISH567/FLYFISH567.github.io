// Scene previews and desk items belong to this room, not the global weather settings.
window.FlyfishStudyScenery = function(root,signal,notify){
  'use strict';
  const $=selector=>root.querySelector(selector);
  const all=selector=>[...root.querySelectorAll(selector)];
  const scenes=all('button[data-scene]'),background=id=>scenes.find(b=>b.dataset.scene===id);
  const animation=$('#room-still'),automatic=$('#room-auto'),apply=$('[data-do=apply]');
  const slider=$('#room-light'),status=$('[data-pane=scene] p');
  const dark=id=>id==='night'||id==='stars';
  let selected,preview,light='auto',request=0,lightRequest=0,composing=false,lastHour;
  function byTime(){
    const now=new Date(),hour=now.getHours();
    if(hour>=19||hour<6)return 'stars';
    return ['winter','spring','day','autumn'][Math.floor(((now.getMonth()+1)%12)/3)];
  }
  function setSceneState(id){
    root.dataset.scene=id;
    root.classList.toggle('room-dark',dark(id));
    root.classList.toggle('still',animation.checked);
    root.classList.toggle('room-dawn',automatic.checked&&new Date().getHours()<9&&!dark(id));
    root.classList.toggle('room-dusk',automatic.checked&&new Date().getHours()>=17&&!dark(id));
    for(const b of scenes)b.setAttribute('aria-pressed',String(b.dataset.scene===id));
    $('[data-pane=scene] small').hidden=!automatic.checked;
  }
  async function setLight(value,storeChoice=true){
    const version=++lightRequest;
    if(storeChoice)light=value;
    const base=dark(preview)?100:0;
    const brightness=value==='auto'?base:Number(value);
    slider.value=brightness;
    slider.style.setProperty('--filled',brightness+'%');
    $('[data-pane=lamp] output').textContent=brightness+'%';
    for(const b of all('[data-light]'))b.setAttribute('aria-pressed',String(b.dataset.light===value));
    const amount=Math.abs(base-brightness)/100;
    const family=base?'night':'day';
    for(const image of all('.room-images .alternate'))if(image.dataset.for!==family||!amount)image.style.opacity=0;
    if(!amount||!preview)return;
    let img=$('.room-images [data-for="'+family+'"]');
    if(!img){
      img=new Image();img.className='alternate';img.dataset.for=family;img.alt='';
      img.src=background(preview).dataset.alt;
      $('.room-images').append(img);
    }
    if(!img.naturalWidth){
      try{await img.decode();}
      catch{
        if(version===lightRequest){
          img.remove();setLight('auto');$('#room-alert').textContent='灯光加载失败，已恢复默认亮度。';
        }
        return;
      }
    }
    if(version===lightRequest)img.style.opacity=amount;
  }
  slider.oninput=()=>setLight(slider.value);
  for(const b of all('[data-light]'))b.onclick=()=>setLight(b.dataset.light);
  animation.onchange=()=>root.classList.toggle('still',animation.checked);
  async function show(id){
    const version=++request;
    apply.disabled=true;status.textContent='';
    let img=$('.room-images .'+id);
    if(!img){
      img=new Image();img.alt='';img.className=id;
      img.src=background(id).dataset.url;
      try{await img.decode();}
      catch{
        if(version===request){
          status.textContent='窗景加载失败，原画面已保留。请重新选择。';
          if(!$('.room-images .visible'))notify('背景暂时无法加载，可从物件菜单操作');
        }
        return;
      }
      if(version!==request||signal.aborted)return;
      $('.room-images').append(img);
    }
    preview=id;setSceneState(id);
    root.style.setProperty('--room-view','url("'+img.src+'")');
    for(const image of all('.room-images img:not(.alternate)'))image.classList.toggle('visible',image===img);
    setLight(id===selected?light:'auto',false);
    apply.disabled=false;
  }
  for(const b of scenes)b.onclick=()=>{
    automatic.checked=false;show(b.dataset.scene);
  };
  automatic.onchange=()=>show(automatic.checked?byTime():preview||selected);

  // Only animate highlights over the glass. The frame and desk use the static artwork.
  const weather=$('.room-weather');
  weather.replaceChildren();
  for(let i=0;i<30;i++){
    const mark=document.createElement('i');
    mark.style.setProperty('--x',Math.random()*100+'%');
    mark.style.setProperty('--y',Math.random()*74+'%');
    mark.style.setProperty('--delay',-Math.random()*10+'s');
    mark.style.setProperty('--speed',3+Math.random()*6+'s');
    weather.append(mark);
  }

  const pal=$('.room-pal'),desk=$('.room-keepsake'),unlock=$('#room-unlock');
  const pals=all('[data-pal]'),items=all('button[data-item]');
  let buddy,item,minutes;
  function place(){
    const person=pals.find(b=>b.dataset.pal===buddy);
    pal.hidden=!person||buddy==='none';
    if(!pal.hidden)pal.querySelector('img').src=person.querySelector('img').dataset.thumb;
    for(const b of pals)b.setAttribute('aria-pressed',String(b===person));
    for(const b of items){
      const locked=unlock.checked&&Number(b.dataset.minutes)>minutes;
      b.disabled=locked;
      if(locked&&b.dataset.item===item)item='none';
      b.querySelector('small').hidden=!locked;
    }
    for(const b of items)b.setAttribute('aria-pressed',String(b.dataset.item===item));
    desk.hidden=!item||item==='none';
    desk.dataset.item=item;
    const message=$('#room-milestones');
    message.hidden=!unlock.checked;
    message.textContent='本机累计 '+minutes+' 分钟，只计算开启后结算的时长。';
  }
  for(const b of pals)b.onclick=()=>{buddy=b.dataset.pal;place();};
  for(const b of items)b.onclick=()=>{item=b.dataset.item;place();};
  unlock.onchange=place;
  function arrange(data){
    buddy=data.buddy;item=data.item||'none';
    unlock.checked=!!data.unlock;minutes=Math.floor((data.unlockedSeconds||0)/60);
    place();
  }
  function restore(data){
    // Earlier versions wrote "none" on first visit. Applying an arrangement
    // always saves an item too, even when the user picked an empty desk.
    if(!pals.some(b=>b.dataset.pal===data.buddy)||(data.buddy==='none'&&!data.item))data.buddy='deer';
    automatic.checked=!!data.autoScene;animation.checked=!!data.still;
    const chosen=automatic.checked?byTime():background(data.scene)?data.scene:'day';
    if(chosen!==selected)light='auto';
    selected=chosen;
    lastHour=new Date().getHours();
    show(selected);
    arrange(data);
  }
  return {
    restore,
    update(data,phase){
      if(!data.autoScene||composing||phase==='running'||phase==='paused')return;
      const hour=new Date().getHours();
      if(hour===lastHour)return;
      lastHour=hour;
      if(selected!==byTime())light='auto';
      selected=byTime();show(selected);
    },
    open(id,data){
      if(id==='scene'){
        composing=true;
        for(const b of scenes)b.querySelector('img').src=b.querySelector('img').dataset.thumb;
        show(selected);
      }
      if(id==='lamp')setLight(light);
      if(id==='decor'){
        for(const img of all('[data-pal] img'))img.src=img.dataset.thumb;
        arrange(data);
      }
    },
    apply(id,data){
      if(id==='scene'){
        if(preview!==selected)light='auto';
        selected=data.scene=preview;data.autoScene=automatic.checked;data.still=animation.checked;
      }else{
        data.buddy=buddy;data.item=item;data.unlock=unlock.checked;
      }
    },
    close(id,data){
      if(id==='scene'){
        composing=false;automatic.checked=!!data.autoScene;animation.checked=!!data.still;show(selected);
      }
      if(id==='decor')arrange(data);
    }
  };
};
