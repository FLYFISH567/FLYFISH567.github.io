(() => {
  'use strict';
  const key='flyfish-study-v1';
  const two=n=>String(n).padStart(2,'0');
  const time=ms=>{
    const s=Math.ceil(ms/1000);
    return two(Math.floor(s/60))+':'+two(s%60);
  };
  const date=t=>new Date(t).toLocaleDateString('sv-SE');
  const clock=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  const titles={timer:'计时器',task:'本轮任务',today:'专注日历',radio:'收音机',sound:'声音',scene:'窗景',objects:'房间物件',summary:'专注完成',lamp:'台灯',chime:'风铃',cup:'喝水提醒',books:'书架',decor:'布置书房'};
  const span=seconds=>seconds<60?seconds+' 秒':(seconds>=3600?Math.floor(seconds/3600)+' 小时 ':'')+Math.floor(seconds%3600/60)+' 分钟';
  // Pack whole songs, then play them in curated order. Round each duration up to
  // a tenth of a second, so the set never exceeds the requested metadata length.
  function arrangeSongs(songs,seconds,offset){
    const unique=[...new Map(songs.filter(t=>Number.isFinite(t.duration)&&t.duration>0).map(t=>[t.id,t])).values()];
    const goal=Math.floor(seconds*10);
    const choice=new Int16Array(goal+1).fill(-1);
    choice[0]=-2;
    let best=0;
    for(let i=0;i<unique.length&&best<goal;i++){
      const index=(i+offset)%unique.length;
      const size=Math.ceil(unique[index].duration*10);
      for(let n=Math.min(goal,best+size);n>=size;n--){
        if(choice[n]===-1&&choice[n-size]!==-1){
          choice[n]=index;best=Math.max(best,n);
        }
      }
    }
    const selected=new Set();
    while(best>0){
      const track=unique[choice[best]];
      selected.add(track);
      best-=Math.ceil(track.duration*10);
    }
    return unique.filter(t=>selected.has(t));
  }
  // Seven-segment display fitted to the face of the illustrated clock.
  function digits(value){
    const bars=['2,1 12,1','13,2 13,11','13,13 13,22','2,23 12,23','1,13 1,22','1,2 1,11','2,12 12,12'];
    const sets=['012345','12','01643','01623','5612','05623','056432','012','0123456','012356'];
    return [...value].map(n=>n===':'?'<svg viewBox="0 0 5 24"><circle cx="2.5" cy="8" r="1.4"/><circle cx="2.5" cy="16" r="1.4"/></svg>':
      '<svg viewBox="-1 -1 16 26">'+[...sets[n]].map(i=>'<polyline points="'+bars[i]+'" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>').join('')+'</svg>').join('');
  }
  let unmount;
  function init(){
    const root=document.querySelector('#study');
    if(!root||unmount)return;
    const $=q=>root.querySelector(q), all=q=>[...root.querySelectorAll(q)];
    const dialog=$('dialog'),panel=id=>$('[data-pane="'+id+'"]'),action=id=>$('[data-do="'+id+'"]');
    const task=$('#room-task'),duration=$('#room-duration'),start=action('main');
    const radio=window.FlyfishRadio,ambient=window.FlyfishAmbience||[];
    const existing=ambient.filter(s=>s.enabled);
    const events=new AbortController(),{signal}=events;
    let pane='',temporary=false,owner=false,release,phase='ready',remaining,until,started,round;
    let data={},muted=false,alertContext,quietTimer,lastWrite=0,lastTime='',lastClick=0;
    const limit=()=>data.up?12*3600000:data.minutes*60000;
    let today='',endOfDay=0,drink=false,summarySeconds=0;
    function calendar(){
      const now=new Date(),month=now.getMonth(),year=now.getFullYear();
      today=date(now);
      endOfDay=+new Date(year,month,now.getDate()+1);
      $('.room-date').replaceChildren();
      for(let day=1;day<=new Date(year,month+1,0).getDate();day++){
        const cell=document.createElement(day===now.getDate()?'b':'span');
        cell.textContent=day;
        if(day===1)cell.style.gridColumn=new Date(year,month,1).getDay()+1;
        $('.room-date').append(cell);
      }
      $('#room-date-label').textContent=(month+1)+'月'+now.getDate()+'日 周'+'日一二三四五六'[now.getDay()];
      $('#room-day').max=today;
    }
    calendar();
    const warn=()=>{temporary=true;$('#room-storage').textContent='仅本页有效，刷新后记录会丢失';};
    function read(){
      try{data=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{warn();}
      data.minutes=Number.isInteger(data.minutes)&&data.minutes>=1&&data.minutes<=180?data.minutes:25;
      data.records=Array.isArray(data.records)?data.records:[];
      if(!data.retain)data.records=data.records.filter(r=>date(r.end)===today);
      data.todos=data.todos||[];
      data.favorites=data.favorites||[];
      data.note=data.note||'';
      const snapshot=data.snapshot?.remaining>0?data.snapshot:null;
      phase=snapshot?'paused':'ready';
      remaining=snapshot?.remaining??limit();
      round=snapshot?.round;started=snapshot?.started;
    }
    const left=()=>['running','rest'].includes(phase)?Math.max(0,until-Date.now()):remaining;
    const elapsed=()=>Math.max(0,Math.floor((limit()-left())/1000));
    function save(){
      if(!owner||temporary)return;
      data.snapshot=['running','paused'].includes(phase)?{remaining:left(),round,started}:null;
      if(!data.retain)data.records=data.records.filter(r=>date(r.end)===today);
      try{localStorage.setItem(key,JSON.stringify(data.remember===false?{...data,note:'',done:false,todos:[]}:data));}
      catch{warn();}
      lastWrite=Date.now();
    }
    function say(text){$('#room-msg').textContent=text;}
    function wake(){
      root.classList.remove('quiet');clearTimeout(quietTimer);
      if(phase==='running')quietTimer=setTimeout(()=>root.classList.add('quiet'),3000);
    }
    function paper(){
      const total=data.records.reduce((s,r)=>s+(date(r.end)===today?r.seconds:0),0);
      $('#room-round').textContent=phase==='rest'?'休息中':phase==='paused'?'已暂停':data.up?'正计时':'本轮任务';
      $('#room-note').textContent=(data.done?'✓ ':'')+(data.note||'写下想做的事');
      $('#room-next').textContent=data.todos.length?'待办 '+data.todos.length+' 项':'';
      $('#room-total').textContent='专注 '+(total?span(total):'0 分钟');
      $('.spot-task').setAttribute('aria-label','笔记本'+(data.note?' · '+data.note:''));
    }
    function draw(){
      root.dataset.state=phase;
      start.disabled=!owner;
      start.firstElementChild.textContent=owner?({ready:'开始专注',running:'暂停',paused:'继续',rest:'结束休息',done:'查看本轮'})[phase]:'另一页使用中';
      const countUp=data.up&&phase!=='rest';
      const current=time(countUp?(phase==='done'?summarySeconds:elapsed())*1000:left());
      if(lastTime!==current){
        lastTime=current;
        $('#room-time').innerHTML=digits(current);
        $('.spot-timer').setAttribute('aria-label','计时器 '+current);
      }
      if(pane==='timer'){
        const progress=$('#room-progress');
        duration.hidden=phase!=='ready';
        progress.hidden=!duration.hidden;
        progress.querySelector('strong').textContent=current;
        progress.querySelector('p').textContent=phase==='paused'?(countUp?'已暂停 · 已专注时长':'已暂停 · 剩余时间'):
          phase==='rest'?'休息倒计时':countUp?'已专注时长':'剩余时间 · 预计 '+clock(until)+' 结束';
        progress.querySelector('button').textContent=start.textContent;
        action('end').hidden=phase==='rest';
        action('end').textContent=countUp?'完成本轮':'提前结束';
      }
    }
    function change(state){
      phase=state;say('');save();paper();draw();wake();
    }
    function reset(){
      if(data.done){data.note=data.todos.shift()||'';data.done=false;}
      remaining=limit();change('ready');
    }
    function ring(){
      if(!data.bell||muted||!alertContext)return;
      const ctx=alertContext,osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.value=660;gain.gain.value=.1;gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.8);
      osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.85);
    }
    function prepareBell(){
      if(!data.bell||!window.AudioContext)return;
      alertContext??=new AudioContext();
      alertContext.resume().catch(()=>say('提示音不可用，结束时将显示摘要'));
    }
    function finish(complete){
      const seconds=elapsed();
      drink=data.water&&complete;data.water=false;
      if(seconds>0&&!data.records.some(r=>r.round===round)){
        if(data.unlock)data.unlockedSeconds=(data.unlockedSeconds||0)+seconds;
        data.records.push({round,started,end:complete&&phase==='running'?until:Date.now(),seconds,complete});
      }
      if(!complete||!seconds){reset();return;}
      summarySeconds=seconds;
      remaining=0;change('done');ring();
      if(!dialog.open||pane==='timer'||pane==='confirm'&&data.up)open('summary');
      else $('#room-alert').textContent='本轮已完成，关闭面板查看摘要。';
    }
    function tick(){
      if(signal.aborted)return;
      scenery.update(data,phase);
      if(Date.now()>=endOfDay){
        calendar();save();paper();
        if(pane==='today')records(today);
      }
      if(!owner)return;
      if(phase==='running'||phase==='rest'){
        if(left()===0){
          if(phase==='running')finish(true);
          else{reset();if(pane==='timer')close();say('休息结束，可以开始下一轮了');}
        }else{
          draw();
          if(phase==='running'&&Date.now()-lastWrite>=15000)save();
        }
      }
      if(pane==='sound'||pane==='radio')syncSound();
      if(pane==='radio'&&planning&&!timeSource.hidden){
        if(phase==='done'||phase==='ready'){
          timeSource.hidden=true;
          if(followTimer){setTimeSource(false);clearPlan();}
        }else if(followTimer)showPlanTime();
      }
    }
    function run(){
      if(phase==='ready'){
        round=Date.now()+'-'+Math.random();started=Date.now();muted=false;
        remaining=limit();if(!data.note)data.note=data.todos.shift()||'';
      }
      prepareBell();until=Date.now()+remaining;change('running');
    }
    function pause(){remaining=left();change('paused');}
    function main(){
      if(!owner||Date.now()-lastClick<350)return;
      lastClick=Date.now();
      if(phase==='done'){open('summary');return;}
      close();say('');
      if(phase==='running')pause();
      else if(phase==='rest')reset();
      else run();
    }
    function records(selected=today){
      const view=panel('today'),list=view.querySelector('ol');
      const rows=data.records.filter(r=>date(r.end)===selected);
      $('#room-day').value=selected;
      action('tomorrow').disabled=selected>=today;
      $('#room-retain').checked=!!data.retain;
      $('#room-goal').value=data.goal||'';
      const days=(Date.parse(data.goal)-Date.parse(today))/86400000;
      view.querySelector('output').textContent=!data.goal?'':days===0?'今天就是目标日':days>0?'还有 '+days+' 天':'目标日已过 '+(-days)+' 天';
      const total=rows.reduce((n,r)=>n+r.seconds,0);
      view.querySelector('strong').textContent=rows.length?Math.floor(total/60)+' 分 '+total%60+' 秒 · 完成 '+rows.filter(r=>r.complete).length+' 轮':(selected===today?'今天':'当天')+'没有专注记录';
      list.replaceChildren();
      for(const r of rows.slice().reverse()){
        const li=document.createElement('li');
        li.textContent=clock(r.started)+' – '+clock(r.end)+(date(r.started)!==date(r.end)?' 跨日':'')+' · '+time(r.seconds*1000)+(r.complete?' 完成':' 提前结束');
        list.append(li);
      }
      action('wipe').hidden=!rows.length||!owner;
      action('erase').hidden=!data.records.length||!owner;
      $('#room-goal').disabled=$('#room-retain').disabled=!owner;
    }
    function clearHistory(scope){
      const selected=$('#room-day').value;
      const back=()=>{open('today');records(selected);};
      const choice=scope==='day'?'清除 '+selected+' 的记录？':scope==='past'?'关闭历史并清除往日记录？':'清除全部历史？';
      ask(choice,'清除后无法恢复，正在进行的专注不受影响。',[['确认清除',()=>{
        if(scope==='past')data.retain=false;
        else data.records=scope==='day'?data.records.filter(r=>date(r.end)!==selected):[];
        save();paper();back();
      }],['取消',back]],back);
    }
    function shiftDay(n){
      const day=new Date($('#room-day').value+'T12:00:00');
      day.setDate(day.getDate()+n);records(date(day));
    }
    $('#room-day').onchange=e=>records(e.target.value&&e.target.validity.valid?e.target.value:today);
    $('#room-goal').onchange=e=>{data.goal=e.target.value;save();records($('#room-day').value);};
    $('#room-retain').onchange=e=>{
      if(!e.target.checked&&data.records.some(r=>date(r.end)!==today))clearHistory('past');
      else{data.retain=e.target.checked;save();}
    };

    const scenery=window.FlyfishStudyScenery(root,signal,say);
    let feeding;
    function feed(){
      if(feeding)return;
      if(dialog.open)close();
      const tank=$('.spot-tank');
      const fish=tank.querySelector('svg').getBoundingClientRect(),bounds=tank.getBoundingClientRect();
      tank.style.setProperty('--feed-shift',(bounds.x+bounds.width*.52-fish.x-fish.width*.5)+'px');
      tank.classList.add('feeding');
      say('小鱼吃到鱼粮了');
      feeding=setTimeout(()=>{
        feeding=null;tank.classList.remove('feeding');
        if($('#room-msg').textContent==='小鱼吃到鱼粮了')say('');
      },2600);
    }

    // Read links from the same filtered, generated markup as the visible shelf.
    const search=panel('books').querySelector('input');
    let category='favorites';
    function library(kind=category){
      category=kind;
      const query=search.value.trim().toLowerCase();
      let count=0;
      for(const b of all('[data-shelf]'))b.setAttribute('aria-pressed',String(kind===b.dataset.shelf));
      for(const row of all('#room-library > div')){
        const a=row.querySelector('a'),b=row.querySelector('button'),url=a.getAttribute('href');
        const saved=data.favorites.includes(url);
        row.hidden=!(kind==='favorites'?saved:kind===row.dataset.kind)||!a.textContent.toLowerCase().includes(query);
        if(!row.hidden)count++;
        b.textContent=saved?'移出':'收藏';b.disabled=!owner;
        b.setAttribute('aria-label',b.textContent+' '+a.textContent);
        b.onclick=()=>{
          if(saved)data.favorites=data.favorites.filter(item=>item!==url);
          else data.favorites.push(url);
          save();library();
          if(row.hidden)search.focus();
        };
      }
      panel('books').querySelector('p').textContent=count?'':query?'没有匹配的标题。':kind==='favorites'?'可以从文章或书影音里收藏。':'暂无内容';
    }
    search.oninput=()=>library();
    $('#room-water').onchange=e=>{data.water=e.target.checked;save();};

    // Short, synthesized glass chimes; no recordings or third-party requests.
    const wind=$('#room-wind'),windVolume=$('#room-volume');
    let chimeContext,chimeGain,windTimer;
    async function chime(){
      try{
        if(!chimeContext){
          chimeContext=new AudioContext();chimeGain=chimeContext.createGain();chimeGain.connect(chimeContext.destination);
        }
        const ctx=chimeContext;
        await ctx.resume();
        if(signal.aborted)return;
        chimeGain.gain.value=Number(windVolume.value);
        [1046.5,1568,1318.5].forEach((frequency,i)=>{
          const osc=ctx.createOscillator(),gain=ctx.createGain(),when=ctx.currentTime+i*.16;
          osc.frequency.value=frequency;
          gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(.12/(i+1),when+.008);
          gain.gain.exponentialRampToValueAtTime(.0001,when+1.9);
          osc.connect(gain).connect(chimeGain);osc.start(when);osc.stop(when+2);
        });
      }catch{
        stopWind();$('#room-alert').textContent='风铃暂时无法播放，请检查声音权限。';
      }
    }
    function stopWind(){
      wind.checked=false;clearTimeout(windTimer);
      if(chimeGain)chimeGain.gain.value=0;
    }
    function scheduleWind(){
      windTimer=setTimeout(()=>{
        if(!wind.checked)return;
        if(!document.hidden&&phase!=='running'&&!dialog.open)chime();
        scheduleWind();
      },35000+Math.random()*40000);
    }
    windVolume.oninput=()=>{if(chimeGain)chimeGain.gain.value=Number(windVolume.value);};
    wind.onchange=()=>{if(wind.checked){chime();scheduleWind();}else stopWind();};
    document.addEventListener('flyfish:quiet',stopWind,{signal});

    function paintRange(slider){
      slider.style.setProperty('--filled',100*slider.valueAsNumber/slider.max+'%');
    }
    function syncSound(){
      const box=panel(pane).querySelector('.station'),s=radio.state();
      const status=[s.set?'配歌 '+s.set:'',s.status,s.sleepUntil?'定时还剩 '+Math.ceil((s.sleepUntil-Date.now())/60000)+' 分钟':''].filter(Boolean).join(' · ');
      action('stopSet').hidden=!s.set;
      box.querySelector('b').textContent=[s.name,s.artist].filter(Boolean).join(' · ');
      box.querySelector('small').textContent=status;
      const play=box.querySelector('[data-do=play]'),name=s.paused?'播放':'暂停';
      if(play.title!==name){
        play.title=name;play.setAttribute('aria-label',name);
        play.querySelector('path').setAttribute('d',s.paused?'M7 4v16l13-8z':'M6 5h4v14H6zm8 0h4v14h-4z');
      }
      const volume=box.querySelector('input');
      volume.value=s.volume;paintRange(volume);
      all('#room-mixer button').forEach((b,i)=>b.setAttribute('aria-pressed',String(ambient[i].enabled)));
    }
    const picker=panel('radio').querySelector('select'),songs=$('.room-songs');
    const plan=$('#room-plan'),length=plan.elements.lengthMinutes;
    const timeSource=$('#room-time-source'),timeLeft=$('#room-time-left'),gap=$('#room-time-gap');
    let planned=[],planning=false,songRequest=0,rotation=0,followTimer=false,previewSeconds=0;
    const targetSeconds=()=>followTimer?Math.ceil(left()/1000):length.valueAsNumber*60;
    function showPlanTime(){
      const seconds=targetSeconds();
      if(followTimer){
        const label=timeLeft.querySelector('strong'),value=time(seconds*1000);
        if(label.textContent!==value)label.textContent=value;
      }
      const delta=seconds-previewSeconds;
      gap.textContent=previewSeconds&&delta?(delta>0?'余 ':'超出 ')+time(Math.abs(delta)*1000):'';
    }
    function setTimeSource(useClock){
      followTimer=useClock;
      timeLeft.hidden=!useClock;
      length.disabled=length.parentElement.hidden=useClock;
      timeSource.textContent=useClock?'自定义':'按剩余';
      if(useClock)showPlanTime();
    }
    function clearPlan(){
      ++songRequest;previewSeconds=0;
      action('playSet').hidden=true;songs.replaceChildren();gap.textContent='';
      plan.querySelector('small').textContent='输入 1–180 分钟后重新编排。';
    }
    timeSource.onclick=()=>{
      rotation=0;setTimeSource(!followTimer);
      if(followTimer)listSongs();
      else{clearPlan();length.focus();length.select();}
    };
    for(const p of radio.lists)picker.add(new Option(p.name,p.key));
    for(const el of all('.station')){
      el.append($('template').content.cloneNode(true));
      el.querySelector('input').oninput=e=>radio.volume(e.target.value);
    }
    async function listSongs(){
      const id=picker.value,request=++songRequest;
      action('playSet').hidden=true;
      previewSeconds=0;gap.textContent='';
      plan.querySelector('small').textContent='';
      songs.textContent='正在载入…';
      const tracks=await radio.songs(id);
      if(request!==songRequest||signal.aborted)return;
      songs.replaceChildren();
      songs.scrollTop=0;
      if(!tracks.length){
        const retry=document.createElement('button');retry.textContent='歌单不可用，点击重试';retry.onclick=listSongs;songs.append(retry);
        return;
      }
      if(planning){
        if(!length.checkValidity()){length.reportValidity();return;}
        planned=arrangeSongs(tracks,targetSeconds(),rotation);
        if(!planned.length){
          plan.querySelector('small').textContent='没有能完整播放的曲目。试试增加时长或换一份歌单。';
          return;
        }
        let total=0;
        for(const track of planned){
          const row=document.createElement('div'),name=document.createElement('span'),len=document.createElement('span');
          // Round cumulative boundaries so displayed durations add up to the estimate.
          const start=Math.round(total);
          total+=track.duration;
          name.textContent=track.name;len.textContent=time((Math.round(total)-start)*1000);
          row.append(name,len);songs.append(row);
        }
        previewSeconds=Math.round(total);
        plan.querySelector('small').textContent=planned.length+' 首 · 预计 '+time(previewSeconds*1000);
        showPlanTime();
        action('playSet').hidden=false;
        return;
      }
      for(const ref of tracks){
        const b=document.createElement('button');b.textContent=[ref.name,ref.artist].filter(Boolean).join(' · ');
        b.onclick=()=>radio.play(ref);songs.append(b);
      }
    }
    function selectMode(usePlan){
      planning=usePlan;rotation=0;
      plan.hidden=$('#room-plan-note').hidden=!planning;
      action('manual').setAttribute('aria-pressed',String(!planning));
      action('plan').setAttribute('aria-pressed',String(planning));
      if(planning){
        const canFollow=phase==='rest'||(!data.up&&['running','paused'].includes(phase));
        timeSource.hidden=!canFollow;
        length.value=phase==='rest'?5:data.up?25:data.minutes;
        setTimeSource(canFollow);
      }
      listSongs();
    }
    picker.onchange=()=>{rotation=0;listSongs();};
    plan.onsubmit=e=>{e.preventDefault();rotation++;listSongs();};
    length.oninput=clearPlan;
    for(const sound of ambient){
      const row=document.createElement('div'),button=document.createElement('button'),slider=document.createElement('input');
      row.className='room-flex';button.textContent=sound.name;
      button.onclick=async()=>{
        const on=!sound.enabled;
        await sound.setEnabled(on);
        $('#room-alert').textContent=on&&!sound.enabled?'环境音未开启，请检查浏览器声音权限':'';
        button.setAttribute('aria-pressed',String(sound.enabled));
      };
      slider.type='range';slider.min=0;slider.max=1;slider.step=.01;slider.value=sound.volume;
      slider.setAttribute('aria-label',sound.name+'音量');slider.oninput=()=>sound.volume=slider.value;
      row.append(button,slider);$('#room-mixer').append(row);
    }
    root.addEventListener('input',e=>{
      if(e.target.type==='range')paintRange(e.target);
    },{signal});
    $('#room-bell').onchange=e=>{data.bell=e.target.checked;muted=false;save();prepareBell();};
    $('#room-check').onchange=e=>{data.done=e.target.checked;save();paper();};
    let draft=[];
    function taskState(){
      const {note,done,next}=task.elements;
      $('#room-count').textContent=note.value.length+' / '+note.maxLength;
      done.disabled=!note.value.trim();
      if(done.disabled)done.checked=false;
      action('clear').disabled=!note.value;
      action('add').disabled=!next.value.trim();
    }
    function renderTasks(){
      const list=$('#room-todos');
      list.replaceChildren();
      draft.forEach((text,index)=>{
        const row=document.createElement('div'),pick=document.createElement('button'),remove=document.createElement('button');
        pick.type=remove.type='button';
        pick.textContent=text;pick.title='设为本轮任务';pick.setAttribute('aria-label','设为本轮任务 '+text);
        pick.onclick=()=>{
          const current=task.elements.note.value.trim();
          if(current&&!task.elements.done.checked)draft[index]=current;
          else draft.splice(index,1);
          task.elements.note.value=text;task.elements.done.checked=false;renderTasks();taskState();task.elements.note.focus();
        };
        remove.textContent='移除';remove.setAttribute('aria-label','移除 '+text);
        remove.onclick=()=>{draft.splice(index,1);renderTasks();task.elements.next.focus();};
        row.append(pick,remove);list.append(row);
      });
    }
    function addTask(){
      const next=task.elements.next;
      const text=next.value.trim();
      if(!text)return;
      draft.push(text);next.value='';
      renderTasks();taskState();
      const list=$('#room-todos');
      list.scrollTop=list.scrollHeight;
      next.focus();
    }
    task.elements.next.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addTask();}
    };
    task.elements.next.oninput=taskState;
    duration.elements.minutes.oninput=()=>{
      for(const button of all('[data-min]'))button.setAttribute('aria-pressed',String(Number(button.dataset.min)===duration.elements.minutes.valueAsNumber));
    };
    duration.elements.mode.onchange=()=>{
      const up=duration.elements.mode.value==='up';
      duration.querySelector('.room-flex').hidden=duration.querySelector('label').hidden=duration.elements.minutes.disabled=up;
      duration.querySelector('small').hidden=!up;
    };

    function open(id,preserveDraft=false){
      if(id==='tank'){feed();return;}
      if(!owner&&['task','timer','cup','scene','decor'].includes(id)){
        if(dialog.open)$('#room-alert').textContent='另一页正在使用书房';
        else say('另一页正在使用书房');
        return;
      }
      if(id==='timer'&&phase==='done')id='summary';
      pane=id;
      $('#room-title').textContent=titles[id]||'确认';
      $('#room-title-icon').setAttribute('href','#room-icon-'+id);
      $('#room-alert').textContent='';
      for(const section of all('[data-pane]'))section.hidden=section.dataset.pane!==id;
      if(id==='timer'){
        duration.elements.minutes.value=data.minutes;duration.elements.minutes.oninput();
        duration.elements.mode.value=data.up?'up':'down';duration.elements.mode.onchange();draw();
      }
      scenery.open(id,data);
      if(id==='books'){search.value='';library('favorites');}
      if(id==='task'&&!preserveDraft){
        task.elements.note.value=data.note;task.elements.done.checked=!!data.done;
        task.elements.remember.checked=data.remember!==false;
        task.elements.next.value='';draft=data.todos.slice();renderTasks();taskState();
        $('#room-todos').scrollTop=0;
      }
      if(id==='cup')$('#room-water').checked=!!data.water;
      if(id==='today')records();
      if(id==='radio'||id==='sound'){
        $('#room-bell').checked=!!data.bell;
        syncSound();
        if(id==='radio'){picker.value=radio.state().key;if(!picker.value)picker.selectedIndex=0;selectMode(false);}
      }
      if(id==='summary'){
        panel(id).querySelector('strong').textContent=time(summarySeconds*1000);
        panel(id).querySelector('p').textContent='本轮专注时长 · 今天已完成 '+data.records.filter(r=>r.complete&&date(r.end)===today).length+' 轮';
        $('#room-drink').hidden=!drink;
        const label=panel(id).querySelector('label');label.hidden=!data.note;
        label.querySelector('span').textContent=data.note;$('#room-check').checked=!!data.done;
      }
      panel(id).querySelectorAll('input[type=range]').forEach(paintRange);
      if(!dialog.open)dialog.showModal();
      panel(id).scrollTop=0;
      if(id==='task')task.elements.note.focus();
      else action('close').focus({preventScroll:true});
    }
    function close(){
      scenery.close(pane,data);
      if(phase==='done'){
        if(pane!=='summary'){open('summary');return;}
        reset();
      }
      pane='';dialog.close();
    }
    let cancelConfirm;
    function ask(title,text,choices,cancel){
      open('confirm');cancelConfirm=cancel;
      $('#room-title').textContent=title;
      panel('confirm').querySelector('p').textContent=text;
      const box=panel('confirm').querySelector('div');box.replaceChildren();
      for(const [label,fn] of choices){
        const b=document.createElement('button');b.textContent=label;b.onclick=fn;
        if(!box.childElementCount)b.className='room-primary';
        box.append(b);
      }
    }
    function dismiss(){
      if(pane==='confirm'){cancelConfirm();return;}
      if(pane==='task'&&(task.elements.note.value!==data.note||task.elements.done.checked!==!!data.done||
        task.elements.remember.checked!==(data.remember!==false)||task.elements.next.value.trim()||JSON.stringify(draft)!==JSON.stringify(data.todos))){
        const back=()=>open('task',true);
        ask('保留修改？','任务还有未保存的内容。',[['保存',saveTask],['放弃修改',close],['继续编辑',back]],back);
        return;
      }
      close();
    }
    function saveTask(){
      if(task.elements.next.value.trim())addTask();
      data.todos=draft;
      data.note=task.elements.note.value.trim();data.done=!!data.note&&task.elements.done.checked;
      data.remember=task.elements.remember.checked;save();paper();close();
    }
    task.onsubmit=e=>{e.preventDefault();saveTask();};
    task.elements.note.oninput=()=>{task.elements.done.checked=false;taskState();};
    duration.onsubmit=e=>{
      e.preventDefault();if(phase!=='ready')return;
      data.up=duration.elements.mode.value==='up';
      if(!data.up)data.minutes=duration.elements.minutes.valueAsNumber;
      remaining=limit();save();paper();draw();close();
    };
    dialog.oncancel=e=>{e.preventDefault();dismiss();};
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const rect=dialog.getBoundingClientRect();
      if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dismiss();
    };
    function exit(){
      pane='';dialog.close();
      if(document.fullscreenElement)document.exitFullscreen();
      if(history.state?.fromStudyEntry){history.back();return;}
      // 单独开标签页时没有站内历史，只认本站的音乐馆来源。
      const from=new URL(document.referrer||location.href);
      const target=from.origin===location.origin&&from.pathname===root.dataset.music ? root.dataset.music : root.dataset.workshop;
      if(window.FlyfishNavigator?.enabled)window.FlyfishNavigator.navigate(target);
      else location.assign(target);
    }
    function confirmEnd(leaving){
      const resume=phase==='running';
      if(resume)pause();
      const stay=()=>{close();if(resume)run();};
      const choices=[];
      if(leaving)choices.push(['暂停并离开',exit]);
      choices.push([leaving?'结束并离开':'结束并记录',()=>{
        finish(!!data.up);
        if(leaving)exit();else if(phase!=='done')close();
      }],[leaving?'留在书房':'取消',stay]);
      ask(leaving?'离开书房？':data.up?'完成本轮？':'提前结束？','已专注 '+time(elapsed()*1000)+(data.up?'。':'，提前结束不计完成轮数。'),choices,stay);
    }
    const handlers={
      main,close:dismiss,objects:()=>open('objects'),sound:()=>open('sound'),
      leave:()=>owner&&phase==='running'?confirmEnd(true):exit(),
      full:async()=>{
        try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen();}
        catch{say('当前浏览器无法切换全屏');}
      },
      clear:()=>{task.elements.note.value='';taskState();task.elements.note.focus();},
      add:addTask,
      decor:()=>open('decor'),
      apply:()=>{scenery.apply('scene',data);save();close();},
      place:()=>{scenery.apply('decor',data);save();close();},
      listen:chime,
      manual:()=>selectMode(false),plan:()=>selectMode(true),
      playSet:()=>{
        // A full-set estimate no longer describes time left once playback starts.
        previewSeconds=0;gap.textContent='';
        radio.beginSet(planned);syncSound();panel('radio').scrollTop=0;
      },
      stopSet:()=>{radio.endSet();syncSound();},
      end:()=>confirmEnd(false),
      rest:()=>{close();remaining=300000;until=Date.now()+remaining;change('rest');},
      again:()=>{close();run();},
      wipe:()=>clearHistory('day'),erase:()=>clearHistory('all'),
      yesterday:()=>shiftDay(-1),today:()=>records(),tomorrow:()=>shiftDay(1),
      mute:()=>{radio.pause();ambient.forEach(s=>s.setEnabled(false));stopWind();muted=true;syncSound();$('#room-alert').textContent='音乐和环境音已关闭，本轮结束提示已静音';},
      play:()=>radio.toggle(),prev:()=>radio.step(-1),next:()=>radio.step(1)
    };
    root.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled)return;
      const before=phase;tick();if(before!==phase)return;
      if(b.dataset.open)open(b.dataset.open);
      if(b.dataset.shelf){search.value='';library(b.dataset.shelf);}
      if(b.dataset.min){duration.elements.minutes.value=b.dataset.min;duration.elements.minutes.oninput();}
      if(b.dataset.do)handlers[b.dataset.do]();
    };
    action('full').hidden=!document.fullscreenEnabled;
    document.addEventListener('fullscreenchange',()=>{
      action('full').title=document.fullscreenElement?'退出全屏':'全屏';
      action('full').setAttribute('aria-label',action('full').title);
    },{signal});
    for(const event of ['pointermove','pointerdown','focusin'])root.addEventListener(event,wake,{signal});
    document.addEventListener('visibilitychange',tick,{signal});
    read();draw();paper();
    function activate(){
      if(signal.aborted)return;
      owner=true;read();scenery.restore(data);draw();paper();save();
      say(phase==='paused'?(data.up?'上次已专注 '+time(elapsed()*1000):'上次还剩 '+time(remaining))+'，可继续专注':'');
      if(!data.tips){
        data.tips=true;save();
        const tip='点桌上的物件，或从物件菜单开始';
        say(tip);setTimeout(()=>{if($('#room-msg').textContent===tip)say('');},3800);
      }
    }
    // One writer across tabs. A waiting tab takes over from the saved pause point.
    if(navigator.locks){
      say('如果另一页已打开书房，请先在那里离开');
      const pending=setTimeout(()=>{if(!owner&&!signal.aborted)scenery.restore(data);},200);
      navigator.locks.request(key,{signal},async()=>{
        clearTimeout(pending);activate();
        if(!signal.aborted)await new Promise(resolve=>{release=resolve;});
      }).catch(err=>{if(err.name!=='AbortError'){warn();activate();}});
    }else activate();
    const interval=setInterval(tick,300);
    unmount=()=>{
      if(owner){tick();save();}
      root.onclick=null;
      for(const box of all('.station'))box.replaceChildren();
      picker.replaceChildren();$('#room-mixer').replaceChildren();
      clearInterval(interval);clearTimeout(quietTimer);clearTimeout(feeding);
      stopWind();chimeContext?.close();
      events.abort();release?.();
      if(dialog.open)dialog.close();
      for(const s of ambient)if(!existing.includes(s)&&s.enabled)s.setEnabled(false);
      alertContext?.close();unmount=null;
    };
  }
  document.addEventListener('flyfish:page',init);
  document.addEventListener('flyfish:before-page',()=>unmount?.());
  window.addEventListener('pagehide',()=>unmount?.());
  window.addEventListener('pageshow',init);
  init();
})();
