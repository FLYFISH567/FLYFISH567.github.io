'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

async function checkRoom(){
  const dom=new JSDOM(fs.readFileSync('public/study/index.html','utf8'),{url:'https://blog.test/study/',runScripts:'outside-only'});
  const w=dom.window,doc=w.document;
  const $=selector=>doc.querySelector('#study '+selector),click=selector=>$(selector).click();
  const key='flyfish-study-v1',saved=()=>JSON.parse(w.localStorage.getItem(key));
  const close=()=>click('dialog header button'),start=()=>click('.room-start');
  const moment=new Date();moment.setHours(12,0,0,0);
  let now=+moment;
  w.Date.now=()=>now;
  const advance=seconds=>{now+=seconds*1000;doc.dispatchEvent(new w.Event('visibilitychange'));};
  $('dialog').showModal=function(){this.open=true;};
  $('dialog').close=function(){this.open=false;};
  w.HTMLImageElement.prototype.decode=async()=>{};
  w.FlyfishRadio={
    lists:[{key:'test',name:'Test songs'}],
    state:()=>({key:'test',name:'Test songs',paused:true,volume:.5}),
    beginSet:tracks=>assert.deepEqual(Array.from(tracks,t=>t.id),[0,1]),
    songs:async()=>[44,197,59].map((duration,id)=>({duration,id,name:'Track '+id}))
  };
  const reopen=()=>{
    doc.dispatchEvent(new w.Event('flyfish:before-page'));
    doc.dispatchEvent(new w.Event('flyfish:page'));
  };
  const errors=[];
  w.addEventListener('error',event=>errors.push(event.message));
  try{
    for(const js of ['study-scenery','study'])w.eval(fs.readFileSync('themes/flyfish/source/js/'+js+'.js','utf8'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(saved().buddy,'deer','A first visit shows the reading deer');
    assert.equal($('.room-pal').hidden,false);
    assert.equal($('.room-pal img').getAttribute('src'),'/study/deer.webp');
    assert.equal($('[data-pal=fish]'),null);
    assert.equal($('.spot-timer').getAttribute('aria-label'),'计时器 25:00');
    for(const b of doc.querySelectorAll('#study button[data-scene]')){
      for(const name of [b.dataset.url,b.dataset.alt,b.querySelector('img').dataset.thumb]){
        assert.ok(fs.existsSync('public'+name),name+' is missing');
      }
    }
    click('[data-do=decor]');
    assert.equal($('[data-item=tower]').disabled,false);
    click('[data-pal=none]');close();
    assert.equal($('.room-pal').hidden,false,'Cancel restores the original arrangement');
    click('[data-do=decor]');click('[data-pal=none]');click('[data-do=place]');
    reopen();
    assert.equal($('.room-pal').hidden,true,'An explicit empty desk survives navigation');
    assert.equal(saved().buddy,'none');
    click('.spot-timer');
    assert.equal($('[data-min="25"]').getAttribute('aria-pressed'),'true');
    click('[data-min="45"]');
    assert.equal($('[data-min="45"]').getAttribute('aria-pressed'),'true');
    const minutes=$('#room-duration').elements.minutes;
    minutes.value='10';minutes.dispatchEvent(new w.Event('input'));
    assert.equal($('[data-min][aria-pressed=true]'),null);
    close();
    click('[data-do=decor]');click('#room-unlock');
    assert.equal($('[data-item=boat]').disabled,true);
    click('[data-do=place]');
    click('.spot-task');
    const {note,done}=$('#room-task').elements;
    assert.equal(done.disabled,true);
    assert.equal($('[data-do=add]').disabled,true);
    note.value='   ';note.dispatchEvent(new w.Event('input'));
    assert.equal(done.disabled,true);
    note.value='Read a book';note.dispatchEvent(new w.Event('input'));
    assert.equal(done.disabled,false);
    assert.equal($('#room-count').textContent,'11 / 60');
    click('#room-task input[name=remember]');click('#room-task .room-primary');
    assert.equal(saved().note,'','Opted-out tasks remain in memory only');
    start();start();advance(600);start();
    assert.equal(saved().snapshot.remaining,900000);
    advance(180);start();advance(900);advance(1);
    assert.equal(saved().snapshot,null);
    assert.equal(saved().records.length,1);
    assert.equal(saved().records[0].seconds,1500,'Paused time does not count');
    assert.equal(saved().records[0].complete,true);
    assert.equal(JSON.stringify(saved()).includes('Read a book'),false);
    click('[data-do=rest]');advance(300);
    assert.equal($('.room-start').textContent,'开始专注');
    assert.equal(saved().unlockedSeconds,1500);
    click('[data-do=decor]');
    assert.equal($('[data-item=boat]').disabled,false);
    assert.equal($('[data-item=jar]').disabled,true);
    click('[data-item=boat]');click('[data-do=place]');
    start();advance(240);click('.spot-timer');click('[data-do=end]');click('[data-pane=confirm] button');
    assert.equal(saved().records[1].seconds,240);
    assert.equal(saved().records[1].complete,false);
    assert.equal(saved().item,'boat');
    click('.spot-timer');minutes.value='5';click('#room-duration .room-primary');
    start();advance(59);click('.spot-radio');click('[data-do=plan]');
    await new Promise(resolve=>setImmediate(resolve));
    const manual=$('#room-plan input');
    assert.equal(manual.disabled,true,'Seconds remaining must not round up into an editable minutes field');
    assert.equal($('#room-time-left strong').textContent,'04:01');
    assert.match($('#room-plan small').textContent,/预计 04:01/);
    advance(6);
    assert.equal($('#room-time-left strong').textContent,'03:55');
    assert.equal($('#room-time-gap').textContent,'超出 00:06');
    click('[data-do=playSet]');advance(0);
    assert.equal($('#room-time-gap').textContent,'','Do not compare full program length to the running clock during playback');
    click('#room-time-source');
    assert.equal(manual.disabled,false);
    manual.value='5';manual.dispatchEvent(new w.Event('input'));
    click('#room-plan [type=submit]');
    await new Promise(resolve=>setImmediate(resolve));
    assert.match($('#room-plan small').textContent,/预计 05:00/);
    click('#room-time-source');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal($('#room-time-left strong').textContent,'03:55');
    assert.equal($('.spot-timer').getAttribute('aria-label'),'计时器 03:55','Music cannot adjust the countdown');
    advance(235);
    assert.equal($('#room-time-source').hidden,true);
    assert.equal(manual.disabled,false);
    assert.deepEqual(errors,[]);
    console.log('PASS: study scenes, optional companions and rewards, task privacy, pause, completion, rest, early finish and exact playlist timing.');
  }finally{w.close();}
}
checkRoom().catch(error=>{console.error(error);process.exitCode=1;});
