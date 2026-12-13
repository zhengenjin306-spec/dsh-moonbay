import {readFileSync,copyFileSync,existsSync,writeFileSync,renameSync,unlinkSync,constants} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const file=join(process.env.DSH_HOME||join(process.env.HOME,'.dsh'),'profiles/web/node_modules/@dsh-android/dsh-client-ui-responsive/lib/client.js');
const src=readFileSync(file,'utf8'),backup=file+'.pre-moonbay',tmp=file+'.moonbay.tmp.js';
const marker='// moonbay-back-v1';
let code=src;
function once(a,b){if(code.split(a).length!==2)throw Error('版本不匹配，未覆盖。');code=code.replace(a,b)}
if(process.argv[2]==='restore'){
 if(!src.includes(marker))throw Error('当前不是已修改版本。');
 code=readFileSync(backup,'utf8');
}else{
 if(src.includes(marker))throw Error('已安装');
 once('const OBSERVED_ATTRIBUTES = [','const OBSERVED_ATTRIBUTES = ["data-nest-route",');
 once('if (attachmentMenu !== null) found.push(attachmentMenu);',`if (attachmentMenu !== null) found.push(attachmentMenu);
                ${marker}
                // Existing drawer, menu, dialog, inspector and full screen take priority.
                if (!found.length) {
                    const panel = this.options.activePanelId();
                    const route = panel === null ? 'conversation' : panel === 'nest-chat' ? 'chat' : panel === 'nest-home' ? 'detail' : null;
                    const control = route && document.querySelector('button[data-nest-route="'+route+'"]');
                    if (control) found.push({id:'moonbay:'+route,kind:'main-panel',close:()=>{control.click();return true;}});
                }`);
 once('if (this.options.activePanelId() === null) return null;',`const panelId = this.options.activePanelId();
                if (panelId === null) return null;
                if (panelId === 'nest-home' && document.querySelector('button[data-nest-route="root"],button[data-nest-route="detail"]')) return null;
                if (panelId === 'nest-chat' && document.querySelector('button[data-nest-route="chat"]')) return null;`);
 if(!existsSync(backup))copyFileSync(file,backup,constants.COPYFILE_EXCL);
 if(readFileSync(backup,'utf8')!==src)throw Error('存在不同版本备份，未覆盖');
}
writeFileSync(tmp,code,{flag:'wx',mode:0o600});
try{execFileSync('node',['--check',tmp]);if(readFileSync(file,'utf8')!==src)throw Error('请先检查同时进行的修改');renameSync(tmp,file)}finally{if(existsSync(tmp))unlinkSync(tmp)}
console.log('安卓适配层已更新，重启后加载');
