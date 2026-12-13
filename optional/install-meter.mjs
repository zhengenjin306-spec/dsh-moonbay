import {readFileSync,writeFileSync,copyFileSync,renameSync,constants,existsSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const file=join(process.env.DSH_HOME||join(process.env.HOME,'.dsh'),'profiles/web/node_modules/dsh-codex-subscription/lib/index.js');
const original=readFileSync(file,'utf8');
const tag='// dsh-nest-meter:v1';
const tmp=file+'.nest-tmp.mjs';
let code=original;
const replace=(a,b)=>{if(code.split(a).length!==2)throw Error('版本不匹配，未修改: '+a);code=code.replace(a,()=>b)};
if(process.argv[2]==='restore'){
  const hash=original.match(/\/\/ dsh-nest-meter:v1 ([a-f0-9]{16})/u)?.[1];
  if(!hash)throw Error('未检测到已安装的补丁');
  code=readFileSync(file+'.pre-nest-'+hash,'utf8');
}else{
  if(original.includes(tag))throw Error('已安装，跳过');
  const hash=createHash('sha256').update(original).digest('hex').slice(0,16);
  const backup=file+'.pre-nest-'+hash;
  replace('function bodyBytes(body) {',tag+' '+hash+'\n'+readFileSync(new URL('./traffic.cjs',import.meta.url),'utf8')+'\nfunction bodyBytes(body) {');
  replace('scopedOptions.onModelRequestBytes?.(wireBytes(init?.body));','scopedOptions.onModelRequestBytes?.(wireBytes(init?.body),init?.body,"HTTP");');
  replace('current?.onModelRequestBytes?.(bytes);','current?.onModelRequestBytes?.(bytes,message,"WS");');
  replace('onModelRequestBytes(bytes) {','onModelRequestBytes(bytes,body,transport) {\n\t\t\t\t\t\tnestMeter(body,bytes,transport,direct ? undefined : options?.sessionId);');
  if(!existsSync(backup))copyFileSync(file,backup,constants.COPYFILE_EXCL);
  if(readFileSync(backup,'utf8')!==original)throw Error('备份不一致');
}
writeFileSync(tmp,code,{mode:0o600,flag:'wx'});
try{execFileSync('node',['--check',tmp]);if(readFileSync(file,'utf8')!==original)throw Error('安装文件已变化');renameSync(tmp,file);}finally{if(existsSync(tmp))unlinkSync(tmp)}
console.log('已更新 Codex 插件；重启后加载');
