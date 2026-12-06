'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),yaml=require('js-yaml');
async function main(){
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/music-import'),destination=path.join(root,'source/music/playlists');
const music=yaml.load(fs.readFileSync(path.join(root,'_config.flyfish.yml'),'utf8')).music;
const excluded=new Set(music.excluded_netease_ids);
const rows=JSON.parse(fs.readFileSync(path.join(out,'audited.json'),'utf8'));
const audio=new Map(fs.readdirSync(out).filter(f=>/^official-audio-\d+\.json$/.test(f)).flatMap(f=>JSON.parse(fs.readFileSync(path.join(out,f),'utf8'))).map(row=>[row.id,row]));
const created=JSON.parse(fs.readFileSync(path.join(out,'created-playlists.json'),'utf8'));
const eligible=rows.filter(row=>row.rights?.status==='eligible');
for(const row of eligible)assert.ok(audio.has(row.rights.id),'Missing official audio audit: '+row.rights.id);
const passedRows=eligible.filter(row=>audio.get(row.rights.id).status==='full'&&!excluded.has(row.rights.id));
const approved=[...new Map(passedRows.map(row=>[row.rights.id,row])).values()];
const definitions=[
 {slug:'instrumental',name:'留白时刻｜纯音乐',test:row=>row.language==='纯音乐'||row.language==='伴奏'},
 {slug:'japanese',name:'晴空电台｜日语',test:row=>row.language==='日语'},
 {slug:'chinese',name:'日常心事｜华语',test:row=>['国语','粤语','闽南语'].includes(row.language)},
 {slug:'world',name:'世界漫游｜外语',test:row=>!['纯音乐','伴奏','日语','国语','粤语','闽南语'].includes(row.language)}
];
fs.mkdirSync(destination,{recursive:true});
const collections=[],snapshots=new Map();
for(const def of definitions){
 const candidates=approved.filter(def.test),byId=new Map(candidates.map(row=>[row.rights.id,row]));
 const native=created.find(row=>row.name===def.name);assert.ok(native?.id,'Missing created playlist: '+def.name);
 const config=music.playlists.find(item=>String(item.id)===String(native.id));
 // Verify official membership, then keep the site's listening order for known songs.
 const response=await fetch('https://music.163.com/api/v6/playlist/detail?id='+native.id+'&n=1000&s=0',{headers:{Referer:'https://music.163.com/'},signal:AbortSignal.timeout(20000)});
 assert.ok(response.ok,'Official playlist request failed: '+native.id);
 const detail=await response.json();assert.equal(detail.code,200);assert.equal(String(detail.playlist?.id),String(native.id));
 const ids=detail.playlist.trackIds.map(track=>track.id).filter(id=>!excluded.has(id));
 assert.equal(new Set(ids).size,ids.length,'Duplicate native recordings: '+def.name);
 assert.deepEqual(new Set(ids),new Set(byId.keys()),'Native membership changed; audit songs before publishing: '+def.name);
 const snapshot=JSON.parse(fs.readFileSync(path.join(destination,def.slug+'.json'),'utf8'));
 const scenes=new Map(snapshot.map(track=>[track.netease_id,track.scene]));
 const order=[...[...scenes.keys()].filter(id=>byId.has(id)),...ids.filter(id=>!scenes.has(id))];
 const chosen=order.map(id=>byId.get(id)),nativeCheckedAt=new Date().toISOString();
 const tracks=chosen.map(row=>({name:row.rights.name,artist:row.rights.artists.join(' / '),url:'https://music.163.com/song/media/outer/url?id='+row.rights.id,pic:row.rights.pic,duration:row.rights.duration,source:'https://music.163.com/song?id='+row.rights.id,netease_id:row.rights.id,fee:row.rights.fee,verified_audio_seconds:audio.get(row.rights.id).seconds,verified_at:row.rights.checked_at,scene:scenes.get(row.rights.id)||'新增曲目'}));
 snapshots.set(def.slug,tracks);
 collections.push({slug:def.slug,name:def.name,description:config.description,id:String(native.id),count:tracks.length,source_url:'https://music.163.com/playlist?id='+native.id,backup_playlist_url:'/music/playlists/'+def.slug+'.json',order_source:'site-playlist',native_checked_at:nativeCheckedAt,native_track_update_time:detail.playlist.trackUpdateTime,ids:tracks.map(track=>track.netease_id)});
}
// Do not write partial snapshots if any official-order check failed above.
for(const [slug,tracks] of snapshots)fs.writeFileSync(path.join(destination,slug+'.json'),JSON.stringify(tracks,null,2)+'\n');
const manifest={checked_date:'2026-10-27',source_entries:693,unique_source_recordings:rows.length,approved_unique_songs:approved.length,collections};
fs.writeFileSync(path.join(destination,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
fs.writeFileSync(path.join(out,'collection-plan.json'),JSON.stringify(manifest,null,2)+'\n');
const acceptedIds=new Set(approved.map(row=>row.rights.id));
const categoryFor=id=>collections.filter(c=>c.ids.includes(id)).map(c=>c.name).join('；');
function result(row){
 if(excluded.has(row.rights?.id))return ['未加入','博客歌单主动移除'];
 if(row.rights?.status==='eligible'){const a=audio.get(row.rights.id);return a?.status==='full'?['可加入',row.rights.reason]:['未加入',a?.status==='preview'?'官方外链仅返回约 30 秒试听':'官方外链未确认完整时长'];}
 return ['未加入',row.rights?.reason||(row.status==='unmatched'?'未找到可确认的同歌手同版本录音':'搜索或核验未完成')];
}
const reportRows=rows.map(row=>{const [decision,reason]=result(row);return {title:row.title,artist:row.artists.join(' / '),source:row.source_playlists.join('、'),netease_id:row.rights?.id||'',netease_title:row.rights?.name||'',decision,reason,status:row.rights?.status||row.status,category:row.rights&&acceptedIds.has(row.rights.id)?categoryFor(row.rights.id):'',fee:row.rights?.fee??'',duration:row.rights?.duration||row.duration,audio_seconds:row.rights?audio.get(row.rights.id)?.seconds||row.rights.player_seconds:'',checked_at:row.rights?.checked_at||''};});
const escapeCSV=value=>{const text=String(value??''),safe=/^[=+\-@\t\r]/.test(text)?"'"+text:text;return '"'+safe.replaceAll('"','""')+'"';};
const columns={title:'酷狗歌曲',artist:'歌手',source:'来源歌单序号',netease_id:'网易云ID',netease_title:'网易云标题',decision:'结果',reason:'原因',status:'核验状态',category:'分类',fee:'版权标识',duration:'原曲秒数',audio_seconds:'实际或匿名音源秒数',checked_at:'核验时间'};
fs.writeFileSync(path.join(out,'完整筛选清单.csv'),'\ufeff'+[Object.values(columns).map(escapeCSV).join(','),...reportRows.map(row=>Object.keys(columns).map(key=>escapeCSV(row[key])).join(','))].join('\r\n')+'\r\n');
const line=row=>`- ${row.title} — ${row.artist}${row.netease_id?'（[网易云](https://music.163.com/song?id='+row.netease_id+')）':''}：${row.reason}`;
const vip=reportRows.filter(row=>row.status==='vip'),other=reportRows.filter(row=>row.decision==='未加入'&&row.status!=='vip');
const originalFile=path.join(out,'original-existing-audit.json'),original=fs.existsSync(originalFile)?JSON.parse(fs.readFileSync(originalFile,'utf8')):null;
const studyFile=path.join(destination,'study-structure.json'),study=fs.existsSync(studyFile)?JSON.parse(fs.readFileSync(studyFile,'utf8')):null;
const text=[
 '# 酷狗歌单迁移与筛选结果',
 '',
 '核验日期：2026-10-27。两份酷狗源歌单共 693 条记录，合并后为 '+rows.length+' 条不同曲目记录。',
 '',
 '通过网易云未登录标准音质权限检查、逐首验证官方公开外链实际完整时长并应用博客歌单的移除记录后，可加入 '+approved.length+' 首不同歌曲。'+(passedRows.length-approved.length)+' 条源曲目映射到相同的网易云录音，已合并；'+eligible.filter(row=>audio.get(row.rights.id).status!=='full').length+' 条候选未通过实际音源检查。',
 '',
 '## 分类歌单',
 '',
 '| 歌单 | 数量 | 内容 |',
 '| --- | ---: | --- |',
 ...collections.map(c=>'| ['+c.name+']('+c.source_url+') | '+c.count+' | '+c.description+' |'),
 '',
 '## 筛选依据',
 '',
 '- 只匹配标题、歌手/合作演唱者、版本和时长一致的录音；艺名差异使用网易云官方别名核对。未用免费翻唱、现场或不同混音替换原版。',
 '- 需要 VIP（fee=1）或单曲/数字专辑付费（fee=4）的歌曲，一律未加入，即便某第三方会员服务可播放。',
 '- fee=8 不等于整首必须 VIP；只有未登录标准音质可以完整收听，且官方外链实际时长也通过检查时才加入。',
 '- 未获取完整匿名音源、未找到同版本或时长不能确认的条目单独列出，未误标为 VIP。',
 '- 实际读取了音频元数据，没有下载并重新托管歌曲，也没有把试听文件当作完整版。',
 '- 仅将核验通过的曲目加入新建分类歌单。'+(study?'原主歌单后续另整理为 '+study.name+'，见下方补充说明。':'原有网易云歌单保留。')+'版权和播放权限以核验当天为准。',
 '',
 '## VIP / 付费，未加入（'+vip.length+' 条源记录）',
 '',...vip.map(line),
 '',
 '## 其他未加入条目（'+other.length+' 条源记录）',
 '',...other.map(line),
 '',
 '## 已通过核验的曲目',
 '',...approved.map(row=>'- ['+row.rights.name+'](https://music.163.com/song?id='+row.rights.id+') — '+row.rights.artists.join(' / ')+'；'+categoryFor(row.rights.id)),
 '',
 ...(study?['## 主歌单后续场景编排','','原歌单 ID 保持 12908278323，更名为 '+study.name+'，现为 '+study.count+' 首，作为音乐馆第一项。新增 '+study.added_ids.length+' 首其他分类中的曲目；保留其余原收藏并按风格重新排序，此前移除的以下 VIP 未重新加入：','',...study.removed.map(t=>'- ['+t.name+'](https://music.163.com/song?id='+t.id+')'),'','场景顺序：'+study.sections.map(s=>s.start+'–'+s.end+' '+s.name).join('；')+'。','']:original?['## 原有收藏的补充检查','','原有网易云歌单仍为 '+original.count+' 首，未删除或改写。其中以下 '+original.vip.length+' 首当前标记为需要 VIP，未加入本次新分类：','',...original.vip.map(row=>'- ['+row.name+']('+row.source+') — '+row.artist),'']:[]),
 '',
 '## 来源',
 '',
 '- [酷狗歌单 1：飞飞鱼喜欢的音乐（657 首）](https://t1.kugou.com/6KdKzbcG6V2)',
 '- [酷狗歌单 2：like（36 首）](https://t1.kugou.com/6Ke09f7G6V2)',
 '- 网易云公开搜索、歌曲详情、未登录播放权限响应与官方公开外链的实际音频元数据；原始核验缓存保存在本地 output/music-import/。',
 ''
 ].join('\n');
fs.writeFileSync(path.join(out,'歌单整理与未加入清单.md'),text);
console.log(JSON.stringify({approved:approved.length,collections:collections.map(c=>({name:c.name,id:c.id,count:c.count})),vip:vip.length,otherExcluded:other.length},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
