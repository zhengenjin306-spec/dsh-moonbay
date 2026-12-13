// Private, loopback-only views. No tool registration or model calls.
import {DatabaseSync} from 'node:sqlite';
import {join,resolve,relative,extname,basename,isAbsolute,parse} from 'node:path';
import {realpathSync,existsSync} from 'node:fs';
import {readdir,readFile,stat} from 'node:fs/promises';
import {NestError} from './store.mjs';
const fail=message=>{throw new NestError('home',message)};
const levels=['soul','user','project','rules','lesson','fact','topic'];
const formats=new Set('md txt pdf png jpg jpeg webp gif svg html css js mjs py ts zip docx pptx xlsx mp4'.split(' '));
function safe(root,rel){
  if(typeof rel!=='string'||!rel||rel.length>512||rel.split('/').some(x=>!x||x.startsWith('.')||x.includes('\\')||x==='node_modules'||x==='备份'))fail('请选房间内的普通文件。');
  const path=join(root,rel);
  if(relative(realpathSync(root),realpathSync(path))!==rel)fail('不读取链接或房间外的文件。');
  return path;
}
function query(root,rel,fn,empty=[]){
  const file=join(root,rel);
  if(!existsSync(file))return empty;
  if(relative(realpathSync(root),realpathSync(file))!==rel)fail('数据库路径不属于这个房间。');
  const db=new DatabaseSync(file,{readOnly:true});try{return fn(db)}finally{db.close()}
}
function memory(root,{level,q='',offset=0}){
  if(!levels.includes(level)||typeof q!=='string'||!Number.isSafeInteger(offset)||offset<0)fail('请选择记忆分类。');
  const rows=query(root,'.dsh-meow/memory.db',db=>db.prepare(`SELECT id,content,updated_at FROM ${level} WHERE status='active' AND instr(lower(coalesce(title,'')||content||coalesce(keywords,'')),lower(?))>0 ORDER BY updated_at DESC,id LIMIT 31 OFFSET ?`).all(q.slice(0,120),offset));
  const more=rows.length>30; rows.splice(30);
  const edges=query(root,'.dsh-memory-links/links.sqlite',db=>{
    const get=db.prepare('SELECT a,b,visits FROM links WHERE a=? OR b=? ORDER BY visits DESC LIMIT 15');
    return rows.map(row=>{const ref=`mem:${level}:${row.id}`;return get.all(ref,ref).map(x=>({ref:x.a===ref?x.b:x.a,visits:x.visits}))});
  });
  return {installed:existsSync(join(root,'.dsh-meow/memory.db')),more,items:rows.map((row,i)=>({...row,ref:`mem:${level}:${row.id}`,edges:edges[i]||[]}))};
}
async function files(root,folder){
  const dir=folder?safe(root,folder):root;
  const entries=await readdir(dir,{withFileTypes:true});
  return entries.filter(x=>!x.name.startsWith('.')&&!['node_modules','备份','历史','诊断'].includes(x.name)&&(x.isDirectory()||x.isFile()&&formats.has(extname(x.name).slice(1).toLowerCase())))
    .map(x=>({name:x.name,path:folder?folder+'/'+x.name:x.name,dir:x.isDirectory()})).sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name,'zh'));
}
function textOf(e){
  const d=e?.data,m=d?.message||d;
  if(e?.type==='user/message'){if((d.source||m.source)?.kind!=='user')return null;}
  else if(e?.type!=='assistant/message'||m.interrupted||d.interrupted||m.content?.some?.(x=>x.type==='tool-call'))return null;
  const text=typeof m.content==='string'?m.content:m.content?.filter?.(x=>x.type==='text').map(x=>x.text).join('\n');
  return text?.trim()?{seq:e.seq,author:e.type==='user/message'?'你':'助手',text:text.slice(0,16000),time:e.time}:null;
}
export function createHome({native,store,goals,sessions,persistence,meter,roots:fixedRoots}){
  function task(item){
    const agent=native.agent(item.sessionId);let goal;
    try{if(agent)goal=goals()?.get(agent)}catch{}
    return {id:item.sessionId,title:String(item.projections?.values?.title||'未命名会话').slice(0,100),cwd:item.cwd,status:agent?.status||(item.running?'running':'offline'),queued:(agent?.inbox?.nextTurn?.length||0)+(agent?.inbox?.nextStep?.length||0),goal:goal&&{id:goal.id,revision:goal.revision,phase:goal.phase,activation:goal.activation,rounds:goal.roundsStarted,objective:String(goal.objective).slice(0,140)}};
  }
  async function messages(root,id,seq,before){
    if(typeof id!=='string'||!/^session-[a-zA-Z0-9_.-]+$/.test(id))fail('会话编号无效。');
    const live=sessions.get(id);let handle;
    try{
      if(!live)handle=await persistence.open(id,'read');
      const h=(live||handle).header;
      if(h.id!==id||resolve(h.cwd)!==resolve(root)||h.origin==='subagent')fail('会话不属于这个房间。');
      if(seq!=null){
        if(!Number.isSafeInteger(seq)||seq<0)fail('无效的消息序号。');
        const e=live?live.eventAt(seq):(await handle.read(seq,1)).events[0];
        const m=e?.seq===seq&&textOf(e);if(!m)fail('找不到这条公开可见的文字。');return m;
      }
      const events=live?live.snapshotEvents():(await handle.read()).events;
      const items=[];for(let i=events.length-1;i>=0&&items.length<26;i--){const e=events[i];if(before!=null&&e.seq>=before)continue;const m=textOf(e);if(m)items.push({...m,text:m.text.slice(0,220)});}
      return {items:items.slice(0,25),more:items.length>25};
    }finally{await handle?.close()}
  }
  return async function home(p,signal){
    if(p.op==='rename')return {title:store.setTitle(p.title)};
    if(p.op==='traffic')return meter();
    // Derive access from active, immutable session identities. Never accept a new path from a form.
    const members=store.roomBindings?.()||[],hidden=new Set(native.archivedSessionIds());
    const roomsByPath=new Map(),missing=[];
    for(const cwd of fixedRoots||[])roomsByPath.set(cwd,{cwd,name:basename(cwd),bound:[]});
    const headers=await Promise.all(members.map(async m=>{
      if(hidden.has(m.session_id))return;
      try{return await native.header(m.session_id,signal)}catch{signal?.throwIfAborted()}
    }));
    members.forEach((m,i)=>{
      const a=headers[i],cwd=a?.cwd;
      if(!a||a.id!==m.session_id||a.createdAt!==m.created_at||a.origin==='subagent'||!cwd||!isAbsolute(cwd)||resolve(cwd)===parse(cwd).root){missing.push(m.alias);return}
      if(!roomsByPath.has(cwd))roomsByPath.set(cwd,{cwd,name:m.alias,memberId:m.id,current:a.id,bound:[]});
      const x=roomsByPath.get(cwd);x.bound.push({id:a.id,alias:m.alias});x.name=x.bound.map(b=>b.alias).join(' · ');
    });
    const rooms=[...roomsByPath.values()],title=store.familyTitle?.()||'月湾';
    if(p.op==='entrances')return {rooms,title,missing};
    const root=roomsByPath.has(p.room)?p.room:null;
    if(p.op==='dashboard'||p.op==='pause'){
      const archived=new Set(native.archivedSessionIds());
      const list=rooms.length?(await native.list({},signal)).items.filter(x=>roomsByPath.has(x.cwd)&&!archived.has(x.sessionId)&&x.origin!=='subagent'&&!x.blank&&typeof x.cwd==='string'):[];
      if(p.op==='pause'){
        const item=list.find(x=>x.sessionId===p.sessionId),agent=item&&native.agent(item.sessionId);
        const service=goals(),g=agent&&service?.get(agent);
        if(!g||g.id!==p.id||g.revision!==p.revision||g.phase!=='active')fail('目标状态已变化，请刷新。');
        service.pause(agent,{id:g.id,revision:g.revision});return {paused:true};
      }
      const all=list.map(task);
      return {title,missing,rooms:rooms.map(x=>{
        const rows=all.filter(t=>t.cwd===x.cwd);
        const current=x.current||rows[0]?.id;
        for(const b of x.bound)if(!rows.some(t=>t.id===b.id))rows.push({id:b.id,cwd:x.cwd,title:b.alias,status:'offline'});
        return {...x,current,sessions:rows};
      }),tasks:all.filter(t=>t.goal||t.queued||!['offline','idle'].includes(t.status))};
    }
    if(!root)fail('请选择自己的房间。');
    if(p.op==='memory')return memory(root,p);
    if(p.op==='messages')return messages(root,p.sessionId,p.seq,p.before);
    if(p.op==='source'){
      const ref=String(p.ref);
      const links=query(root,'.dsh-memory-links/links.sqlite',db=>db.prepare('SELECT a,b FROM links WHERE a=? OR b=? ORDER BY visits DESC LIMIT 15').all(ref,ref).map(x=>x.a===ref?x.b:x.a));
      let m=/^mem:(\w+):([\w-]+)$/.exec(ref);
      if(m&&levels.includes(m[1]))return query(root,'.dsh-meow/memory.db',db=>({links,text:db.prepare(`SELECT content FROM ${m[1]} WHERE id=? AND status='active'`).get(m[2])?.content||'便条已失效。'}),{text:'暂无记忆库'});
      m=/^doc:((?:diary|日记)\/.+\.md)#L(\d+)-L(\d+)$/.exec(ref);
      if(m){const path=safe(root,m[1]);if((await stat(path)).size>2e6)fail('日记太长，请直接查看原文件。');return {links,text:(await readFile(path,'utf8')).split(/\r?\n/).slice(+m[2]-1,+m[3]).join('\n').slice(0,16000)||'来源行已变化。'}}
      m=/^chat:(session-[\w.-]+):(\d+)$/.exec(ref);if(m)return messages(root,m[1],Number(m[2]));
      fail('未知引用。');
    }
    if(p.op==='files')return {items:await files(root,p.folder)};
    if(p.op==='file'){
      const file=safe(root,p.path),info=await stat(file),ext=extname(file).slice(1).toLowerCase();
      if(!formats.has(ext)||!info.isFile()||info.size>8*1024*1024)fail('仅预览 8 MiB 内的作品，较大文件请用文件管理器打开。');
      const data=await readFile(file);
      if(['png','jpg','jpeg','webp','gif'].includes(ext))return {image:`data:image/${ext==='jpg'?'jpeg':ext};base64,${data.toString('base64')}`};
      return ['md','txt','js','mjs','py','ts','css','html','svg'].includes(ext)?{text:data.toString('utf8').slice(0,24000)}:{text:`${file}\n${info.size} 字节 · 请用文件管理器打开`};
    }
    fail('未知家庭操作。');
  };
}
