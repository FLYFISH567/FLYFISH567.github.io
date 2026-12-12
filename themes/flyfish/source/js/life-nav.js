(() => {
  'use strict';
  let cleanup=()=>{};
  function initialize(event){
    cleanup();
    const nav=document.querySelector('.life-nav, .article-browse, .briefing-categories, .sidebar-moment-tabs');
    if(!nav)return;
    const lifecycle=new AbortController();let disposed=false,resizeObserver,selectionObserver;
    const links=Array.from(nav.querySelectorAll('a'));
    let active=nav.querySelector('[aria-current], [aria-pressed=true]');
    if(!active)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let animation,placed='';
    const indicator=document.createElement('span');
    indicator.className='section-nav-indicator';
    indicator.setAttribute('aria-hidden','true');
    nav.prepend(indicator);
    function frame(link){
      const rect=link.getBoundingClientRect(),origin=nav.getBoundingClientRect();
      const x=rect.left-origin.left+(nav.scrollLeft||0);
      return {transform:`translate(${x}px,${rect.top-origin.top}px)`,width:`${rect.width}px`,height:`${rect.height}px`};
    }
    function place(){
      if(disposed||nav.hidden)return;
      // 直接打开某个资讯分类或缩窄窗口时，只横移分类栏，保留页面滚动位置。
      if(nav.scrollWidth>nav.clientWidth){
        const left=active.offsetLeft-4,right=active.offsetLeft+active.offsetWidth+4;
        if(left<nav.scrollLeft)nav.scrollLeft=left;
        else if(right>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=right-nav.clientWidth;
      }
      const next=frame(active);
      const signature=JSON.stringify(next);
      if(signature===placed)return;
      placed=signature;
      animation?.cancel();
      Object.assign(indicator.style,next);
    }
    function slideFrom(from){
      if(from && from!==active && !reduced.matches && document.documentElement.dataset.effects!=='light' && indicator.animate){
        animation=indicator.animate([frame(from),frame(active)],{duration:300,easing:'cubic-bezier(.2,.7,.3,1)'});
      }
    }
    nav.classList.add('has-tab-indicator');place();
    if(links.length){
      const key='flyfish-life-tab';
      let previous=null;
      // 只接续当前标签页刚刚发生的栏目切换，不拦截链接。
      try{
        previous=JSON.parse(sessionStorage.getItem(key)||'null');
        sessionStorage.removeItem(key);
      }catch{}
      const from=links.find(link=>link.pathname===previous?.tab);
      const age=Date.now()-previous?.time;
      if(from && previous.to===location.pathname && age>=0 && age<4000 &&
        (event?.type==='flyfish:page'||performance.getEntriesByType('navigation')[0]?.type==='navigate')){
        slideFrom(from);
      }
      nav.addEventListener('click',event=>{
        const link=event.target.closest('a');
        if(!links.includes(link)||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download')||reduced.matches)return;
        if(link===active)return;
        try{sessionStorage.setItem(key,JSON.stringify({tab:active.pathname,to:link.pathname,time:Date.now()}));}catch{}
      });
    }else{
      // 页内切换由各组件更新选中状态，滑块只跟随最终结果。
      selectionObserver=new MutationObserver(()=>{
        const next=nav.querySelector('[aria-pressed=true]');
        if(nav.hidden||!next||next===active)return;
        const old=placed && active;
        active=next;
        place();
        if(old)slideFrom(old);
      });
      selectionObserver.observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
    }
    if('ResizeObserver' in window){resizeObserver=new ResizeObserver(place);resizeObserver.observe(nav);}
    document.fonts?.ready.then(place);
    reduced.addEventListener('change',()=>{animation?.cancel();place();},{signal:lifecycle.signal});
    window.addEventListener('pageshow',event=>{if(event.persisted)place();},{signal:lifecycle.signal});
    window.addEventListener('pagehide',()=>animation?.cancel(),{signal:lifecycle.signal});
    cleanup=()=>{disposed=true;animation?.cancel();resizeObserver?.disconnect();selectionObserver?.disconnect();lifecycle.abort();};
  }
  document.addEventListener('flyfish:before-page',()=>cleanup());
  document.addEventListener('flyfish:page',initialize);
  initialize();
})();
