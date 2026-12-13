import * as fs from 'node:fs';
import {join,resolve,relative,dirname} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const dir=dirname(fileURLToPath(import.meta.url)),name='dsh-nest-chat';
const action=process.argv[2]||'check';
const home=resolve(process.env.DSH_HOME||join(homedir(),'.dsh')),web=join(home,'profiles/web');
const src=join(dir,'plugin'),dest=join(home,'local-plugins',name),link=join(web,'node_modules',name),cfg=join(web,'package.json'),lock=join(web,'pnpm-lock.yaml');
const spec='link:'+relative(web,dest),nonce=randomUUID(),read=f=>fs.readFileSync(f,'utf8'),exists=f=>!!fs.lstatSync(f,{throwIfNoEntry:false});
function ensure(ok,msg){if(!ok)throw Error(msg)}
function atomic(file,data){const tmp=file+'.'+nonce;fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});fs.renameSync(tmp,file)}
async function main(){
  ensure(['install','uninstall','check'].includes(action),'参数：check | install | uninstall');
  console.log('月湾 0.2.0 · Web 配置：'+web);
  ensure(exists(cfg)&&exists(join(web,'node_modules')),'请在已经启动过一次的 DSH 内运行；自定义目录请设置 DSH_HOME。');
  const original=read(cfg),p=JSON.parse(original),bundles=p.dsh?.profile?.bundles;
  ensure(Array.isArray(bundles),'未识别该版本 DSH Web 配置。');
  const oldLock=exists(lock)?read(lock):null;
  const entry=`      ${name}:\n        specifier: ${spec}\n        version: ${spec}\n`;
  const registered=bundles.includes(name),ours=registered&&p.dependencies?.[name]===spec&&exists(link)&&fs.lstatSync(link).isSymbolicLink()&&fs.realpathSync(link)===fs.realpathSync(dest)&&exists(join(dest,'.moonbay-owned'));
  console.log('状态：'+(ours?'本安装器已安装':registered?'其他来源同名插件':'未注册'));
  if(action==='uninstall')ensure(ours,'没有找到本安装器管理的插件。不会删除其他来源的版本。');
  else{
    ensure(Number(process.versions.node.split('.')[0])>=22,'需支持 node:sqlite 的 Node 22.13+，推荐 24。');await import('node:sqlite');
    const files=JSON.parse(read(join(src,'package.json'))).files.concat('package.json');
    ensure(files.every(f=>/^[a-z0-9.-]+$/.test(f)&&fs.statSync(join(src,f)).isFile()),'运行文件不完整。');
    for(const row of read(join(dir,'SHA256SUMS')).trim().split('\n')){
      const [digest,file]=row.split('  ');ensure(createHash('sha256').update(fs.readFileSync(join(dir,file))).digest('hex')===digest,'文件校验失败：'+file);
    }
    await import('./plugin/host.mjs');new Function(read(join(src,'client.js')));
    if(ours){console.log('已安装，未重复修改。如需重装请先卸载。');return}
    ensure(!registered&&!p.dependencies?.[name]&&!exists(link)&&!exists(dest),'发现已有同名插件或目录，请先核对来源，不会覆盖。');
    if(oldLock!==null)ensure(/^lockfileVersion: ['"]?9\.0/m.test(oldLock)&&!oldLock.includes(name),'仅支持未包含同名插件的 pnpm 9 格式锁文件。');
  }
  const uninstall=action==='uninstall';let nextLock=oldLock;
  if(oldLock!==null){
    const nl=oldLock.includes('\r\n')?'\r\n':'\n';let text=oldLock.replaceAll('\r\n','\n');
    if(uninstall){ensure(text.includes(entry),'锁文件条目已变化，请核对后手动卸载。');text=text.replace(entry,'')}
    else{
      const importer=/^importers:\n(?:[ \t]*\n)*  \.:(?: *\{\})? *\n/m;
      ensure(importer.test(text),'未找到默认 importer。');
      const start=text.match(importer);const after=start.index+start[0].length;
      const rest=text.slice(after),block=rest.split(/\n(?=\S|  \S)/)[0];
      if(/^    dependencies: *$/m.test(block))text=text.slice(0,after)+rest.replace(/^    dependencies: *\n/m,'    dependencies:\n'+entry);
      else{ensure(!/^    dependencies:/m.test(block),'请先核对锁文件 dependencies 格式。');text=text.replace(importer,'importers:\n  .:\n    dependencies:\n'+entry)}
    }
    nextLock=text.replaceAll('\n',nl);
  }
  if(action==='check'){console.log('离线文件和配置检查通过。未安装、未修改。');return}
  const backup=join(home,'moonbay-backups',Date.now()+'-'+action);fs.mkdirSync(backup,{recursive:true,mode:0o700});
  for(const f of [cfg,lock])if(exists(f))fs.copyFileSync(f,join(backup,f===cfg?'package.json':'pnpm-lock.yaml'));
  console.log('安装前配置副本：'+backup);
  let made=false,linked=false,lockChanged=false,configChanged=false;
  try{
    if(uninstall){delete p.dependencies[name];bundles.splice(bundles.indexOf(name),1)}
    else{
      fs.mkdirSync(dirname(dest),{recursive:true});fs.mkdirSync(dest);made=true;
      for(const f of [...JSON.parse(read(join(src,'package.json'))).files,'package.json'])fs.copyFileSync(join(src,f),join(dest,f));
      fs.writeFileSync(join(dest,'.moonbay-owned'),'0.2.0');fs.symlinkSync(dest,link,'dir');linked=true;
      p.dependencies??={};p.dependencies[name]=spec;bundles.push(name);
    }
    ensure(read(cfg)===original&&(oldLock===null||read(lock)===oldLock),'配置同时发生了变化。');
    if(nextLock!==null){atomic(lock,nextLock);lockChanged=true}
    atomic(cfg,JSON.stringify(p,null,2)+'\n');configChanged=true;
    if(uninstall){fs.unlinkSync(link);linked=true;fs.renameSync(dest,join(backup,'plugin'))}
  }catch(e){
    if(configChanged)atomic(cfg,original);if(lockChanged)atomic(lock,oldLock);
    if(linked){if(uninstall)fs.symlinkSync(dest,link,'dir');else fs.unlinkSync(link)}
    if(made)fs.rmSync(dest,{recursive:true,force:true});throw e;
  }
  console.log(uninstall?'已卸载，保留小窝数据和会话。请重启 DSH。':'安装完成！请完整重启 DSH，从侧栏打开「月湾 · 家」。');
}
main().catch(e=>{console.error('月湾：'+e.message);process.exitCode=1});
