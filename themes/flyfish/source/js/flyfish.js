(() => {
  'use strict';
  const $ = (selector, scope=document) => scope.querySelector(selector);
  const $$ = (selector, scope=document) => Array.from(scope.querySelectorAll(selector));
  const root=document.documentElement;
  let pageController=new AbortController();
  const pageDisposers=[];
  let readingObserver,codeObserver,sections=[],highlightedSection;
  // 原生年份选择器区分鼠标和键盘聚焦，点击时不出现粗外框。
  document.addEventListener('keydown',event=>{if(event.key==='Tab')root.classList.add('keyboard-navigation');});
  document.addEventListener('pointerdown',()=>root.classList.remove('keyboard-navigation'),{passive:true});
  const storage={get:key=>{try{return localStorage.getItem(key);}catch{return null;}},set:(key,value)=>{try{localStorage.setItem(key,value);}catch{}}};
  if(storage.get('flyfish-theme')==='dark')root.dataset.theme='dark';
  $('.theme-toggle')?.setAttribute('aria-label',root.dataset.theme==='dark'?'切换浅色模式':'切换深色模式');
  const themeMotion=matchMedia('(prefers-reduced-motion:reduce)');
  let themeSwitching=false,themeTransition=null;
  themeMotion.addEventListener('change',()=>{if(themeMotion.matches)themeTransition?.skipTransition();});
  function initLights(){
    // 复用同一光晕，通过事件委托支持筛选和刷新后生成的新卡片。
    const pointerMotion=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)'),signal=pageController.signal;
    let surface=null,frame=0,position=null;
    const reset=()=>{cancelAnimationFrame(frame);frame=0;position=null;if(surface){surface.classList.remove('has-pointer');['--pointer-x','--pointer-y','--parallax-x','--parallax-y'].forEach(name=>surface.style.removeProperty(name));}surface=null;};
    document.addEventListener('pointermove',event=>{
      if(!pointerMotion.matches||root.dataset.effects==='light'||event.pointerType!=='mouse'){reset();return;}
      const next=event.target.closest?.('[data-pointer-light]');
      if(!next){reset();return;}if(next!==surface){reset();surface=next;}
      position={x:event.clientX,y:event.clientY};if(frame)return;
      frame=requestAnimationFrame(()=>{frame=0;if(!position||!surface?.isConnected){reset();return;}const rect=surface.getBoundingClientRect(),x=position.x-rect.left,y=position.y-rect.top;surface.style.setProperty('--pointer-x',`${x}px`);surface.style.setProperty('--pointer-y',`${y}px`);if(surface.classList.contains('sky-cover')&&rect.width&&rect.height){surface.style.setProperty('--parallax-x',`${Math.max(-4,Math.min(4,(x/rect.width-.5)*8))}px`);surface.style.setProperty('--parallax-y',`${Math.max(-3,Math.min(3,(y/rect.height-.5)*6))}px`);}surface.classList.add('has-pointer');});
    },{passive:true,signal});
    document.addEventListener('pointerout',event=>{const related=event.relatedTarget;if(surface&&(!related?.nodeType||!surface.contains(related)))reset();},{signal});
    document.addEventListener('pointerleave',event=>{if(event.target===surface)reset();},{capture:true,signal});
    document.addEventListener('pointercancel',reset,{signal});
    document.addEventListener('blur',reset,{capture:true,signal});
    document.addEventListener('scroll',reset,{capture:true,passive:true,signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();},{signal});
    document.defaultView?.addEventListener('resize',reset,{passive:true,signal});
    document.defaultView?.addEventListener('pagehide',reset,{signal});
    pointerMotion.addEventListener('change',reset,{signal});
    document.addEventListener('flyfish:effectschange',reset,{signal});pageDisposers.push(reset);
  }
  $('.theme-toggle')?.addEventListener('click',async event=>{
    if(themeSwitching)return;
    const button=event.currentTarget,dark=root.dataset.theme!=='dark';
    const applyTheme=()=>{
      root.dataset.theme=dark?'dark':'light';
      storage.set('flyfish-theme',root.dataset.theme);
      button.setAttribute('aria-label',dark?'切换浅色模式':'切换深色模式');
    };
    if(!document.startViewTransition||!root.animate||themeMotion.matches||root.dataset.effects==='light'){
      applyTheme();return;
    }
    // 以按钮中心为圆心，半径覆盖视口最远角；键盘和触屏使用相同起点。
    const rect=button.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const radius=Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)));
    themeSwitching=true;root.classList.add('theme-transition');
    try{
      themeTransition=document.startViewTransition(applyTheme);
      // finished 可能因页面隐藏等原因提前结束，始终清理临时状态。
      const finished=themeTransition.finished.catch(()=>{});
      await themeTransition.ready;
      root.animate({clipPath:[`circle(0px at ${x}px ${y}px)`,`circle(${radius}px at ${x}px ${y}px)`]},
        {duration:600,easing:'cubic-bezier(.4,0,.2,1)',pseudoElement:'::view-transition-new(root)'});
      await finished;
    }catch{
      themeTransition?.skipTransition();applyTheme();
    }finally{
      themeTransition=null;themeSwitching=false;root.classList.remove('theme-transition');
    }
  });
  const menuToggle=$('.menu-toggle'),mainNav=$('#main-nav');
  if(menuToggle&&mainNav){
    function closeMenu(){
      mainNav.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded','false');
    }
    menuToggle.addEventListener('click',()=>{const open=mainNav.classList.toggle('is-open');menuToggle.setAttribute('aria-expanded',String(open));});
    document.addEventListener('click',event=>{
      if(!mainNav.classList.contains('is-open')||menuToggle.contains(event.target))return;
      if(!mainNav.contains(event.target)||event.target.closest('a[href]'))closeMenu();
    });
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||!mainNav.classList.contains('is-open')||$('dialog[open]'))return;
      event.preventDefault();closeMenu();menuToggle.focus({preventScroll:true});
    });
    mainNav.classList.add('nav-ready');
    menuToggle.hidden=false;
  }
  function toast(text){const node=$('.toast');node.textContent=text;node.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.classList.remove('visible'),2400);}
  // 页脚在站内导航时保留，沿用原音乐馆的偏好。
  const blurSwitch=$('.background-blur');
  if(blurSwitch){
    const blurKey='flyfish-music-frost';
    function setBlur(enabled){
      if(enabled)root.dataset.blur='on';else delete root.dataset.blur;
      blurSwitch.setAttribute('aria-checked',String(enabled));
    }
    setBlur(root.dataset.blur==='on');
    blurSwitch.hidden=false;
    blurSwitch.addEventListener('click',()=>{
      const enabled=root.dataset.blur!=='on';
      setBlur(enabled);
      try{localStorage.setItem(blurKey,String(enabled));}
      catch{toast('无法保存背景模糊设置，本次更改只在本页有效。');}
    });
    window.addEventListener('storage',event=>{
      if(event.key===blurKey)setBlur(event.newValue==='true');
    });
  }
  const backTop=$('.back-top'),siteHeader=$('.site-header'),readingProgress=$('.reading-progress');
  let readingBody=$('.article-body:not([hidden])');
  let scrollFrame=0;
  function updateReadingProgress(){
    if(!readingProgress||!readingBody)return;
    const rect=readingBody.getBoundingClientRect(),headerHeight=siteHeader.offsetHeight;
    const available=innerHeight-headerHeight;
    const fraction=rect.height<=available?(rect.bottom<=innerHeight?1:0):Math.max(0,Math.min(1,(headerHeight-rect.top)/(rect.height-available)));
    const current=sections.findLast(({h})=>h.getBoundingClientRect().top<=headerHeight+70)?.a;
    if(current!==highlightedSection){
      highlightedSection?.classList.remove('active');
      highlightedSection?.removeAttribute('aria-current');
      highlightedSection=current;
      if(current){
        current.classList.add('active');
        current.setAttribute('aria-current','location');
        const panel=current.closest('.toc-panel'),bounds=panel.getBoundingClientRect(),link=current.getBoundingClientRect();
        if(link.top<bounds.top||link.bottom>bounds.bottom)panel.scrollTop+=link.top-bounds.top-bounds.height/2;
      }
    }
    readingProgress.style.setProperty('--reading-progress',fraction);
    readingProgress.setAttribute('aria-valuenow',String(Math.round(fraction*100)));
  }
  const updateScroll=()=>{scrollFrame=0;if(backTop)backTop.hidden=window.scrollY<650;siteHeader?.classList.toggle('is-scrolled',window.scrollY>16);updateReadingProgress();};
  const scheduleScroll=()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(updateScroll);};
  window.addEventListener('scroll',scheduleScroll,{passive:true});window.addEventListener('resize',scheduleScroll,{passive:true});
  function initReading(){readingObserver?.disconnect();readingBody=$('.article-body:not([hidden])');if(readingProgress&&$('[data-post-lock]'))readingProgress.hidden=!readingBody;if(readingBody){readingObserver=new ResizeObserver(scheduleScroll);readingObserver.observe(readingBody);}updateScroll();}
  window.addEventListener('pageshow',scheduleScroll);updateScroll();
  backTop?.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
  function imageFailed(img){if(!img.getAttribute('src'))return;if(img.matches('[data-music-cover]')){img.hidden=true;return;}img.classList.add('image-broken');if(!img.closest('#photo-viewer')&&!img.classList.contains('avatar'))img.parentElement?.classList.add('image-error');}
  document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement)imageFailed(event.target);},true);
  function scanImages(scope=document){$$('img',scope).filter(img=>img.complete&&img.getAttribute('src')&&!img.naturalWidth).forEach(imageFailed);}
  function initLibraries(){
  const hub=$('[data-article-hub]');
  if(hub){
    const input=$('input[name=q]',hub),year=$('select[name=year]',hub),cards=$$('[data-post-card]',hub),buttons=$$('[data-topic]',hub);
    const params=new URLSearchParams(location.search);
    const sort=$('select[name=sort]',hub);
    if(sort&&['updated','long','short'].includes(params.get('sort')))sort.value=params.get('sort');
    function orderCards(){
      if(!sort||!cards.length)return;
      const ordered=cards.slice();
      if(sort.value==='updated')ordered.sort((a,b)=>b.dataset.updated-a.dataset.updated);
      if(sort.value==='long'||sort.value==='short')ordered.sort((a,b)=>{
        const x=a.dataset.length,y=b.dataset.length;
        if(!x||!y)return Number(!x)-Number(!y);
        return sort.value==='long'?y-x:x-y;
      });
      cards[0].parentElement.append(...ordered);
    }
    if(sort?.value!=='published')orderCards();
    const search=window.FlyfishSearch,retry=$('[data-fulltext-retry]',hub);
    let fullText=null,loading=false,searchFailed=false;
    async function loadFullText(){
      if(!search||loading||fullText)return;
      loading=true;hub.dataset.searchLoading='true';searchFailed=false;if(retry)retry.hidden=true;
      try{const records=await search.load(hub.dataset.searchIndex);fullText=new Map(records.map(post=>[search.key(post.url),post]));}catch{searchFailed=true;}
      finally{
        loading=false;delete hub.dataset.searchLoading;
        if(hub.isConnected&&!pageController.signal.aborted){apply();hub.dispatchEvent(new Event('flyfish:article-results'));}
      }
    }
    let selected=params.get('topic')||hub.dataset.initialTopic||'';
    let category=hub.dataset.initialCategory||'';
    if(selected.toLowerCase()==='xss')selected='XSS';
    input.value=params.get('q')||'';year.value=params.get('year')||hub.dataset.initialYear||'';
    function apply(updateURL=false){
      const query=input.value.trim().toLocaleLowerCase();let count=0;
      if(query&&search&&!fullText&&!searchFailed)loadFullText();
      const words=query.split(/\s+/).filter(Boolean);
      for(const card of cards){const topics=JSON.parse(card.dataset.topics),record=fullText?.get(search.key(card.dataset.url));const textMatches=!query||(record?search.matches(record,query):words.every(word=>card.dataset.title.includes(word)));const visible=textMatches&&(!selected||topics.includes(selected))&&(!year.value||card.dataset.year===year.value)&&(!category||card.dataset.category.split('|').includes(category));card.hidden=!visible;if(visible)count++;}
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.topic===selected)));
      $('[data-results-count]',hub).textContent=`${selected?selected+' · ':''}${category?category+' · ':''}共 ${count} 篇文章`;
      if(query&&loading)$('[data-results-count]',hub).textContent='正在搜索标题、标签和正文…';
      if(query&&searchFailed)$('[data-results-count]',hub).textContent=`正文搜索暂不可用 · 当前按标题、摘要和标签找到 ${count} 篇`;
      if(retry)retry.hidden=!query||!searchFailed;
      $('[data-no-results]',hub).hidden=count>0||loading;
      const currentButton=buttons.find(b=>b.dataset.topic===selected);if(currentButton?.closest('details'))currentButton.closest('details').open=true;
      if(updateURL){const url=new URL(location.href);for(const key of ['q','topic','year','search','sort'])url.searchParams.delete(key);if(query)url.searchParams.set('q',input.value.trim());if(selected)url.searchParams.set('topic',selected);if(year.value)url.searchParams.set('year',year.value);if(sort&&sort.value!=='published')url.searchParams.set('sort',sort.value);history.replaceState(history.state,'',url);}
    }
    buttons.forEach(button=>button.addEventListener('click',()=>{selected=button.dataset.topic;category='';apply(true);}));
    input.addEventListener('input',()=>apply(true));year.addEventListener('change',()=>apply(true));
    sort?.addEventListener('change',()=>{orderCards();apply(true);});
    $('[data-reset-filters]',hub).addEventListener('click',()=>{if(sort)sort.value='published';orderCards();input.value='';year.value='';selected='';category='';apply(true);});
    retry?.addEventListener('click',loadFullText);
    apply();if(params.has('search'))input.focus();
  }
  const albums=$('[data-album-library]');
  if(albums){
    const buttons=$$('[data-album-category]',albums),cards=$$('[data-album-group]',albums);
    const filteringAnimations=new Map();
    function choose(category,updateURL=false){
      if(!buttons.some(button=>button.dataset.albumCategory===category))category='';
      const animate=updateURL&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
      const previous=new Map(animate?cards.filter(card=>!card.hidden).map(card=>[card,card.getBoundingClientRect()]):[]);
      filteringAnimations.forEach(animation=>animation.cancel());filteringAnimations.clear();
      let count=0;cards.forEach(card=>{
        card.hidden=!!category&&card.dataset.albumGroup!==category;
        if(!card.hidden)count++;
        const url=new URL(card.href);
        if(category)url.searchParams.set('category',category);else url.searchParams.delete('category');
        card.href=url.href;
      });
      if(animate)cards.filter(card=>!card.hidden).forEach(card=>{
        card.classList.remove('motion-pending','motion-enter');
        if(!card.animate)return;
        const before=previous.get(card),after=card.getBoundingClientRect();
        const animation=card.animate(before?[{transform:`translate(${before.left-after.left}px,${before.top-after.top}px)`},{transform:'translate(0,0)'}]:[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:260,easing:'cubic-bezier(.2,.65,.3,1)'});
        filteringAnimations.set(card,animation);animation.onfinish=()=>filteringAnimations.delete(card);
      });
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.albumCategory===category)));
      $('[data-album-count]',albums).textContent=`共 ${count} 本相册`;
      if(updateURL){const url=new URL(location.href);if(category)url.searchParams.set('category',category);else url.searchParams.delete('category');history.replaceState(history.state,'',url);}
    }
    buttons.forEach(button=>button.addEventListener('click',()=>choose(button.dataset.albumCategory,true)));
    choose(new URLSearchParams(location.search).get('category')||'');
    window.addEventListener('popstate',()=>choose(new URLSearchParams(location.search).get('category')||''),{signal:pageController.signal});
  }
  const albumBack=$('[data-album-back]');
  const category=new URLSearchParams(location.search).get('category');
  if(albumBack&&category&&category===albumBack.dataset.albumBack){
    const url=new URL(albumBack.href);
    url.searchParams.set('category',category);
    albumBack.href=url.href;
    albumBack.textContent='← 返回相册集 · '+category;
  }
  const bangumi=$('[data-bangumi]');
  if(bangumi){
    const tabs=$$('[data-watch-status]',bangumi),input=$('[data-watch-search]',bangumi);
    const normalize=value=>value.normalize('NFKC').toLowerCase().trim();
    const shows=$$('[data-show-status]',bangumi).map(card=>({card,title:normalize($('h2',card).textContent)}));
    let status;
    function renderWatchlist(updateURL=false){
      const words=normalize(input.value).split(/\s+/).filter(Boolean);
      let count=0;
      for(const {card,title} of shows){
        card.hidden=(status!=='all'&&card.dataset.showStatus!==status)||!words.every(word=>title.includes(word));
        if(!card.hidden)count++;
      }
      tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.watchStatus===status)));
      $('.watch-count',bangumi).textContent=`共 ${count} 部`;
      $('[data-watch-empty]',bangumi).hidden=count!==0;
      if(updateURL){
        const url=new URL(location.href),query=input.value.trim();
        if(status==='watching')url.searchParams.delete('status');else url.searchParams.set('status',status);
        if(query)url.searchParams.set('q',query);else url.searchParams.delete('q');
        history.replaceState(history.state,'',url);
      }
    }
    function restoreWatchlist(){
      const params=new URLSearchParams(location.search),saved=params.get('status');
      status=tabs.some(tab=>tab.dataset.watchStatus===saved)?saved:'watching';
      input.value=params.get('q')||'';
      renderWatchlist();
    }
    $('[data-watch-controls]',bangumi).hidden=false;
    tabs.forEach(tab=>tab.addEventListener('click',()=>{status=tab.dataset.watchStatus;renderWatchlist(true);}));
    input.addEventListener('input',()=>renderWatchlist(true));
    window.addEventListener('popstate',restoreWatchlist,{signal:pageController.signal});
    restoreWatchlist();
  }
  }
  // 大图使用浏览器原生对话框，Escape、焦点恢复与键盘导航都可用。
  const viewer=$('#photo-viewer');let gallery=[],photoIndex=0,photoRequest=0,photoTimer=0,photoAnimation;
  const photoShare=$('[data-photo-share]',viewer);
  function displayPhoto(index){
    photoIndex=Math.max(0,Math.min(gallery.length-1,index));const photo=gallery[photoIndex];
    const img=$('img',viewer),stage=$('.viewer-stage',viewer),status=$('.viewer-status',viewer),request=++photoRequest;
    clearTimeout(photoTimer);photoAnimation?.cancel();
    stage.setAttribute('aria-busy','true');status.hidden=false;status.textContent='正在载入照片…';
    $('.viewer-controls p',viewer).textContent=`${photo.caption.replace(/ · \d+ \/ \d+$/,'')} · ${photoIndex+1} / ${gallery.length}`;
    $$('[data-photo-step]',viewer).forEach(b=>b.disabled=Number(b.dataset.photoStep)<0?photoIndex===0:photoIndex===gallery.length-1);
    if(photoShare){
      photoShare.hidden=!photo.permalink;
      $('[data-photo-share-fallback]',photoShare).hidden=true;
      $('[data-photo-share-status]',photoShare).textContent='';
    }
    const next=new Image();
    const failed=()=>{
      if(request!==photoRequest)return;
      ++photoRequest;clearTimeout(photoTimer);stage.setAttribute('aria-busy','false');
      img.removeAttribute('src');img.alt='';status.hidden=false;status.textContent='这张照片暂时无法加载，可以切换其他照片。';
    };
    next.onload=()=>{
      if(request!==photoRequest)return;
      clearTimeout(photoTimer);img.classList.remove('image-broken');img.src=photo.url;img.alt=photo.caption;
      stage.setAttribute('aria-busy','false');status.hidden=true;
      if(img.animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches)photoAnimation=img.animate([{opacity:0,transform:'scale(.985)'},{opacity:1,transform:'scale(1)'}],{duration:240,easing:'ease-out'});
    };
    next.onerror=failed;photoTimer=setTimeout(failed,12000);next.src=photo.url;
  }
  // Keep native vertical scrolling and pinch zoom. Only a single finger on the photo can change it.
  if(viewer){
    let swipe;
    const cancelSwipe=()=>{swipe=null;};
    viewer.addEventListener('touchstart',event=>{
      swipe=event.touches.length===1&&event.target.closest('.viewer-stage')&&!(window.visualViewport?.scale>1)
        ?event.touches[0]:null;
    },{passive:true});
    viewer.addEventListener('touchcancel',cancelSwipe);
    viewer.addEventListener('close',cancelSwipe);
    viewer.addEventListener('touchend',event=>{
      const start=swipe,end=event.changedTouches[0];
      cancelSwipe();
      if(!start||!end||event.touches.length||window.visualViewport?.scale>1)return;
      const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
      if(Math.abs(dx)<44||Math.abs(dx)<Math.abs(dy)*1.4)return;
      const next=photoIndex+(dx<0?1:-1);
      if(next>=0&&next<gallery.length)displayPhoto(next);
    },{passive:true});
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[data-lightbox]');
    if(link){
      if(link.hasAttribute('data-photo-permalink')&&(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey))return;
      event.preventDefault();
      const links=$$('a[data-lightbox]').filter(a=>a.dataset.lightbox===link.dataset.lightbox);
      gallery=links.map(a=>({
        url:a.href,caption:a.dataset.caption||$('img',a)?.alt||'照片',
        permalink:a.hasAttribute('data-photo-permalink')?new URL('#'+a.id,location.origin+location.pathname).href:''
      }));
      displayPhoto(links.indexOf(link));viewer.showModal();document.body.classList.add('dialog-open');return;
    }
    const trigger=event.target.closest('.article-image-zoom');
    if(trigger){
      const images=$$('.article-image-zoom img');
      gallery=images.map(img=>({url:img.currentSrc||img.src,caption:img.alt||'文章图片'}));
      displayPhoto(images.indexOf($('img',trigger)));
      viewer.showModal();document.body.classList.add('dialog-open');
    }
  });
  $('.viewer-close',viewer)?.addEventListener('click',()=>viewer.close());
  viewer?.addEventListener('close',()=>{
    ++photoRequest;clearTimeout(photoTimer);photoAnimation?.cancel();
    document.body.classList.remove('dialog-open');$('img',viewer).removeAttribute('src');
    $('.viewer-stage',viewer).setAttribute('aria-busy','false');$('.viewer-status',viewer).hidden=true;
  });
  viewer?.addEventListener('click',event=>{if(event.target===viewer)viewer.close();});
  $$('[data-photo-step]',viewer).forEach(b=>b.addEventListener('click',()=>displayPhoto(photoIndex+Number(b.dataset.photoStep))));
  $('[data-copy-photo-link]',viewer)?.addEventListener('click',async()=>{
    const photo=gallery[photoIndex];
    if(!photo?.permalink)return;
    const status=$('[data-photo-share-status]',photoShare);
    try{
      await navigator.clipboard.writeText(photo.permalink);
      if(viewer.open&&gallery[photoIndex]===photo)status.textContent='照片链接已复制';
    }catch{
      if(!viewer.open||gallery[photoIndex]!==photo)return;
      const fallback=$('[data-photo-share-fallback]',photoShare),input=$('input',fallback);
      fallback.hidden=false;input.value=photo.permalink;
      status.textContent='请手动复制照片链接';
      input.focus();input.select();
    }
  });
  viewer?.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'){event.preventDefault();displayPhoto(photoIndex-1);}if(event.key==='ArrowRight'){event.preventDefault();displayPhoto(photoIndex+1);}});
  function initArticle(scope=document){
  codeObserver?.disconnect();sections=[];highlightedSection=null;
  if(viewer?.showModal){
    $$('.reading-panel .article-body img',scope).forEach((img,index)=>{
      if(img.closest('a,button')||!img.getAttribute('src'))return;
      const image=img.closest('picture')||img,button=document.createElement('button');
      button.type='button';button.className='article-image-zoom';
      button.setAttribute('aria-label','放大'+(img.alt.trim()||'文章图片 '+(index+1)));
      button.setAttribute('aria-haspopup','dialog');
      image.before(button);button.append(image);
    });
  }
  // 复制仅提取代码列，避免把 Hexo 的行号一起复制。
  $$('figure.highlight',scope).forEach(figure=>{if($('.code-tools',figure))return;const tools=document.createElement('div');tools.className='code-tools';const language=document.createElement('span');language.textContent=figure.className.replace('highlight','').trim()||'CODE';const button=document.createElement('button');button.type='button';button.textContent='复制代码';tools.append(language,button);figure.prepend(tools);button.addEventListener('click',async()=>{const lines=$$('.code .line',figure);const code=lines.length?lines.map(line=>line.textContent).join('\n'):$('.code pre',figure)?.textContent||$('pre',figure)?.textContent||'';try{await navigator.clipboard.writeText(code);toast('代码已复制');}catch{toast('暂时无法复制，请手动选择代码。');}});});
  const article=$('.article-body:not([hidden])');
  for(const el of $$('[data-reading-mode],[data-reading-estimate]'))el.hidden=!article;
  if(!article&&document.body.classList.contains('reading-mode'))setReadingMode(false);
  if(article){const fit=()=>article.style.setProperty('--code-width',Math.max(140,article.clientWidth-55)+'px');fit();codeObserver=new ResizeObserver(fit);codeObserver.observe(article);
    const links=new Map($$('.toc-nav a[href^="#"]').map(a=>[decodeURIComponent(a.hash.slice(1)),a]));
    sections=$$('h1[id],h2[id],h3[id],h4[id]',article).map(h=>({h,a:links.get(h.id)})).filter(item=>item.a);
  }
  }
  function setReadingMode(enabled){
    document.body.classList.toggle('reading-mode',enabled);
    const button=$('[data-reading-mode]');
    if(button){
      const focused=document.activeElement===button;
      // The panel has a transform during navigation. Keep the exit control in the viewport.
      (enabled?document.body:$('.article-heading .post-meta')).append(button);
      if(focused)button.focus({preventScroll:true});
      button.textContent=enabled?'退出阅读':'阅读模式';
      button.setAttribute('aria-pressed',String(enabled));
    }
    scheduleScroll();
  }
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-reading-mode]'))setReadingMode(!document.body.classList.contains('reading-mode'));
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&document.body.classList.contains('reading-mode')&&!$('dialog[open]')){
      setReadingMode(false);
      $('[data-reading-mode]')?.focus({preventScroll:true});
    }
  },true);
  function initializePage(){
    initLights();initLibraries();initArticle();initReading();scanImages();
  }
  document.addEventListener('flyfish:before-page',()=>{
    if(document.body.classList.contains('reading-mode'))setReadingMode(false);
    pageController.abort();pageDisposers.splice(0).forEach(dispose=>dispose());
    readingObserver?.disconnect();sections=[];highlightedSection=null;codeObserver?.disconnect();
    if(viewer?.open)viewer.close();gallery=[];++photoRequest;clearTimeout(photoTimer);photoAnimation?.cancel();
  });
  document.addEventListener('flyfish:page',()=>{pageController=new AbortController();initializePage();});
  document.addEventListener('flyfish:article-content',event=>{
    if($('.article-body[hidden]',event.target)&&viewer?.open)viewer.close();
    initArticle(event.target);initReading();scanImages(event.target);
  });
  initializePage();
})();
