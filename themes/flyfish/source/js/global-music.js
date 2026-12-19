(() => {
  'use strict';
  const dock=document.querySelector('[data-global-music]'),audio=dock?.querySelector('[data-music-audio]');
  if(!dock||!audio)return;
  const panel=dock.querySelector('#music-controls'),toggle=dock.querySelector('.music-dock-toggle');
  const key='flyfish-music-session',ownerKey='flyfish-music-owner',owner=String(Date.now())+Math.random();
  const icons={play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none"/></svg>',pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="4"/></svg>'};
  let tracks=[],index=0,pending=null,loading=false,playing=false,phase='idle',message='',loop='list',saved=null,seekAfterMetadata=0,selection=0,lastSaved=0,loadVersion=0,loadController=null;
  let trackQuery='',filteredRanks=null;
  const rendered=new WeakMap();
  const sourceCooldowns=new Map(),playlistCache=new Map(),backupOrders=new Map();
  let mediaTrack=null,playIntent=0,bufferTimer=0;
  const previewNote=()=>tracks[index]?.shortAudio?'当前音源约 30 秒，可能是试听片段；可在网易云收听完整版。':'';
  const $=selector=>document.querySelector(selector),$$=selector=>Array.from(document.querySelectorAll(selector));
  const time=value=>{value=Math.max(0,Math.floor(Number(value)||0));return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');};
  const safeURL=value=>{try{const url=new URL(value,location.href);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}};
  const trackIdentity=value=>{try{const url=new URL(value,location.href),id=url.searchParams.get('id'),server=url.searchParams.get('server'),netease=server==='netease'||url.hostname==='music.163.com'&&url.pathname==='/song/media/outer/url';return id&&netease?'netease:'+id.replace(/\.mp3$/,''):id?url.origin+url.pathname+'?server='+(server||dock.dataset.server)+'&id='+id:url.href;}catch{return value;}};
  const parseList=value=>{try{const parsed=JSON.parse(value||'[]');return Array.isArray(parsed)?parsed:[];}catch{return [];}};
  const excludedNeteaseIds=new Set(parseList(dock.dataset.excludedNeteaseIds));
  const defaults={id:dock.dataset.id,server:dock.dataset.server||'netease',api:dock.dataset.api||'',playlist_url:dock.dataset.playlistUrl||'',fallback_apis:parseList(dock.dataset.fallbackApis),name:'我的收藏'};
  const playlists=[];
  for(const entry of parseList(dock.dataset.playlists)){
    if(!entry||!['string','number'].includes(typeof entry.id))continue;
    const id=String(entry.id).trim(),server=String(entry.server||defaults.server),identity=server+':'+id;
    if(!id||playlists.some(item=>item.key===identity))continue;
    playlists.push({...defaults,...entry,id,server,key:identity,name:String(entry.name||'我的收藏'),description:String(entry.description||''),source_url:entry.source_url?safeURL(entry.source_url):''});
  }
  if(!playlists.length)playlists.push({...defaults,key:defaults.server+':'+defaults.id,description:'',source_url:''});
  let active=playlists.find(item=>item.id===defaults.id&&item.server===defaults.server)||playlists[0],requested=null;
  let previousAudioPlaylist=active;
  const pickers=new WeakSet();
  try{saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved){const previous=playlists.find(item=>item.id===saved.playlist&&item.server===(saved.server||defaults.server));if(previous&&!document.querySelector('[data-music-page]'))active=previous;else if(!previous||previous!==active)saved={volume:saved.volume,muted:saved.muted,loop:saved.loop};}}catch{}
  audio.volume=typeof saved?.volume==='number'?Math.max(0,Math.min(1,saved.volume)):.5;
  audio.muted=!!saved?.muted;
  if(['single','shuffle'].includes(saved?.loop))loop=saved.loop;

  // Restore references only. Playback resolves each song against the current playlist.
  const recentKey='flyfish-recent-tracks',queueKey='flyfish-music-queue';
  function loadReferences(storageKey){
    let value;
    try{value=localStorage.getItem(storageKey);}catch{return [];}
    return parseList(value).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&playlists.some(p=>p.key===x.key&&p.server!=='bilibili'));
  }
  let recent=loadReferences(recentKey).slice(0,40),queue=loadReferences(queueKey);
  // A study set only lives in the room. Never write it to the shared queue.
  let studySet=null;
  let view='current',allQuery='',catalog=null,shuffle=[],historyBack=[],sleepUntil=0,sleepTimer;
  function reference(track,target=active){
    return {key:target.key,id:trackIdentity(track.url),name:track.name,artist:track.artist};
  }
  function feedback(text){
    const node=$('.queue-feedback');
    if(node)node.textContent=text;
  }
  function saveQueue(){
    try{localStorage.setItem(queueKey,JSON.stringify(queue));}catch{feedback('无法保存队列，本次更改只在本页有效。');}
    if(view==='queue')showCollection();
  }
  function saveRecent(){
    try{localStorage.setItem(recentKey,JSON.stringify(recent));}catch{feedback('本机存储不可用，记录只在本页保留。');}
    if(view==='recent')showCollection();
  }
  function recordTrack(){
    if(!tracks[index]||active.server==='bilibili')return;
    const ref=reference(tracks[index]);
    recent=[ref,...recent.filter(x=>x.id!==ref.id)].slice(0,40);
    saveRecent();
  }
  async function snapshot(target){
    if(playlistCache.has(target.key))return playlistCache.get(target.key);
    const url=target.backup_playlist_url||target.playlist_url;
    if(!url)return null;
    try{
      const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8000)});
      if(!response.ok)return null;
      const data=await response.json();
      if(!Array.isArray(data))return null;
      const list=normalizeList(data,target);
      if(!playlistCache.has(target.key))playlistCache.set(target.key,list);
      return playlistCache.get(target.key);
    }catch{return null;}
  }
  async function playRef(ref){
    const target=playlists.find(item=>item.key===ref.key);
    const intent=++playIntent;
    const list=target===active&&tracks.length?tracks:playlistCache.get(target.key)||await snapshot(target);
    if(intent!==playIntent)return;
    const position=list?.findIndex(t=>trackIdentity(t.url)===ref.id)??-1;
    if(position<0){message='暂时找不到这首歌，请重新选择。';render();return;}
    if(target!==active||requested&&requested!==target){
      ++loadVersion;loadController?.abort();pending=requested=null;loading=false;
    }
    if(target!==active||!tracks.length)applyList(list,target,position);
    else if(trackQuery&&!filteredRanks?.has(position)){
      setTrackFilter('');
      const page=$('[data-music-page]'),listNode=page?.querySelector('[data-current-collection] .music-playlist');
      if(listNode)filterPageTracks(page,listNode);
      select(position);
    }
    else select(position);
    return play();
  }
  function action(label,run){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.addEventListener('click',run);
    return b;
  }
  function addMenu(row,ref){
    const more=action('•••',()=>{
      const existing=row.querySelector('.track-actions-inline');
      for(const menu of $$('.track-actions-inline')){
        menu.previousElementSibling.setAttribute('aria-expanded','false');menu.remove();
      }
      if(existing)return;
      const menu=document.createElement('div');menu.className='track-actions-inline';
      for(const first of [true,false])menu.append(action(first?'下一首播放':'加入队尾',()=>{
        const old=queue.findIndex(item=>item.id===ref.id);
        if(old>=0)queue.splice(old,1);
        if(first)queue.unshift(ref);else queue.push(ref);
        feedback('已加入队列 · '+ref.name);saveQueue();
        more.click();more.focus({preventScroll:true});render();
      }));
      row.append(menu);more.setAttribute('aria-expanded','true');
      // 只补足操作区被列表下沿裁掉的部分，避免带动整页滚动。
      const list=row.parentElement;
      const overflow=menu.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom;
      if(overflow>0)list.scrollTop+=Math.ceil(overflow);
    });
    more.className='track-more';more.setAttribute('aria-label',ref.name+' 的队列操作');
    more.setAttribute('aria-expanded','false');row.append(more);
  }
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const more=event.target.closest('.music-playlist li')?.querySelector('.track-more[aria-expanded=true]');
    if(more){event.stopPropagation();more.click();more.focus({preventScroll:true});}
  });
  async function showCollection(){
    const box=$('.music-collection');if(!box)return;
    const normal=view==='current',all=view==='all';
    box.hidden=normal;$('[data-current-collection]').hidden=!normal;
    for(const button of $$('[data-collection]'))button.setAttribute('aria-pressed',String(button.dataset.collection===view));
    $('[data-music-count]').hidden=!normal;$('[data-music-playlist-source]').hidden=!normal;
    if(normal)return;
    const list=box.querySelector('ol'),info=box.querySelector('[data-collection-count]');
    list.replaceChildren();
    const input=box.querySelector('input');input.closest('label').hidden=!all;input.value=allQuery;
    box.querySelector('[data-clear-recent]').hidden=view!=='recent'||!recent.length;
    let records=view==='queue'?queue:recent,missing=0;
    if(all){
      info.textContent='正在读取歌单…';
      catalog??=Promise.all(playlists.map(snapshot));
      const lists=await catalog;
      if(!box.isConnected||view!=='all')return;
      list.replaceChildren();
      const terms=allQuery.normalize('NFKC').toLowerCase().trim().split(/\s+/);
      const unique=new Map();
      playlists.forEach((target,i)=>{
        const items=playlistCache.get(target.key)||lists[i];
        if(!items){missing++;return;}
        for(const track of items){
          const text=(track.name+' '+track.artist).normalize('NFKC').toLowerCase();
          if(!terms.every(term=>text.includes(term)))continue;
          const ref=reference(track,target);
          if(!unique.has(ref.id)||target===active)unique.set(ref.id,ref);
        }
      });
      records=[...unique.values()];
      if(missing)catalog=null;
    }
    info.textContent=(records.length?records.length+' 首':all?'没找到匹配的歌曲':view==='queue'?'队列为空，从歌曲旁的 ••• 添加。':'还没有播放记录')+(missing?' · '+missing+' 份歌单未载入，重新选择可重试':'');
    records.forEach((ref,i)=>{
      const target=playlists.find(item=>item.key===ref.key);
      const row=document.createElement('li'),button=action('',()=>{
        if(view==='queue'){queue.splice(i,1);saveQueue();}
        playRef(ref);
      });
      const copy=document.createElement('span'),name=document.createElement('strong'),by=document.createElement('small');
      copy.className='music-track-copy';name.textContent=ref.name;by.textContent=[ref.artist,target.name].filter(Boolean).join(' · ');
      copy.append(name,by);button.append(copy);row.append(button);
      if(view==='queue'){
        const operations=document.createElement('div');operations.className='queue-ops';
        for(const [label,delta] of [['上移',-1],['下移',1],['移除',0]]){
          const b=action(label,()=>{
            queue.splice(i,1);if(delta)queue.splice(i+delta,0,ref);
            saveQueue();render();
            (list.children[i+delta]?.firstElementChild||$('[data-collection=queue]')).focus({preventScroll:true});
          });
          b.disabled=i+delta<0||i+delta>=records.length;operations.append(b);
        }
        row.append(operations);
      }else if(target.server!=='bilibili')addMenu(row,ref);
      list.append(row);
    });
  }
  function syncSleep(){
    clearTimeout(sleepTimer);
    if(sleepUntil&&Date.now()>=sleepUntil){
      sleepUntil=0;stop();
      const video=$('[data-music-video]');
      if(video){video.hidden=true;video.querySelector('[data-music-video-frame]').replaceChildren();}
      document.dispatchEvent(new Event('flyfish:quiet'));
      message='定时已结束，播放已停止。';render();
    }
    const left=Math.max(1,Math.ceil((sleepUntil-Date.now())/60000));
    for(const button of $$('[data-sleep]')){
      button.textContent=sleepUntil?'剩余 '+left+' 分钟':'定时停止';
      button.classList.toggle('has-timer',!!sleepUntil);
      button.nextElementSibling.querySelector('[data-sleep-cancel]').hidden=!sleepUntil;
    }
    if(sleepUntil)sleepTimer=setTimeout(syncSleep,Math.min(30000,sleepUntil-Date.now()));
  }
  function closeTimers(){
    for(const button of $$('[data-sleep][aria-expanded=true]')){
      button.nextElementSibling.hidden=true;
      button.setAttribute('aria-expanded','false');
    }
  }
  function initTimer(button){
    const form=document.createElement('form');
    form.hidden=true;form.className='sleep-options';form.setAttribute('aria-label','设置定时停止');
    form.innerHTML='<div class="sleep-presets">'+[15,30,60].map(n=>'<button type="button" data-minutes="'+n+'">'+n+' 分钟</button>').join('')+'</div>'+
      '<label><input aria-label="自定义分钟数" type="number" inputmode="numeric" min="1" max="1440" step="1" required placeholder="自定义"> 分钟</label>'+
      '<button type="submit">开始计时</button><button type="button" data-sleep-cancel hidden>取消定时</button>';
    button.after(form);
    const input=form.querySelector('input');
    button.onclick=()=>{
      const opening=form.hidden;closeTimers();
      if(opening){form.hidden=false;button.setAttribute('aria-expanded','true');}
    };
    function start(minutes){
      sleepUntil=minutes?Date.now()+minutes*60000:0;
      closeTimers();syncSleep();button.focus({preventScroll:true});
    }
    form.onsubmit=event=>{event.preventDefault();if(form.reportValidity())start(input.valueAsNumber);};
    form.onclick=event=>{
      if(event.target.hasAttribute('data-minutes'))start(Number(event.target.dataset.minutes));
      if(event.target.hasAttribute('data-sleep-cancel'))start(0);
    };
    button.parentElement.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!form.hidden){event.stopPropagation();closeTimers();button.focus();}
    });
  }
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('.listening-tools'))closeTimers();});
  function initTools(){
    for(const el of $$('.listening-tools,.music-views'))el.hidden=false;
    for(const button of $$('[data-sleep]'))if(!button.onclick)initTimer(button);
    syncSleep();view='current';allQuery='';showCollection();
  }
  document.addEventListener('visibilitychange',syncSleep);
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-collection]');
    if(button){view=button.dataset.collection;feedback('');showCollection();}
    if(event.target.closest('[data-clear-recent]')){recent=[];saveRecent();$('[data-collection=recent]').focus();}
  });
  document.addEventListener('input',event=>{
    if(event.target.matches('[data-all-search]')){allQuery=event.target.value;showCollection();}
  });
  document.addEventListener('flyfish:music-scene',async event=>{
    const target=playlists.find(item=>item.id===event.detail.id);
    const intent=++playIntent;
    const list=target&&await snapshot(target);
    if(intent!==playIntent)return;
    if(!list?.length){event.detail.status('配套歌单暂时不可用。');return;}
    setTrackFilter('');view='current';showCollection();
    const page=$('[data-music-page]'),listNode=page?.querySelector('[data-current-collection] .music-playlist');
    if(listNode)filterPageTracks(page,listNode);
    await playRef(reference(list[0],target));
    if(audio.paused)event.detail.status(statusText());
  });

  let lyricLines=[],lyricIndex=-1,lyricVersion=0,lyricUrl='';
  function syncLyrics(){
    if(!lyricLines.length)return;
    const box=$('[data-lyrics]');if(!box)return;
    const i=lyricLines.findLast(line=>line.time<=audio.currentTime);
    const row=i?.row;
    if(row===lyricIndex)return;
    box.querySelector('.active')?.classList.remove('active');
    lyricIndex=row;
    if(!row){box.scrollTop=0;return;}
    row.classList.add('active');
    box.scrollTo?.({top:row.offsetTop-(box.clientHeight-row.offsetHeight)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  async function loadLyrics(file){
    const pane=$('.lyrics-pane'),track=tracks[index],version=++lyricVersion;
    lyricLines=[];lyricIndex=null;lyricUrl=track?.url;
    if(!pane||pane.hidden||!track)return;
    pane.querySelector('[data-lyric-source]').hidden=!!(file||track.lrc||track.lyric);
    const box=pane.querySelector('[data-lyrics]');
    box.textContent='正在读取歌词…';
    try{
      let text=file?await file.text():track.lrc;
      if(!file&&!text){
        const request={credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)};
        if(track.lyric){
          const response=await fetch(track.lyric,request);
          if(!response.ok)throw Error('lyrics');
          text=await response.text();
        }else if(active.server==='netease'&&track.artist&&track.duration){
          const params=new URLSearchParams({track_name:track.name,artist_name:track.artist});
          const response=await fetch('https://lrclib.net/api/search?'+params,request);
          if(!response.ok)throw Error('lyrics');
          const matches=await response.json();
          const normalize=s=>s.normalize('NFKC').trim().toLowerCase();
          const match=matches.find(item=>item.syncedLyrics&&Math.abs(item.duration-track.duration)<=2&&
            normalize(item.trackName)===normalize(track.name)&&normalize(item.artistName)===normalize(track.artist));
          text=match?.syncedLyrics||'';
        }else{box.textContent='暂无歌词来源';return;}
      }
      if(version!==lyricVersion)return;
      const offset=Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
      for(const line of text.split(/\r?\n/)){
        const words=line.replace(/\[[^\]]*\]/g,'').trim();if(!words)continue;
        for(const stamp of line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)){
          const row=document.createElement('p');row.textContent=words;
          lyricLines.push({time:Number(stamp[1])*60+Number(stamp[2])-offset,row});
        }
      }
      if(!lyricLines.length){box.textContent='暂无带时间轴的歌词';return;}
      lyricLines.sort((a,b)=>a.time-b.time);box.replaceChildren(...lyricLines.map(line=>line.row));syncLyrics();
    }catch{if(version===lyricVersion)box.textContent='歌词未能载入，可重新打开或选择本地 LRC。';}
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-lyrics-toggle]');
    if(button){
      const pane=$('.lyrics-pane');pane.hidden=!pane.hidden;
      button.setAttribute('aria-expanded',String(!pane.hidden));loadLyrics();
    }
    if(event.target.closest('[data-lyrics-import]'))$('[data-lyrics-file]').click();
  });
  document.addEventListener('change',event=>{
    if(!event.target.matches('[data-lyrics-file]'))return;
    const file=event.target.files[0];if(file)loadLyrics(file);event.target.value='';
  });

  function save(){
    const track=tracks[index];if(!track||active.server==='bilibili')return;
    try{sessionStorage.setItem(key,JSON.stringify({playlist:active.id,server:active.server,index,time:seekAfterMetadata||audio.currentTime||0,volume:audio.volume,muted:audio.muted,loop,url:track.url,name:track.name,artist:track.artist}));}catch{}
  }
  function sourceURL(){
    const track=tracks[index];let id='';
    try{id=new URL(track?.url||'',location.href).searchParams.get('id')||'';}catch{}
    if(track?.source)return track.source;
    return active.server==='netease'?(/^\d+$/.test(id)?'https://music.163.com/#/song?id='+id:'https://music.163.com/#/playlist?id='+active.id):active.source_url;
  }
  function statusText(){
    if(message)return message;
    if(active.server==='bilibili'){
      if(!tracks.length)return 'B 站收藏夹暂无可点播的曲目。';
      const continuous=$('[data-music-video].is-continuous:not([hidden])');
      if(continuous)return '连播顺序由 B 站收藏夹决定，可在下方查看当前曲目。';
      return active.source_url?'点选曲目可单独播放，点击「连续播放」可收听 B 站收藏夹。':'在下方的 B 站播放器调节进度和音量。播完后可点下一首。';
    }
    if(previewNote()&&!['error','loading','buffering','stopped'].includes(phase))return previewNote();
    return {idle:'选一首歌，慢慢听。',resume:'点击播放，继续上次收听。',loading:'正在载入歌单…',ready:'选一首歌，慢慢听。',playing:'',buffering:'正在缓冲…',paused:'已暂停',stopped:'已停止，进度回到开头。',error:'这首歌暂时无法播放，可换一首或在网易云收听。'}[phase]||'';
  }
  function setTrackFilter(query){
    if(query!==trackQuery){shuffle=[];historyBack=[];}
    trackQuery=query;
    const words=query.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    filteredRanks=words.length?new Map():null;
    if(!filteredRanks)return;
    tracks.forEach((track,position)=>{
      const text=(track.name+' '+track.artist).normalize('NFKC').toLocaleLowerCase();
      if(words.every(word=>text.includes(word)))filteredRanks.set(position,filteredRanks.size);
    });
  }
  function canStep(){
    return !!studySet||queue.length>0|| (filteredRanks?filteredRanks.size>1||(filteredRanks.size===1&&!filteredRanks.has(index)):tracks.length>1);
  }
  function filterPageTracks(page,list){
    const search=page.querySelector('[data-music-search]');
    if(search.value!==trackQuery)search.value=trackQuery;
    const matches=filteredRanks?.size??tracks.length;
    let scene=null;
    for(const row of list.children){
      if(row.classList.contains('music-scene-heading')){
        scene=row;
        scene.hidden=!!filteredRanks;
        continue;
      }
      const position=Number(row.firstElementChild.dataset.musicTrack);
      const rank=filteredRanks?filteredRanks.get(position):position;
      row.hidden=rank===undefined;
      if(!row.hidden){
        row.querySelector('.music-track-number').textContent=String(rank+1).padStart(2,'0');
        if(scene&&scene.textContent===tracks[position].scene)scene.hidden=false;
      }
    }
    search.closest('label').hidden=!tracks.length;
    const count=page.querySelector('[data-music-count]');
    const result=filteredRanks?'匹配 '+matches+' / '+tracks.length+' 首':tracks.length+' 首';
    if(count.textContent!==result)count.textContent=result;
    list.hidden=matches===0;
    const empty=page.querySelector('[data-music-search-empty]');
    empty.textContent=tracks.length?'没找到匹配的歌曲，试试其他歌名或歌手。':'收藏夹暂无曲目。';
    empty.hidden=matches>0;
  }
  function buildPagePlayer(host){
    if(rendered.get(host)===tracks)return;rendered.set(host,tracks);host.replaceChildren();
    const controls=document.createElement('div');controls.className='music-page-player';
    if(active.server==='bilibili'){
      controls.classList.add('is-video');
      const transport=dock.querySelector('.music-transport').cloneNode(true);
      for(const button of transport.querySelectorAll('[data-music-action=loop],[data-music-action=mute]'))button.remove();
      controls.append(transport);
    }else{
      for(const selector of ['.music-seek','.music-time','.music-transport','.music-volume-row'])controls.append(dock.querySelector(selector).cloneNode(true));
    }
    const heading=document.createElement('div');heading.className='music-playlist-heading';heading.textContent='歌单 · '+tracks.length+' 首';
    const list=document.createElement('ol');list.className='music-playlist';list.setAttribute('aria-label','选择歌曲');
    tracks.forEach((track,position)=>{
      if(track.scene&&track.scene!==tracks[position-1]?.scene){const section=document.createElement('li');section.className='music-scene-heading';section.textContent=track.scene;section.setAttribute('role','presentation');list.append(section);}
      const li=document.createElement('li'),button=document.createElement('button'),number=document.createElement('span'),copy=document.createElement('span'),name=document.createElement('strong'),artist=document.createElement('small');
      button.type='button';button.dataset.musicTrack=String(position);button.setAttribute('aria-label','播放 '+track.name+'，'+track.artist);
      number.textContent=String(position+1).padStart(2,'0');number.className='music-track-number';copy.className='music-track-copy';name.textContent=track.name;artist.textContent=track.artist;
      copy.append(name,artist);button.append(number,copy);li.append(button);if(active.server!=='bilibili')addMenu(li,reference(track));list.append(li);
    });
    const page=host.closest('[data-music-page]');
    const inline=page?.querySelector('[data-music-page-controls]');
    if(inline)inline.replaceChildren(controls);else host.append(controls);
    if(!page?.querySelector('[data-music-count]'))host.append(heading);
    host.append(list);
    if(page)filterPageTracks(page,list);
  }
  function mediaSession(){
    if(!navigator.mediaSession||active.server==='bilibili')return;
    const track=tracks[index];
    try{
      if(track&&track!==mediaTrack&&'MediaMetadata' in window){navigator.mediaSession.metadata=new MediaMetadata({title:track.name,artist:track.artist,album:active.name,artwork:track.pic?[{src:track.pic}]:[]});mediaTrack=track;}
      navigator.mediaSession.playbackState=playing?'playing':audio.paused?'paused':'none';
      if(Number.isFinite(audio.duration)&&audio.duration>0&&navigator.mediaSession.setPositionState)navigator.mediaSession.setPositionState({duration:audio.duration,position:Math.min(audio.duration,audio.currentTime||0),playbackRate:audio.playbackRate||1});
    }catch{}
  }
  function render(){
    const lyricButton=$('[data-lyrics-toggle]');
    if(lyricButton){
      lyricButton.hidden=active.server==='bilibili'||!tracks.length;
      if(lyricButton.hidden){$('.lyrics-pane').hidden=true;lyricButton.setAttribute('aria-expanded','false');}
      if(lyricUrl!==tracks[index]?.url)loadLyrics();
    }
    const isVideo=active.server==='bilibili';
    const canPlayCollection=isVideo&&tracks.length>0;
    const isContinuous=isVideo&&!!$('[data-music-video].is-continuous:not([hidden])');
    const track=tracks[index];
    const name=isContinuous?'连续播放':track?.name||saved?.name||active.name;
    const artist=isContinuous?active.name:track?.artist||saved?.artist||active.description;
    dock.dataset.id=active.id;dock.dataset.server=active.server;
    for(const wrapper of $$('[data-music-playlist-picker]'))wrapper.hidden=playlists.length<2;
    for(const picker of $$('[data-music-playlist-select]')){
      if(!pickers.has(picker)){
        picker.replaceChildren();
        for(const item of playlists){
          if(dock.contains(picker)&&item.server==='bilibili')continue;
          const option=document.createElement('option');option.value=item.key;option.textContent=item.name;picker.append(option);
        }
        pickers.add(picker);
      }
      const chosen=requested||active;
      picker.value=dock.contains(picker)&&chosen.server==='bilibili'?previousAudioPlaylist.key:chosen.key;picker.disabled=false;picker.setAttribute('aria-busy',String(loading));
    }
    const loadingText=loading?'正在加载「'+(requested||active).name+'」…':'';
    for(const node of $$('[data-music-playlist-loading-text]'))if(node.textContent!==loadingText)node.textContent=loadingText;
    for(const node of $$('[data-music-playlist-loading]'))node.hidden=!loading;
    for(const shell of $$('.player-shell'))shell.classList.toggle('is-playlist-loading',loading);
    for(const host of $$('[data-player-host]'))host.setAttribute('aria-busy',String(loading));
    const platform={netease:'网易云',kugou:'酷狗',tencent:'QQ音乐',bilibili:'B 站'}[active.server]||'音乐';
    for(const node of $$('[data-music-platform]'))node.textContent=platform+'歌单';
    const duration=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0,current=Math.min(duration||Infinity,Math.max(0,audio.currentTime||0));
    dock.hidden=isVideo;
    dock.classList.toggle('is-playing',playing);
    for(const page of $$('[data-music-page]'))page.classList.toggle('is-playing',playing);
    for(const record of $$('.record'))record.classList.toggle('is-playing',playing);
    for(const node of $$('[data-music-title],[data-track-title]'))node.textContent=name;
    for(const node of $$('[data-music-artist],[data-track-artist]'))node.textContent=artist;
    for(const controls of $$('[data-music-page-controls]'))controls.hidden=isContinuous;
    for(const node of $$('[data-music-status],[data-player-status]')){
      const text=statusText();if(node.textContent!==text)node.textContent=text;
      node.classList.toggle('is-error',phase==='error');
      const inline=node.hasAttribute('data-music-status')||node.closest('.music-studio');
      node.hidden=isVideo?false:inline?!message&&!previewNote()&&!['idle','error','loading','buffering','resume'].includes(phase):!text;
    }
    for(const button of $$('[data-retry-music]')){button.hidden=phase!=='error'||tracks.length>0;button.disabled=loading;}
    for(const placeholder of $$('[data-music-placeholder]')){
      placeholder.hidden=loading;
      if(phase==='error')placeholder.textContent='可以重试，也可以打开原歌单。';
    }
    for(const button of $$('[data-open-music-controls]'))button.hidden=!tracks.length;
    for(const host of $$('[data-player-host]'))if(tracks.length||isVideo)buildPagePlayer(host);
    for(const node of $$('[data-music-elapsed]'))node.textContent=time(current);
    for(const node of $$('[data-music-duration]'))node.textContent=time(duration);
    for(const slider of $$('[data-music-seek]')){slider.disabled=!duration;if(document.activeElement!==slider)slider.value=duration?String(current/duration*100):'0';slider.style.setProperty('--range-fill',duration?String(current/duration*100)+'%':'0%');slider.setAttribute('aria-valuetext',time(current)+' / '+time(duration));}
    for(const slider of $$('[data-music-volume]')){if(document.activeElement!==slider)slider.value=String(audio.volume);slider.style.setProperty('--range-fill',String(audio.volume*100)+'%');}
    for(const node of $$('[data-music-play-icon]'))node.innerHTML=audio.paused?icons.play:icons.pause;
    for(const button of $$('[data-music-action="play"]')){button.disabled=(loading||isVideo)&&!tracks.length;button.setAttribute('aria-label',audio.paused?'播放歌曲':'暂停播放');}
    for(const button of $$('[data-music-action="prev"],[data-music-action="next"]'))button.disabled=!canStep();
    const labels={list:'列表循环',single:'单曲循环',shuffle:'随机播放'};
    for(const node of $$('[data-music-loop]'))node.textContent=labels[loop];
    for(const button of $$('[data-music-action=loop]')){
      button.classList.toggle('is-single',loop!=='list');button.title=labels[loop];
      button.setAttribute('aria-label',button.title+'，点击切换为'+labels[nextMode[loop]]);
      button.querySelector('svg').toggleAttribute('hidden',loop==='shuffle');
      button.querySelector('[data-music-shuffle]').toggleAttribute('hidden',loop!=='shuffle');
    }
    for(const mark of $$('[data-music-single-mark]'))mark.toggleAttribute('hidden',loop!=='single');
    const muted=audio.muted||audio.volume===0;
    for(const button of $$('[data-music-action=mute]')){button.title=muted?'取消静音':'静音';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(muted));button.classList.toggle('is-muted',muted);}
    for(const mark of $$('[data-music-muted-mark]'))mark.toggleAttribute('hidden',!muted);
    for(const waves of $$('[data-music-volume-waves]'))waves.toggleAttribute('hidden',muted);
    for(const button of $$('[data-music-track]')){const selected=!isContinuous&&Number(button.dataset.musicTrack)===index;button.setAttribute('aria-pressed',String(selected));button.classList.toggle('is-current',selected);}
    for(const link of $$('[data-music-source]')){const url=sourceURL();link.hidden=!url;if(url)link.href=url;else link.removeAttribute('href');link.querySelector('[data-music-source-label]').textContent=platform+'收听';link.title=track?track.name+' · 在'+platform+'收听':active.name;link.setAttribute('aria-label',link.title+'（新窗口）');}
    for(const link of $$('[data-music-playlist-source]')){
      link.hidden=isVideo&&!active.source_url;
      link.href=active.server==='netease'?'https://music.163.com/playlist?id='+active.id:active.source_url;
      link.querySelector('span').textContent=canPlayCollection?'连续播放':isVideo?'打开收藏夹':'原歌单';
      link.title=canPlayCollection?'用 B 站收藏夹连续播放，窄屏在新标签页打开':'在'+platform+'打开「'+active.name+'」';
      link.setAttribute('aria-label',canPlayCollection?link.title:link.title+'（新标签页打开）');
    }
    for(const link of $$('.music-library-link'))link.hidden=!!$('[data-music-page]');
    const cover=dock.querySelector('[data-music-cover]');
    if(track?.pic&&cover.getAttribute('src')!==track.pic){cover.hidden=false;cover.src=track.pic;}
    if(!track?.pic){cover.hidden=true;cover.removeAttribute('src');}
    toggle.title=name+' · '+(playing?'正在播放':'已暂停');toggle.setAttribute('aria-label',(panel.hidden?'展开':'收起')+'音乐控制台，'+name);
    mediaSession();
  }
  function select(position,resume=0){
    if(!tracks.length)return;++selection;clearTimeout(bufferTimer);index=(position+tracks.length)%tracks.length;message='';seekAfterMetadata=Math.max(0,Number(resume)||0);
    if(active.server!=='bilibili')audio.src=tracks[index].url;
    phase='ready';playing=false;render();save();
  }
  function normalizeList(data,target){
    if(!Array.isArray(data))return [];
    if(target.server==='bilibili')return data.filter(track=>track&&typeof track.name==='string'&&typeof track.bvid==='string'&&/^BV[0-9A-Za-z]{10}$/.test(track.bvid)).slice(0,1000).map(track=>{
      const part=Number.isInteger(track.part)&&track.part>0?track.part:1;
      const url='https://www.bilibili.com/video/'+track.bvid+'/?p='+part;
      return {name:track.name,artist:String(track.artist||''),bvid:track.bvid,part,url,source:url,scene:String(track.scene||'')};
    });
    return data.map(track=>track&&({...track,name:track.name||track.title,artist:track.artist||track.author})).filter(track=>track&&typeof track.name==='string'&&typeof track.url==='string'&&safeURL(track.url)).slice(0,1000).map(track=>{
      let url=safeURL(track.url);
      if(target.server==='netease'){
        const id=new URL(url).searchParams.get('id')||'';
        if(excludedNeteaseIds.has(Number(id)))return null;
        if(target.audio_api){
          if(!/^\d+$/.test(id))return null;
          url=safeURL(target.audio_api.replaceAll(':id',encodeURIComponent(id)));
          if(!url)return null;
        }
      }
      const previous=playlistCache.get(target.key)?.find(t=>trackIdentity(t.url)===trackIdentity(url));
      return {name:track.name,artist:String(track.artist||''),url,pic:track.pic?safeURL(track.pic):'',source:track.source?safeURL(track.source):'',lrc:typeof track.lrc==='string'?track.lrc:previous?.lrc,lyric:track.lyric?safeURL(track.lyric):previous?.lyric,duration:Number(track.duration)||previous?.duration||0,scene:String(track.scene||previous?.scene||'')};
    }).filter(Boolean);
  }
  function applyList(list,target,start){
    shuffle=[];historyBack=[];
    const switching=target!==active,continuePlaying=switching&&target.server!=='bilibili'&&!audio.paused,current=tracks[index];
    if(start===undefined&&!switching&&current){
      const position=list.findIndex(track=>trackIdentity(track.url)===trackIdentity(current.url));
      if(position>=0){tracks=list;index=position;tracks[index].shortAudio=current.shortAudio;setTrackFilter(trackQuery);render();save();return;}
    }
    const restore=!switching&&!tracks.length?saved:null;
    if(switching){
      save();
      if(target.server==='bilibili'){
        if(active.server!=='bilibili')previousAudioPlaylist=active;
        openPanel(false);
      }
    }
    if(active.server==='bilibili'){
      const video=$('[data-music-video]');
      if(video){video.querySelector('[data-music-video-frame]').replaceChildren();video.hidden=true;}
    }
    if(switching||tracks.length)++playIntent;audio.pause();
    active=target;saved=null;tracks=list;
    setTrackFilter(switching||!tracks.length?'':trackQuery);
    if(!tracks.length){index=0;phase='ready';playing=false;return;}
    const restored=restore?.url?tracks.findIndex(track=>trackIdentity(track.url)===trackIdentity(restore.url)):-1;
    select(start??(restored>=0?restored:0),start===undefined&&restored>=0?restore.time||0:0);
    if(continuePlaying&&start===undefined)play();
  }
  function load(refresh=false,target=requested||active){
    if(pending&&requested===target&&!refresh)return pending;
    const version=++loadVersion;loadController?.abort();const controller=loadController=new AbortController();
    requested=target;loading=true;if(!tracks.length)phase='loading';message='';render();
    const current=()=>version===loadVersion&&!controller.signal.aborted;
    const read=async source=>{
      let url=safeURL(source.replaceAll(':server',encodeURIComponent(target.server)).replaceAll(':type','playlist').replaceAll(':id',encodeURIComponent(target.id)));
      if(!url)return null;
      const endpoint=new URL(url),cooldownKey=endpoint.origin;
      if((sourceCooldowns.get(cooldownKey)||0)>Date.now())return null;
      // Revalidation belongs to the request, never to a separate refresh control.
      if(refresh&&endpoint.origin!==location.origin)endpoint.searchParams.set('_t',String(Date.now()));
      const request=new AbortController(),abort=()=>request.abort();controller.signal.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,6000);
      try{
        const response=await fetch(endpoint.href,{signal:request.signal,credentials:'omit',cache:'no-store'});
        if(response.status===429){const value=response.headers?.get('Retry-After')||'',seconds=Number(value),until=value&&Number.isFinite(seconds)?Date.now()+Math.max(1,seconds)*1000:Date.parse(value);sourceCooldowns.set(cooldownKey,Number.isFinite(until)?until:Date.now()+60000);}
        if(!response.ok)return null;
        const data=await response.json();
        return Array.isArray(data)?normalizeList(data,target):null;
      }catch{return null;}finally{clearTimeout(timer);controller.signal.removeEventListener('abort',abort);}
    };
    const task=(async()=>{
      let ready=false;
      const accept=list=>{if(!current()||!list||(!list.length&&target.server!=='bilibili'))return false;playlistCache.set(target.key,list);ready=true;applyList(list,target);loading=false;render();return true;};
      if(playlistCache.has(target.key))accept(playlistCache.get(target.key));
      // The same-origin snapshot makes every collection selectable even when the public API is slow.
      if((!ready||target.use_backup_order&&!backupOrders.has(target.key))&&target.backup_playlist_url){
        const backup=await read(target.backup_playlist_url);
        if(current()&&target.use_backup_order&&backup?.length){
          backupOrders.set(target.key,new Map(backup.map((track,position)=>[track.url,{position,scene:track.scene}])));
        }
        if(!ready||target.use_backup_order)accept(backup);
      }
      if(!current())return false;
      if(ready&&target.playlist_url===target.backup_playlist_url)return true;
      const sources=[target.playlist_url,target.api,...(Array.isArray(target.fallback_apis)?target.fallback_apis:[])].filter(value=>typeof value==='string'&&value.trim());
      for(const source of [...new Set(sources)]){
        const list=await read(source);if(!current())return false;
        const order=backupOrders.get(target.key);
        if(list&&order){
          for(const track of list)track.scene=order.get(track.url)?.scene??'新增曲目';
          list.sort((a,b)=>(order.get(a.url)?.position??order.size)-(order.get(b.url)?.position??order.size));
        }
        if(accept(list))return true;
      }
      if(!ready){
        if(tracks.length)message='「'+target.name+'」暂时无法载入，当前歌曲继续播放。';
        else{phase='error';message='歌单暂时无法载入，可以重试或打开原歌单。';}
      }
      return ready;
    })();
    pending=task;
    task.finally(()=>{if(version!==loadVersion)return;loading=false;pending=null;requested=null;render();});
    return task;
  }
  function watchBuffer(){
    clearTimeout(bufferTimer);const version=selection;
    bufferTimer=setTimeout(()=>{if(version!==selection||phase!=='buffering')return;audio.pause();playing=false;phase='error';message='音源连接超时，可重试播放、换一首，或在网易云收听。';render();},20000);
  }
  function playBilibili(continuous=false){
    const video=$('[data-music-video]'),track=tracks[index];
    if(!video||!track)return;
    const container=video.querySelector('[data-music-video-frame]');
    const params=new URLSearchParams({bvid:track.bvid,p:track.part,autoplay:'1',danmaku:'0'});
    const src=continuous?active.source_url:'https://player.bilibili.com/player.html?'+params;
    const title=continuous?'B 站收藏夹连续播放':track.artist+'《'+track.name+'》B 站播放器';
    if(container.firstElementChild?.src!==src){
      const frame=document.createElement('iframe');
      frame.src=src;
      frame.title=title;
      frame.allow='autoplay; fullscreen';
      frame.allowFullscreen=true;
      frame.referrerPolicy='strict-origin-when-cross-origin';
      container.replaceChildren(frame);
    }
    const link=video.querySelector('[data-music-video-source]');
    link.href=continuous?src:track.source;
    link.setAttribute('aria-label',continuous?'在 B 站打开连播收藏夹（新标签页）':'在 B 站打开《'+track.name+'》（新标签页）');
    video.classList.toggle('is-continuous',continuous);
    video.querySelector('[data-music-action=next]').hidden=continuous;
    video.hidden=false;
    render();
    video.scrollIntoView?.({block:'nearest'});
  }
  async function play(){
    const intent=++playIntent;
    if(!tracks.length&&!await load())return;
    if(intent!==playIntent)return;
    if(active.server==='bilibili'){playBilibili();return;}
    const version=selection;message='';if(phase==='error')audio.load();phase='buffering';render();watchBuffer();
    try{await audio.play();}catch(error){if(version!==selection||error.name==='AbortError')return;clearTimeout(bufferTimer);playing=false;phase=error.name==='NotAllowedError'?'paused':'error';message=error.name==='NotAllowedError'?'再点击一次播放即可开始收听。':'';render();}
  }
  function stop(){studySet=null;++playIntent;clearTimeout(bufferTimer);audio.pause();try{audio.currentTime=0;}catch{}seekAfterMetadata=0;playing=false;phase='stopped';message='';render();save();}
  const nextMode={list:'single',single:'shuffle',shuffle:'list'};
  function step(direction){
    if(studySet){
      const next=Math.max(0,studySet.position+direction);
      if(next>=studySet.refs.length){
        stop();message='本组播放完毕。';render();return false;
      }
      studySet.position=next;
      playRef(studySet.refs[next]);return true;
    }
    if(direction>0&&queue.length){
      if(document.body.dataset.view==='study'&&queue[0].key.startsWith('bilibili:')){
        message='下一首为 B 站曲目，请前往音乐馆播放。';render();return false;
      }
      const ref=queue.shift();saveQueue();
      playRef(ref);return true;
    }
    if(!tracks.length||filteredRanks?.size===0)return false;
    let next=index+direction;
    if(filteredRanks){
      const queue=[...filteredRanks.keys()],rank=filteredRanks.get(index);
      next=queue[rank===undefined?(direction>0?0:queue.length-1):(rank+direction+queue.length)%queue.length];
    }
    if(loop==='shuffle'&&active.server!=='bilibili'){
      if(direction<0&&historyBack.length){shuffle.push(index);next=historyBack.pop();}
      else{
        const choices=filteredRanks?[...filteredRanks.keys()]:tracks.map((_,i)=>i);
        if(!shuffle.length)shuffle=choices.filter(i=>i!==index);
        if(shuffle.length){
          const pick=Math.floor(Math.random()*shuffle.length);
          next=shuffle.splice(pick,1)[0];
          historyBack.push(index);if(historyBack.length>tracks.length)historyBack.shift();
        }
      }
    }
    select(next);play();return true;
  }
  function openPanel(open){if(open&&!tracks.length&&!pending)load();panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));render();document.dispatchEvent(new CustomEvent('flyfish:music-layout'));}
  document.addEventListener('click',event=>{
    const retryButton=event.target.closest('[data-retry-music]');if(retryButton){load(true);return;}
    const playlistSource=event.target.closest('[data-music-playlist-source]');
    if(playlistSource&&active.server==='bilibili'&&active.source_url&&tracks.length&&window.matchMedia?.('(min-width: 1200px)').matches
      &&!event.defaultPrevented&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
      event.preventDefault();playBilibili(true);return;
    }
    const track=event.target.closest('[data-music-track]');if(track){shuffle=[];historyBack=[];select(Number(track.dataset.musicTrack));play();return;}
    const button=event.target.closest('[data-music-action]');if(!button||button.disabled)return;
    switch(button.dataset.musicAction){
      case 'panel':openPanel(panel.hidden);break;
      case 'close':openPanel(false);toggle.focus();break;
      case 'play':if(!audio.paused)audio.pause();else play();break;
      case 'prev':step(-1);break;
      case 'next':step(1);break;
      case 'mute':if(audio.volume===0){audio.volume=.5;audio.muted=false;}else audio.muted=!audio.muted;render();save();break;
      case 'loop':loop=nextMode[loop];shuffle=[];historyBack=[];render();save();break;
    }
  });
  document.addEventListener('input',event=>{
    if(event.target.matches('[data-music-search]')){
      const page=event.target.closest('[data-music-page]'),list=page.querySelector('[data-current-collection] .music-playlist');
      if(list){setTrackFilter(event.target.value);filterPageTracks(page,list);list.scrollTop=0;render();}
    }
    if(event.target.matches('[data-music-seek]')&&Number.isFinite(audio.duration)&&audio.duration>0){audio.currentTime=audio.duration*Number(event.target.value)/100;render();save();}
    if(event.target.matches('[data-music-volume]')){audio.volume=Math.max(0,Math.min(1,Number(event.target.value)));audio.muted=false;render();save();}
  });
  document.addEventListener('change',event=>{const picker=event.target.closest('[data-music-playlist-select]');if(!picker)return;const target=playlists.find(item=>item.key===picker.value);if(target){view='current';showCollection();++playIntent;load(true,target);}});
  document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!dock.contains(event.target)&&!event.target.closest('[data-music-action]'))openPanel(false);},{passive:true});
  dock.addEventListener('keydown',event=>{if(event.key==='Escape'){openPanel(false);toggle.focus();}});
  audio.addEventListener('loadedmetadata',()=>{const track=tracks[index];if(track){let remote=false;try{const url=new URL(track.url);remote=url.searchParams.get('server')==='netease'||/(^|\.)music\.126\.net$/.test(url.hostname)||/(^|\.)music\.163\.com$/.test(url.hostname);}catch{}track.shortAudio=remote&&audio.duration>=28&&audio.duration<=31&&(!track.duration||track.duration>audio.duration+5);}if(seekAfterMetadata&&Number.isFinite(audio.duration)){audio.currentTime=Math.min(seekAfterMetadata,Math.max(0,audio.duration-.1));seekAfterMetadata=0;}render();});
  audio.addEventListener('play',()=>{phase='buffering';message='';watchBuffer();render();});
  audio.addEventListener('playing',()=>{clearTimeout(bufferTimer);playing=true;phase='playing';message='';recordTrack();try{localStorage.setItem(ownerKey,owner);}catch{}render();save();});
  audio.addEventListener('waiting',()=>{playing=false;phase='buffering';watchBuffer();render();});
  audio.addEventListener('pause',()=>{++playIntent;clearTimeout(bufferTimer);playing=false;if(!['error','stopped'].includes(phase))phase='paused';render();save();});
  audio.addEventListener('error',()=>{clearTimeout(bufferTimer);playing=false;phase='error';message='';render();});
  audio.addEventListener('ended',()=>{if(active.server==='bilibili')return;clearTimeout(bufferTimer);if(studySet||queue.length){step(1);return;}if(tracks[index]?.shortAudio&&loop==='single'){playing=false;phase='paused';message=previewNote();render();save();return;}if(loop==='single'){audio.currentTime=0;play();}else if(!step(1)){playing=false;phase='paused';render();save();}});
  audio.addEventListener('timeupdate',()=>{syncLyrics();render();if(Date.now()-lastSaved>2000){lastSaved=Date.now();save();}});
  audio.addEventListener('volumechange',()=>{render();save();});
  dock.querySelector('[data-music-cover]')?.addEventListener('error',event=>{event.target.hidden=true;});
  document.addEventListener('flyfish:before-page',()=>{studySet=null;closeTimers();openPanel(false);});
  document.addEventListener('flyfish:page',()=>{
    initTools();loadLyrics();const musicPage=$('[data-music-page]');
    if(!musicPage&&(active.server==='bilibili'||requested?.server==='bilibili')){
      load(true,active.server==='bilibili'?previousAudioPlaylist:active);return;
    }
    render();if(musicPage&&!tracks.length&&!pending)load();
  });window.addEventListener('pagehide',save);
  window.addEventListener('storage',event=>{
    if(event.key===queueKey){
      queue=loadReferences(queueKey);
      if(view==='queue')showCollection();
      render();
    }
    if(event.key===ownerKey&&event.newValue!==owner&&!audio.paused){audio.pause();message='已在另一个标签页播放。';render();}
  });
  if(navigator.mediaSession){for(const [action,handler] of Object.entries({play,pause:()=>audio.pause(),stop,previoustrack:()=>{if(canStep())step(-1);},nexttrack:()=>{if(canStep())step(1);},seekbackward:()=>{audio.currentTime=Math.max(0,audio.currentTime-10);},seekforward:()=>{if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+10);}}))try{navigator.mediaSession.setActionHandler(action,handler);}catch{}}
  window.FlyfishRadio={
    lists:playlists.filter(p=>p.server!=='bilibili').map(({name,key})=>({name,key})),
    async songs(key){
      const target=playlists.find(p=>p.key===key&&p.server!=='bilibili');
      if(!target)return [];
      const list=target===active&&tracks.length?tracks:await snapshot(target);
      return (list||[]).map(t=>({...reference(t,target),duration:t.shortAudio?0:t.duration}));
    },
    state:()=>({key:active.key,name:tracks[index]?.name||saved?.name||active.name,artist:tracks[index]?.artist||'',
      paused:audio.paused,volume:audio.muted?0:audio.volume,status:statusText(),sleepUntil,
      set:studySet?(studySet.position+1)+' / '+studySet.refs.length:''}),
    volume(value){audio.muted=false;audio.volume=Number(value);save();render();},
    pause(){++playIntent;audio.pause();},
    play(ref){studySet=null;return playRef(ref);},
    beginSet(refs){
      if(!refs.length||document.body.dataset.view!=='study')return;
      studySet={refs,position:0};return playRef(refs[0]);
    },
    endSet(){if(studySet)stop();},
    toggle(){if(audio.paused)play();else audio.pause();},
    async step(direction){if(tracks.length||await load())step(direction);}
  };
  initTools();if(saved)phase='resume';render();if(document.querySelector('[data-music-page]'))load();
})();
