'use strict';
const fs=require('fs'),assert=require('assert/strict'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('themes/flyfish/source/js/navigation.js','utf8');
const html=(name)=>`<!doctype html><title>${name}</title><meta name="description" content="${name}"><link rel="canonical" href="http://localhost/${name}/"><body data-view="${name}"><header><nav id="main-nav"><a href="/${name}/" aria-current="page">${name}</a></nav></header><main id="main" data-page-content><h1>${name}</h1></main></body>`;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const dom=new JSDOM(html('music'),{url:'http://localhost/music/',runScripts:'outside-only'}),w=dom.window,doc=w.document;
 const audio=doc.createElement('audio');doc.body.append(audio);let before=0,after=0,scrolls=[],calls=[];
 w.scrollTo=position=>scrolls.push(position);w.requestAnimationFrame=fn=>fn();w.fetch=async url=>{calls.push(url);return {ok:true,headers:{get:()=> 'text/html; charset=utf-8'},text:async()=>html(new URL(url).pathname.split('/')[1])};};
 doc.addEventListener('flyfish:before-page',()=>before++);doc.addEventListener('flyfish:page',()=>after++);w.eval(source);
 const click=(href,extra={})=>{const a=doc.createElement('a');a.href=href;if(extra.target)a.target=extra.target;if(extra.download)a.download=extra.download;doc.body.append(a);const ev=new w.MouseEvent('click',{bubbles:true,cancelable:true,button:0,...extra});let prevented;doc.addEventListener('click',event=>{prevented=event.defaultPrevented;event.preventDefault();},{once:true});a.dispatchEvent(ev);a.remove();return {defaultPrevented:prevented,preventDefault(){}};};
 assert.equal(w.FlyfishNavigator.enabled,true,'Navigation starts without a music player or playlist');assert.equal(w.history.state.flyfish,true);const state=w.history.state;w.FlyfishNavigator.enable();assert.equal(w.history.state,state,'Repeated enable is a no-op');
 assert.ok(click('/about/').defaultPrevented);await flush();assert.equal(w.location.pathname,'/about/');assert.equal(doc.querySelector('h1').textContent,'about');assert.equal(doc.title,'about');assert.equal(doc.querySelector('audio'),audio);assert.equal(before,1);assert.equal(after,1);assert.equal(doc.querySelector('main'),doc.activeElement);assert.equal(doc.querySelector('meta[name=description]').content,'about');
 for(const [href,extra] of [['https://elsewhere.test/',{}],['/album/',{ctrlKey:true}],['/about/#anchor',{}],['/photo.png',{}],['/album/',{target:'_blank'}],['/file.html',{download:'file.html'}]]){const ev=click(href,extra);assert.equal(ev.defaultPrevented,false);ev.preventDefault();}
 // Filters replace the URL in place; leaving the page must retain its current URL for history recovery.
 w.history.replaceState(null,'','/about/?tab=wish');await w.FlyfishNavigator.navigate('/album/');assert.equal(doc.querySelector('audio'),audio);
 w.fetch=async()=>{throw Error('offline');};assert.equal(await w.FlyfishNavigator.navigate('/bad/'),false);assert.equal(doc.querySelector('h1').textContent,'album');assert.equal(w.location.pathname,'/album/');assert.equal(doc.querySelector('.navigation-notice').hidden,false);assert.ok(doc.querySelector('.navigation-notice a').hasAttribute('data-no-navigation'));assert.equal(doc.documentElement.classList.contains('is-navigating'),false);
 // Resolve an older fetch last, even when a server ignores AbortSignal.
 const waiting=new Map();w.fetch=url=>new Promise(resolve=>waiting.set(new URL(url).pathname,resolve));
 const first=w.FlyfishNavigator.navigate('/life/'),second=w.FlyfishNavigator.navigate('/essay/');
 const response=name=>({ok:true,headers:{get:()=> 'text/html'},text:async()=>html(name)});
 waiting.get('/essay/')(response('essay'));await second;waiting.get('/life/')(response('life'));await first;assert.equal(doc.querySelector('h1').textContent,'essay');assert.equal(w.location.pathname,'/essay/');assert.equal(doc.querySelector('audio'),audio);assert.equal(doc.querySelector('.navigation-notice').hidden,true);assert.equal(before,3);assert.equal(after,3);
 w.fetch=async()=>response('album');w.history.back();await new Promise(resolve=>w.addEventListener('popstate',resolve,{once:true}));await flush();assert.equal(doc.querySelector('h1').textContent,'album');assert.equal(doc.querySelector('audio'),audio);assert.equal(scrolls.at(-1).top,0);
 Object.defineProperty(w,'scrollY',{get:()=>321});w.dispatchEvent(new w.PageTransitionEvent('pagehide'));assert.equal(w.history.state.flyfishScroll.y,321);w.dispatchEvent(new w.PageTransitionEvent('pageshow',{persisted:true}));assert.equal(scrolls.at(-1).top,321,'BFCache return restores native-exit scroll');
 // Cancelling during asset preparation must not commit late or associate comments with an abandoned page.
 let releaseAssets;w.fetch=async()=>response('pending');w.FlyfishPageAssets={prepare:()=>new Promise(resolve=>releaseAssets=resolve)};const pending=w.FlyfishNavigator.navigate('/pending/');await flush();await new Promise(resolve=>setTimeout(resolve,270));assert.equal(doc.querySelector('h1').textContent,'album');assert.equal(doc.querySelector('[data-page-content]').getAttribute('aria-busy'),'true');assert.equal(doc.querySelector('.navigation-pending').hidden,false);
 w.FlyfishPageAssets.prepare=async()=>{};w.fetch=async()=>response('newest');const newest=w.FlyfishNavigator.navigate('/newest/');assert.equal(await newest,true);releaseAssets();assert.equal(await pending,false);assert.equal(doc.querySelector('h1').textContent,'newest');assert.equal(doc.querySelector('[data-page-content]').hasAttribute('aria-busy'),false);assert.equal(doc.querySelector('.navigation-pending').hidden,true);assert.equal(doc.querySelector('audio'),audio);
 // Repeated visits to one URL need separate return states. Keep them out of history.state.
 let draft='first',restored;
 doc.addEventListener('flyfish:before-page',e=>{e.detail.position.testDraft=draft;});
 doc.addEventListener('flyfish:page',e=>{restored=e.detail.position?.testDraft;});
 const back=async()=>{w.history.back();await new Promise(resolve=>w.addEventListener('popstate',resolve,{once:true}));await flush();};
 await w.FlyfishNavigator.navigate('/articles/');
 draft='one';await w.FlyfishNavigator.navigate('/about/');
 draft='two';await w.FlyfishNavigator.navigate('/articles/');
 assert.equal(restored,undefined,'An ordinary navigation starts fresh');
 draft='three';await w.FlyfishNavigator.navigate('/shelf/');
 await back();assert.equal(restored,'three');
 assert.equal(JSON.stringify(w.history.state).includes('testDraft'),false);
 await back();assert.equal(restored,'two');
 await back();assert.equal(restored,'one');
 dom.window.close();console.log('PASS: same-document navigation, audio identity, native exclusions, per-visit history, delayed feedback, overlapping asset waits and cancelled late-commit protection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
