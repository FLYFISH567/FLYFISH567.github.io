'use strict';
// Integration checks against the pre-refactor content inventory and generated site.
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const assert=require('assert/strict');
const cheerio=require('cheerio');
const root=path.resolve(__dirname,'..');
const output=path.resolve(root,process.argv[2]||'public');
const baseline=JSON.parse(fs.readFileSync(path.join(root,'tools/fixtures/content-baseline.json'),'utf8'));
// 用户明确要求移除测试文章；原件仍保存在重构前备份中。
const removedTest={file:'source/_posts/help.md',source:'_posts/help.md',route:'article/help/index.html'};
const expectedPosts=baseline.posts.filter(post=>post.source!==removedTest.source);
const load=relative=>cheerio.load(fs.readFileSync(path.join(output,relative),'utf8'));
for(const [file,hash] of Object.entries(baseline.hashes)){
  if(file==='source/_data/about.yml') continue; // 个人页内容按本次需求调整。
  const original=path.join(root,file);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(original)).digest('hex'),hash,`Source changed: ${file}`);
}
for(const post of expectedPosts){
  const $=load(post.path+'index.html');
  assert.equal($('.article-heading h1').text().trim(),post.title,`Missing article: ${post.path}`);
  const published=$('.article-heading time').first().attr('datetime');
  assert.ok(Math.abs(Date.parse(published)-Date.parse(post.date))<1000,`Date changed: ${post.title}; actual ${published}, expected ${post.date}`);
  assert.ok($('.article-body').length,`Missing body: ${post.title}`);
}
const articlePath=url=>decodeURIComponent(new URL(url,'http://localhost').pathname);
const hub=load('articles/index.html');
const hubPaths=hub('[data-post-card]').map((_,card)=>articlePath(hub(card).attr('data-url'))).get();
for(const post of expectedPosts){
  assert.ok(hubPaths.includes('/'+post.path),`Article hub is missing ${post.title}`);
}
const cardURLs=file=>{const $=load(file);return $('.post-card').map((_,el)=>$(el).attr('data-url')).get();};
const march=cardURLs('archives/2026/03/index.html'),marchNext=cardURLs('archives/2026/03/page/2/index.html');
const april=cardURLs('archives/2026/04/index.html');
assert.equal(april.length,1,'April shows its one published article');
assert.ok(march.length&&marchNext.length&&march.every(url=>!marchNext.includes(url)&&!april.includes(url)),'Archive months and pages do not repeat articles');
const archiveLinks=load('archives/index.html')('.archive-months a').toArray().map(a=>a.attribs.href);
assert.ok(archiveLinks.includes('/archives/')&&archiveLinks.includes('/archives/2026/04/'));
for(const route of ['archives/page/2/','archives/2026/03/','archives/2026/03/page/2/']){
  const $=load(route+'index.html');
  assert.deepEqual($('.archive-months a').toArray().map(a=>a.attribs.href),archiveLinks,route);
  assert.equal($('.archive-months [aria-current]').attr('href'),'/'+route.replace(/page\/\d+\/$/,''),route);
}
const sql=cardURLs('tags/SQL注入/index.html'),sqlNext=cardURLs('tags/SQL注入/page/2/index.html');
assert.ok(sql.length&&sqlNext.length&&sql.every(url=>!sqlNext.includes(url)),'Tag pages contain distinct articles');
for(const directory of ['categories','tags']){
  const $=load(directory+'/index.html');
  assert.ok($('.article-terms a').length);
  assert.equal($('.post-card').length,0);
}
for(const section of ['articles','archives','categories','tags']){
  const $=load(section+'/index.html');
  assert.equal($('.article-browse-heading + .article-browse').length,1);
  assert.equal($('.article-browse [aria-current="page"]').attr('href'),'/'+section+'/');
}
const tagIndex=load('tags/index.html');
const xssTerm=tagIndex('.article-terms a').filter((_,link)=>tagIndex(link).find('span').text().toLowerCase()==='xss');
assert.equal(xssTerm.length,1,'Tag index lists one XSS entry');
assert.equal(xssTerm.attr('href'),'/tags/XSS/');
assert.equal(xssTerm.find('small').text(),'2 篇');
assert.equal(cardURLs('tags/XSS/index.html').length,2,'XSS archive includes both articles');
assert.equal(hub('[data-post-card][data-topics*=test]').length,0,'Test article must not appear in search');
assert.ok(!fs.existsSync(path.join(output,removedTest.route)),'Stale test article HTML must be removed');
assert.ok(!fs.existsSync(path.join(output,'tags/test/index.html')),'Stale test tag must be removed');
if(fs.existsSync(path.join(output,'search.xml'))){
  const search=cheerio.load(fs.readFileSync(path.join(output,'search.xml'),'utf8'),{xmlMode:true});
  assert.ok(!search('entry url').toArray().some(node=>search(node).text()==='/article/help/'),'Test article must be removed from the search index');
}
assert.equal(hub('[data-topic="XSS"]').length,1,'XSS aliases must have one filter');
assert.equal(hub('[data-topic="xss"]').length,0,'Lowercase XSS alias should be merged');
for(const route of ['index.html','articles/index.html','life/index.html','music/index.html','briefing/index.html','about/index.html','album/index.html','essay/index.html','bangumis/index.html','comments/index.html','archives/index.html','categories/index.html','tags/index.html']){
  const $=load(route);assert.deepEqual($('#main-nav a').map((_,el)=>$(el).attr('href')).get(),['/','/articles/','/album/','/briefing/','/toolbox/','/music/','/about/','/comments/'],`Unexpected navigation: ${route}`);
  assert.equal($('#main-nav button[data-open-search][aria-controls="site-search"]').length,1,`Search must open a dialog: ${route}`);
  assert.equal($('#site-search').length,1,`Missing standalone search dialog: ${route}`);
  assert.equal($('#main-nav a[href^="javascript:"]').length,0,`Nonfunctional parent navigation: ${route}`);
  assert.equal($('#loading-box,#loading-screen,.loading-bg').length,0,`Blocking preloader: ${route}`);
  assert.ok(!$('#main-nav').text().match(/警示|友链/),`Obsolete navigation: ${route}`);
  $('a[href^="/"],link[rel=stylesheet],script[src^="/"]').each((_,node)=>{
    const href=$(node).attr('href')||$(node).attr('src');if(!href||href.startsWith('//')||$(node).closest('.article-body').length)return;
    const url=new URL(href,'http://localhost');let local=decodeURIComponent(url.pathname);if(local.endsWith('/'))local+='index.html';
    assert.ok(fs.existsSync(path.join(output,local)),`Broken internal link in ${route}: ${href}`);
  });
}
const shows=load('bangumis/index.html');assert.equal(shows('[data-show-status]').length,56,'Bangumi records must be preserved');
const albums=load('album/index.html');assert.equal(albums('.album-card').length,5,'Album groups must be preserved');
assert.deepEqual(albums('[data-album-category]').map((_,node)=>albums(node).attr('data-album-category')).get(),['','日常','旅游','游戏','二次元'],'Album filters must match the existing collections');
assert.equal(albums('[data-album-group="二次元"]').length,2,'Anime collections must share one category');
const lifeNavigation=['/album/','/life/','/essay/','/bangumis/','/shelf/'];
for(const route of ['life/index.html','essay/index.html','album/index.html','bangumis/index.html','Game/index.html']){
  const $=load(route);assert.deepEqual($('.life-nav a').map((_,node)=>$(node).attr('href')).get(),lifeNavigation,`Equal-level life navigation: ${route}`);
  assert.equal($('.life-nav [aria-current=page]').length,1,`One active life section: ${route}`);
  const main=$('#main').html();assert.ok(main.indexOf('page-heading')<main.indexOf('life-nav'),`Title must precede section navigation: ${route}`);
}
const life=load('life/index.html');assert.equal(life('.collection-links,.sidebar').length,0,'Life notes should not repeat sibling recommendations or unrelated sidebar content');
const searchIndex=JSON.parse(fs.readFileSync(path.join(output,'search-index.json'),'utf8'));
const indexedTitles=new Map(searchIndex.posts.map(post=>[articlePath(post.url),post.title]));
assert.deepEqual(searchIndex.posts.map(post=>articlePath(post.url)).sort(),hubPaths.slice().sort(),'Search must contain the same articles as the article hub');
for(const post of expectedPosts){
  assert.equal(indexedTitles.get('/'+post.path),post.title,`Search is missing ${post.title}`);
}
for(const post of searchIndex.posts){
  const local=decodeURIComponent(new URL(post.url,'http://localhost').pathname);
  assert.ok(fs.existsSync(path.join(output,local,'index.html')),`Broken search result URL: ${post.url}`);
}
assert.ok(searchIndex.posts.find(post=>post.title==='NSSround#28Team_Web_WP').url.includes('%23'),'Search must encode literal # in article paths');
assert.ok(searchIndex.posts.some(post=>post.text.includes('unserialize')),'Search must include article body text');
const music=load('music/index.html');assert.equal(music('[data-music-page]').attr('data-id'),'12908278323','Original playlist must be retained');
assert.equal(music('.music-aside,.music-links,.sidebar').length,0,'Music must focus on the player');
assert.deepEqual(music('[data-music-page] a[href^="/"]').map((_,a)=>music(a).attr('href')).get(),['/study/'],'Only the study room may link out from the player');
const toolbox=load('toolbox/index.html'),study=load('study/index.html');
assert.equal(toolbox('[data-toolbox] > #toolbox-workshop h2').text(),'飞鱼工坊');
assert.equal(toolbox('#toolbox-workshop a[href="/study/"] h3').text(),'番茄书房');
assert.equal(toolbox('#toolbox-sites a[href="/study/"],#toolbox-local a[href="/study/"]').length,0);
assert.equal(music('.study-entry').text().trim(),'番茄书房');
assert.equal(study('#study h1').text().trim(),'番茄书房');
assert.equal(study('#study').attr('data-workshop'),'/toolbox/#toolbox-workshop');
assert.equal(music('script[src*="APlayer"],script[src*="Meting"]').length,0,'Music dependencies should be loaded on demand');
console.log(`PASS: ${expectedPosts.length} preserved articles, ${Object.keys(baseline.hashes).length-1} unchanged source files, removed test article absent, stable URLs/dates, navigation and internal links, 5 albums, 56 bangumi records, original music playlist.`);
