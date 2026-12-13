window.__ModuleLoader__.load({
  id: 'dsh-nest-chat',
  factory(require) {
    const r = require('react');
    const h = r.createElement;
    const prefix = 'dsh-nest-chat';
    const id = 'nest-chat';
    const active = new Set(['admitting','queued','running','mixed','stopping']);
    const titles = { admitting:'正在投递', queued:'原会话已接收', running:'正在回复', mixed:'本轮混入了其他输入', stopping:'停止中', stopped:'已停止', skipped:'未接话', replied:'已回复', deferred:'等待接话或补读', seen:'已补读', failed:'未收到回复', unconfirmed:'未能确认' };
    const reasons = {
      'reasoning-only':'模型正常结束，但只返回了思考，没有公开正文。',
      'model-no-image':'原会话当前模型不接收图片。','image-unavailable':'图片附件未能送达或发布。',
      'follow-superseded':'有新消息，已结束旧接话。',
      'session-rewound':'原会话已回退，这条消息未重发。',
      'session-busy':'原会话正在忙，请等它空闲后再发。', 'member-busy':'本群已经在等这位成员。', 'session-missing':'原会话已不可用。', 'session-archived':'绑定的原会话已归档，请先取消归档或核对后重新绑定。', 'admission-ended-before-input':'原会话已取走消息，但未开始处理。', 'session-aborted':'原会话回合已取消。',
      'mixed-or-gapped-turn':'发现其它输入或事件缺口，没有转发回复。', 'host-restart':'宿主重启，未自动重发。', 'host-stopped':'宿主退出，未自动重发。',
      'stop-unconfirmed':'只停止回群；未能确认原会话停止。','stopped-before-publication':'停止时回复已完成，没有转发。',
      'deadline':'等待到期，未自动重发。','admission-unconfirmed':'接收状态未知，请先核对原会话。', 'no-final-text':'原会话没有留下可发布的最终正文。',
      'session/writer-held':'原会话被另一实例占用。', 'session/model-unavailable':'原会话选择的模型当前不可用。','session/not-found':'原会话已不可用。',
      error:'原会话报错；可到原会话查看。',blocked:'原会话没有继续执行。','max-tokens':'原会话未正常完成。'
    };
    // Restrict density changes to the current conversation. The native editor stays mounted.
    const chatHeader='header:has([data-moon-chat])';
    const chatSeat='[data-conversation-content] [data-composer-seat]';
    const chatCard=chatSeat+' [data-composer-card]';
    const style = `
[data-moon-chat]{display:inline-flex;align-items:center;flex:none;gap:3px;-webkit-app-region:no-drag}
[data-moon-chat] button{font:inherit;cursor:pointer;color:inherit;display:inline-flex;align-items:center;justify-content:center;gap:3px;background:transparent;min-width:32px;height:34px;padding:0;border:0;border-radius:16px;white-space:nowrap}
[data-moon-chat] button.moon-expand{font-size:12px;background:color-mix(in srgb,#51b8ae 16%,transparent);color:color-mix(in srgb,#339c99 53%,var(--dsw-alias-label-primary));padding:0 9px;height:30px}
[data-moon-chat="full"] .moon-expand svg{transform:rotate(180deg)}
@media(max-width:900px){
 /* Only the blue tab strip follows the toggle. Both red regions retain all controls. */
 header:has([data-moon-chat="compact"]) [data-conversation-tabs]{display:none!important}
 ${chatHeader}{min-height:0!important;height:auto!important;padding-block:2px!important;row-gap:0!important;grid-template-rows:auto auto!important}
 ${chatHeader} [data-conversation-tabs]{flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;min-width:0;scrollbar-width:none;gap:2px!important;min-height:0!important;height:34px!important;margin:0!important}
 ${chatHeader} [data-conversation-tabs] [role=tab]{white-space:nowrap!important;flex:0 0 auto!important;min-width:max-content!important;padding:0 10px!important;word-break:keep-all!important;font-size:13px!important;height:34px!important;min-height:0!important}
 ${chatHeader} [class*="_titleRow"]{height:38px!important;min-height:0!important;min-width:0;gap:4px!important;margin-block:0!important;padding-block:0!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none}
 ${chatHeader} [data-conversation-header-leading]{min-height:0!important;height:38px!important;padding-block:0!important;align-self:center}
 ${chatHeader} :is([class*="_titleCluster"],[class*="_headerActions"],[class*="_headerUtilities"],[data-conversation-header-corner]){gap:3px!important;flex-shrink:0!important;margin-block:0!important;padding-block:0!important}
 ${chatHeader} [class*="_titleCluster"]{min-width:0!important;flex-shrink:1!important;overflow-x:auto;scrollbar-width:none}
 ${chatHeader} [class*="_crumbs"]{min-width:0!important;flex-shrink:1!important}
 ${chatHeader} [data-moon-chat]{gap:1px}
 ${chatHeader} [data-moon-chat] button{min-width:29px;height:30px}
 ${chatHeader} [data-moon-chat] .moon-expand{padding-inline:6px;gap:1px;height:27px}
 ${chatHeader} [data-conversation-tabs]::-webkit-scrollbar,${chatHeader} [class*="_titleRow"]::-webkit-scrollbar,${chatHeader} [class*="_titleCluster"]::-webkit-scrollbar{display:none}
 ${chatSeat}{--dsh-composer-side-clearance:8px;padding-block:2px max(3px,env(safe-area-inset-bottom))!important;min-height:0!important}
 ${chatSeat} div:has(> [data-composer-card]){gap:2px!important;padding-block:0!important;margin-block:0!important}
 ${chatCard}{border-radius:18px!important;padding:5px 9px!important;gap:2px!important;min-height:0!important}
 ${chatCard} [data-input-scroll]{min-height:34px!important;max-height:clamp(64px,24dvh,170px)!important;overflow-y:auto!important;margin:0!important;padding:0!important}
 ${chatCard} [data-input-scroll] > [class*="_grow"]{min-height:0!important;margin:0!important;padding:0!important}
 ${chatCard} :is([data-composer-input],[data-composer-placeholder]){box-sizing:border-box!important;font-size:15px!important;line-height:22px!important;padding:6px!important;min-height:34px!important;margin:0!important}
 ${chatCard} [data-composer-placeholder]{text-overflow:ellipsis;white-space:nowrap;overflow:hidden;max-width:100%}
 ${chatCard} > [class*="_row"]{gap:2px 6px!important;min-height:32px!important;margin:0!important;padding:0!important}
 ${chatCard} > [class*="_row"] > :is([class*="_tools"],[class*="_trailing"]){align-items:center!important;gap:5px!important;min-height:32px!important;padding-block:0!important;margin-block:0!important}
 ${chatCard} [class*="_standardControls"]{min-width:0!important;gap:5px!important;font-size:12px!important}
 ${chatCard} button[class*="_primary"]{width:32px!important;height:32px!important;min-width:32px!important;border-radius:50%!important}
 ${chatCard} ~ [class*="_dock"]{display:flex!important;align-items:center!important;flex-flow:row nowrap!important;min-height:30px!important;height:auto!important;max-width:100%;padding:1px 4px!important;margin-block:0!important;gap:8px!important;overflow-x:auto!important;scrollbar-width:none;white-space:nowrap;font-size:11px!important}
 ${chatCard} ~ [class*="_dock"] > *{flex-shrink:0!important;min-width:max-content!important;white-space:nowrap!important;line-height:1.3!important}
 ${chatCard} ~ [class*="_dock"]::-webkit-scrollbar{display:none}
 ${chatSeat} [data-dsh-persona-dock]{display:flex!important;flex-flow:row nowrap!important;align-items:center!important;gap:4px!important;min-width:max-content!important;white-space:nowrap!important;font-size:11px!important;padding:0!important;margin:0!important}
 ${chatSeat} [data-dsh-persona-dock] > *{flex-shrink:0!important;white-space:nowrap!important;font-size:11px!important;line-height:1.4!important;padding-block:2px!important}
 [data-conversation-content] [data-chat-flow] :is([class*="_feedback"],[class*="_footer"],[class*="_timestamp"],time){color:var(--dsw-alias-label-primary);text-shadow:0 1px 4px var(--dsw-alias-bg-base)}
}

[data-dsh-nest]{position:relative;isolation:isolate}
[data-dsh-nest] .nest-face{display:inline-grid;place-items:center;width:30px;height:30px;object-fit:cover;border-radius:50%;background:var(--dsw-alias-bg-layer-2);font-size:17px;vertical-align:middle}
[data-dsh-nest] .nest-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
[data-dsh-nest] button.nest-link{background:none;border:none;color:var(--dsw-alias-state-business-primary);font-size:13px;padding:3px 6px}
[data-dsh-nest] button.nest-quote{border:0;border-inline-start:3px solid var(--dsw-alias-state-business-primary);max-width:96%;text-align:start;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;color:var(--dsw-alias-label-secondary)}
[data-dsh-nest] .nest-row{grid-template-columns:minmax(0,1fr)}
[data-dsh-nest] .nest-picked{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:3px;border-radius:12px}
[data-dsh-nest] .nest-archive{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);padding:12px;gap:10px;min-height:0}
[data-dsh-nest] .nest-results{overflow:auto;overscroll-behavior:contain;flex:1;min-height:0;padding:6px}
[data-dsh-nest] .nest-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(145px,100%),1fr));gap:10px;align-content:start}
[data-dsh-nest] .nest-tile{overflow:hidden;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);border-radius:14px;padding:6px;overflow-wrap:anywhere}
[data-dsh-nest] .nest-tile .nest-image-slot{aspect-ratio:1;display:grid;place-items:center;overflow:hidden;border-radius:9px}
[data-dsh-nest] .nest-tile img.nest-image{width:100%;height:100%;max-height:none;object-fit:cover}
[data-dsh-nest] .nest-archive button.nest-result{width:100%;display:block;text-align:start;margin-bottom:8px;overflow-wrap:anywhere;padding:10px;white-space:pre-wrap}
[data-dsh-nest] .nest-entry .nest-filter{flex:1 1 120px;width:auto;min-width:0;max-width:100%}
[data-dsh-nest] .nest-replybar{display:flex;align-items:center;gap:6px;font-size:13px;padding-bottom:6px}
[data-dsh-nest] .nest-replybar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
[data-dsh-nest] button.nest-jump{align-self:center;border-radius:24px;margin:3px;padding-inline:16px;color:var(--dsw-alias-state-business-primary);box-shadow:0 2px 8px #0002}
[data-dsh-nest] .nest-photo{display:block;width:100%;padding:0;border:0;background:transparent}
[data-dsh-nest] .nest-archive .nest-image{max-width:100%}

[data-dsh-nest]{display:flex;flex-direction:column;flex:1;height:100%;min-height:0;min-width:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font:inherit}
[data-dsh-nest] *{box-sizing:border-box}
[data-dsh-nest] button,[data-dsh-nest] select,[data-dsh-nest] input,[data-dsh-nest] textarea{font:inherit;color:inherit}
[data-dsh-nest] button{min-height:32px;padding:4px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1);cursor:pointer}
[data-dsh-nest] button:disabled{opacity:.5;cursor:default}
[data-dsh-nest] button[aria-pressed=true],[data-dsh-nest] button.nest-send{background:var(--dsw-alias-state-business-tertiary);border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary)}
[data-dsh-nest] .nest-box{padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l3);max-height:42vh;overflow:auto}
[data-dsh-nest] .nest-members,[data-dsh-nest] .nest-targets,[data-dsh-nest] .nest-entry{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
[data-dsh-nest] .nest-entry{margin-top:8px}
[data-dsh-nest] .nest-follow-select{min-height:32px;max-width:100%;padding:4px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
[data-dsh-nest] .nest-entry select,[data-dsh-nest] .nest-entry input{min-height:34px;min-width:0;width:min(300px,100%);padding:4px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
[data-dsh-nest] .nest-main{max-width:760px;margin:0 auto}
[data-dsh-nest] .nest-mentions{color:var(--dsw-alias-state-business-primary)}
[data-dsh-nest] .nest-receipt{max-width:100%;text-align:end;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
[data-dsh-nest] .nest-receipt button{margin-inline-start:4px;font-size:12px;min-height:26px}
/* The launcher is outside the room DOM; hide only while the room is mounted. */
body:has([data-dsh-nest]) .dshp-launch{display:none!important}
[data-dsh-nest] .nest-image{display:block;max-width:100%;max-height:340px;width:auto;height:auto;object-fit:contain;border-radius:9px}
[data-dsh-nest] .nest-image-slot{min-width:46px;min-height:24px;margin:3px 0}
[data-dsh-nest] .nest-meme-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:6px;max-height:25dvh;overflow:auto}
[data-dsh-nest] .nest-meme-grid .nest-image{max-height:88px}
[data-dsh-nest] .nest-attach{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
[data-dsh-nest] .nest-attach input:not([type=file]){min-width:0;flex:1;padding:5px}
[data-dsh-nest] .nest-draft-image{max-height:72px;max-width:100%;border-radius:6px}
[data-dsh-nest] .nest-draft-list{display:flex;flex-wrap:wrap;gap:6px;max-height:22dvh;overflow:auto;width:100%}
[data-dsh-nest] .nest-error{font-size:12px;color:var(--dsw-alias-state-error-primary);margin-top:4px}
[data-dsh-nest] .nest-qq{display:grid;gap:8px}
[data-dsh-nest] .nest-qq label{display:grid;gap:4px;min-width:0}
[data-dsh-nest] .nest-qq input{min-height:36px;max-width:100%;padding:4px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
[data-dsh-nest] .nest-qq-actions{display:flex;flex-wrap:wrap;gap:6px}
/* 月湾：沿用宿主明暗主题，强调色只用于导航、发言人和发送。 */
[data-dsh-nest]{--ink:var(--dsw-alias-label-primary);--dim:var(--dsw-alias-label-secondary);--paper:var(--dsw-alias-bg-base);--line:color-mix(in srgb,var(--ink) 10%,transparent);--sea:color-mix(in srgb,#359e9c 65%,var(--ink));--foam:color-mix(in srgb,#47bdb3 13%,transparent);overflow:hidden}
[data-dsh-nest] button{touch-action:manipulation;transition:background .15s,border-color .15s}
[data-dsh-nest] button:active:not(:disabled){background-color:var(--foam)}
[data-dsh-nest] button:focus-visible{outline:2px solid var(--sea);outline-offset:1px}
[data-dsh-nest] .nest-top,[data-dsh-nest] .nest-switch{display:flex;align-items:center;gap:5px;flex:none;padding:7px 12px;border-bottom:1px solid var(--line);background:linear-gradient(105deg,var(--foam),transparent 75%)}
[data-dsh-nest] .nest-heading{flex:1;min-width:0;padding-left:4px}
[data-dsh-nest] .nest-heading h1{margin:0;font-size:16px;letter-spacing:.06em;line-height:1.4;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-weight:650}
[data-dsh-nest] .nest-heading span{display:block;color:var(--dim);font-size:11px;line-height:1.45}
[data-dsh-nest] .nest-icon,[data-dsh-nest] .nest-history,[data-dsh-nest] .nest-options,[data-dsh-nest] .nest-reply-icon,[data-dsh-nest] .nest-compose .nest-send{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;padding:0;width:38px;height:38px;background:none;border:0;border-radius:50%;color:var(--ink)}
[data-dsh-nest] .nest-history,[data-dsh-nest] .nest-options{width:auto;border-radius:22px;background:var(--foam);color:var(--sea);padding:0 12px;font-size:13px;height:34px}
[data-dsh-nest] .nest-options{flex:0 1 auto;min-width:0;margin-right:auto;font-size:12px;padding:0 9px}
[data-dsh-nest] .nest-options span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-dsh-nest] .nest-options svg{flex:none}
[data-dsh-nest] button[aria-expanded=true]{background:var(--sea);color:var(--paper)}
[data-dsh-nest] .nest-switch .nest-icon{margin-left:auto}
[data-dsh-nest] .nest-box{font-size:14px;min-height:0}
[data-dsh-nest] .nest-box summary{padding:9px 0;color:var(--sea);cursor:pointer}
[data-dsh-nest] .nest-flow{flex:1 1 0;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:6px 13px 4px;background:radial-gradient(ellipse at 0 0,color-mix(in srgb,#9690f0 6%,transparent),transparent 58%),radial-gradient(ellipse at 95% 100%,color-mix(in srgb,#38b8ad 6%,transparent),transparent 60%);scrollbar-width:thin}
[data-dsh-nest] .nest-flow .nest-main>button{display:block;margin:6px auto;background:transparent;border:0;font-size:12px;color:var(--dim)}
[data-dsh-nest] .nest-date{display:flex;align-items:center;gap:12px;margin:12px auto;font-size:11px;width:60%;justify-content:center;color:var(--dim)}
[data-dsh-nest] .nest-date:before,[data-dsh-nest] .nest-date:after{content:'';height:1px;flex:1;background:var(--line)}
[data-dsh-nest] .nest-row{display:grid;justify-items:start;gap:4px;margin:6px 0 16px;--tone:color-mix(in srgb,#9185e5 64%,var(--ink))}
[data-dsh-nest] .nest-post{position:relative;padding-left:43px;min-width:0;scroll-margin-block:20px}
[data-dsh-nest] .nest-post[data-tone=mint]{--tone:var(--sea)}
[data-dsh-nest] .nest-post.nest-user{padding-left:0;padding-right:43px;justify-items:end;--tone:color-mix(in srgb,#d09338 62%,var(--ink))}
[data-dsh-nest] .nest-post>.nest-face{position:absolute;left:0;top:3px;width:34px;height:34px;background:color-mix(in srgb,var(--tone) 16%,var(--paper));box-shadow:0 0 0 1px color-mix(in srgb,var(--tone) 22%,transparent);font-size:19px}
[data-dsh-nest] .nest-user>.nest-face{left:auto;right:0}
[data-dsh-nest] .nest-meta,[data-dsh-nest] .nest-hint{font-size:12px;color:var(--dim);overflow-wrap:anywhere}
[data-dsh-nest] .nest-post .nest-meta{flex-wrap:nowrap;max-width:100%;min-width:0;gap:8px}
[data-dsh-nest] .nest-user .nest-meta{flex-direction:row-reverse}
[data-dsh-nest] .nest-meta b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--tone);font-size:13px}
[data-dsh-nest] .nest-meta time{font-size:11px;font-variant-numeric:tabular-nums}
[data-dsh-nest] .nest-reply-icon{width:36px;height:31px;color:var(--dim)}
[data-dsh-nest] .nest-reply-icon svg{width:16px}
[data-dsh-nest] .nest-bubble{margin:0;min-width:0;max-width:min(100%,540px);border-radius:4px 17px 17px 17px;padding:10px 13px;background:color-mix(in srgb,var(--tone) 5%,var(--dsw-alias-bg-layer-1));border:1px solid var(--line);font-size:15px;line-height:1.62;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 2px 6px #00000006}
[data-dsh-nest] .nest-user .nest-bubble{border-radius:17px 4px 17px 17px;background:color-mix(in srgb,#4cbcb7 17%,var(--paper));border-color:color-mix(in srgb,#4cbcb7 24%,transparent)}
[data-dsh-nest] .nest-bubble button.nest-quote{display:block;max-width:100%;width:100%;text-align:left;min-height:29px;padding:4px 8px;margin:0 0 7px;border-radius:3px 8px 8px 3px;border-color:var(--tone);background:color-mix(in srgb,var(--tone) 9%,transparent);font-size:12px;line-height:1.55;color:var(--dim)}
[data-dsh-nest] .nest-bubble button.nest-quote b{color:var(--tone);font-weight:550}
[data-dsh-nest] .nest-receipts{display:flex;flex-wrap:wrap;gap:2px 9px;max-width:100%}
[data-dsh-nest] .nest-receipts:empty,[data-dsh-nest] .nest-draft-list:empty{display:none}
[data-dsh-nest] .nest-user .nest-receipts{justify-content:flex-end}
[data-dsh-nest] .nest-receipt{font-size:11px;text-align:start}
[data-dsh-nest] footer{flex:none;z-index:1;padding:4px 12px 8px;border-top:1px solid var(--line);background:var(--paper);padding-bottom:calc(max(8px,env(safe-area-inset-bottom,0px)) + var(--nest-keyboard-overlap,var(--dsh-android-ime-bottom,0px)))}
[data-dsh-nest] footer>.nest-main{max-height:calc(var(--nest-visible-height,100dvh) * .68);overflow:auto;overscroll-behavior:contain}
[data-dsh-nest] .nest-targets{padding:8px 0;max-height:22dvh;overflow:auto;font-size:13px;border-bottom:1px solid var(--line)}
[data-dsh-nest] .nest-targets button{max-width:100%;overflow-wrap:anywhere;border-radius:18px}
[data-dsh-nest] .nest-follow-select{flex:1 1 110px;min-width:0;max-width:100%}
[data-dsh-nest] .nest-stop{color:var(--dsw-alias-state-error-primary);font-size:12px;border:0;padding:3px}
[data-dsh-nest] .nest-compose{display:grid;grid-template-columns:minmax(0,1fr) 36px;align-items:end;gap:4px;border:1px solid var(--line);border-radius:22px;background:var(--dsw-alias-bg-layer-1);padding:3px 5px 3px 3px;margin:3px 0 0}
[data-dsh-nest] .nest-compose:focus-within{border-color:var(--sea);box-shadow:0 0 0 2px var(--foam)}
[data-dsh-nest] .nest-compose textarea{width:100%;min-width:0;min-height:40px;max-height:clamp(60px,22dvh,170px);font-size:15px;line-height:22px;overflow-y:auto;border:0;border-radius:18px;padding:9px 10px;resize:none;outline:none;background:transparent}
[data-dsh-nest][data-nest-keyboard] .nest-compose textarea{max-height:max(44px,calc(var(--nest-visible-height,60dvh) * .28))}
[data-dsh-nest] .nest-compose .nest-send{justify-self:end;width:34px;height:34px;margin:3px 0;background:var(--sea);color:var(--paper)}
[data-dsh-nest] .nest-compose .nest-send:disabled{background:var(--line);color:var(--dim);opacity:.8}
[data-dsh-nest] .nest-compose .nest-send svg{stroke-width:2.4}
[data-dsh-nest] .nest-replybar{padding:5px 9px;border-radius:10px;background:var(--foam);color:var(--sea)}
[data-dsh-nest] .nest-archive{background:linear-gradient(170deg,var(--foam),transparent 32%),var(--paper);padding-top:14px}
[data-dsh-nest] .nest-archive .nest-members button{font-size:13px;border-radius:18px}
[data-dsh-nest] .nest-archive .nest-members button[aria-pressed=true]{background:var(--sea);color:var(--paper);border-color:transparent}
[data-dsh-nest] .nest-tile{border-radius:16px;border-color:var(--line)}
[data-dsh-nest] .nest-tile .nest-link{color:var(--sea)}
[data-dsh-nest] .nest-archive .nest-result{border-radius:14px;line-height:1.6;font-size:14px}
[data-dsh-nest] .nest-result .nest-meta{color:var(--sea);margin-bottom:4px}
[data-dsh-nest] button.nest-star{padding:2px;width:30px;flex:none;background:none;border:0;color:var(--dim);font-size:18px}
[data-dsh-nest] button.nest-star[aria-pressed=true]{color:#db9c34}
.home-panel{font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.home-panel .home-tabs{display:flex;overflow-x:auto;gap:4px;padding:8px;flex:none;scrollbar-width:none;border-bottom:1px solid var(--line)}
.home-panel .home-tabs button{white-space:nowrap;flex:1;font-size:13px;padding:6px 9px;border:0;border-radius:18px;background:transparent}
.home-panel .home-tabs button[aria-pressed=true]{background:var(--foam);color:var(--sea);font-weight:650}
.home-panel .home-scroll{flex:1;overflow:auto;min-height:0;display:flex;flex-direction:column;gap:12px;padding:15px max(14px,calc((100% - 780px)/2)) max(30px,env(safe-area-inset-bottom));background:linear-gradient(165deg,var(--foam),transparent 44%)}
.home-panel .home-scroll>*{flex:none;min-width:0}
.home-panel .home-rooms{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(234px,100%),1fr));gap:12px}
.home-panel .home-room,.home-panel .home-banner{position:relative;isolation:isolate;overflow:hidden;border-radius:22px;padding:20px;color:white;background:var(--hue,#214861)}
.home-panel .home-room:before,.home-panel .home-banner:before{position:absolute;inset:0;content:'';z-index:-1;background:linear-gradient(65deg,#10153299,#10153222),var(--cover,radial-gradient(circle at 82% 33%,#ffda99 0 18px,transparent 19px));background-size:cover;background-position:center}
.home-panel .home-room:after,.home-panel .home-banner:after{content:'';position:absolute;width:75%;height:120px;right:-12%;bottom:-72px;transform:rotate(-14deg);border-radius:50%;background:#ffffff19;box-shadow:0 -16px #ffffff0a,0 -35px #ffffff0a;z-index:-1}
.home-panel .home-art,.home-panel .home-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;min-width:0}
.home-panel .home-art .nest-face{width:48px;height:48px;box-shadow:0 0 0 3px #ffffff30;margin-right:5px}
.home-panel .home-art b,.home-panel .home-banner strong{font-size:19px;letter-spacing:.05em}
.home-panel .home-art,.home-panel .home-room p{font-size:13px;text-shadow:0 1px 4px #102035}
.home-panel .home-room button,.home-panel .home-banner button{color:#1d3841;border:0;background:#fffffff0;font-size:13px;padding:7px 12px;border-radius:18px}
.home-panel .home-room button+button{color:white;background:#13233866;border:1px solid #ffffff55}
.home-panel .home-card{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:13px;border-radius:15px;border:1px solid var(--line);background:var(--dsw-alias-bg-layer-1)}
.home-panel .home-card h2{margin:0;color:var(--sea)}
.home-panel input:not([hidden]),.home-panel select,.home-panel label{min-width:0;max-width:100%;font-size:14px;padding:8px 10px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--line);border-radius:10px}
.home-panel .home-bar input,.home-panel .home-name{flex:1;min-width:0}
.home-panel button{max-width:100%;overflow-wrap:anywhere;font-size:13px}
.home-panel .home-name,.home-panel .home-row,.home-panel .home-edge{text-align:left;white-space:pre-wrap;line-height:1.6;padding:9px}
.home-panel .home-edge{color:var(--sea);background:var(--foam);border:0;font-size:12px}
.home-panel .home-wall-preview{position:relative;display:flex;flex-direction:column;gap:30px;justify-content:center;min-height:225px;border-radius:16px;background-size:cover;overflow:hidden;padding:16px}
.home-panel .home-wall-preview span{position:relative;align-self:flex-start;border-radius:12px;padding:7px 10px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 67%,transparent)}
.home-panel .home-wall-preview span:last-child{align-self:flex-end;background:var(--dsw-alias-bg-layer-2)}
.home-panel .home-meter{display:flex;overflow:hidden;height:10px;border-radius:8px;background:var(--line)}
.home-panel .nest-archive{overflow-wrap:anywhere}
`;
    const button = (label, onClick, props = {}) => h('button', { type:'button', onClick, ...props }, label);
    const paths={
      menu:'M3 6h18M3 12h18M3 18h18',home:'M3 10l9-7 9 7v10h-6v-7H9v7H3z',back:'M15 5l-7 7 7 7',album:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 16l5-5 5 5 3-3 5 5M16 8h.01',
      people:'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6',
      history:'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
      smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 10h.1M16 10h.1M8 14q4 5 8 0',
      reply:'M10 6l-7 6 7 6v-4q8-1 11 5 0-10-11-10z',
      send:'M12 19V5M5 12l7-7 7 7',tune:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      down:'M6 9l6 6 6-6',close:'M6 6l12 12M18 6L6 18'
    };
    const icon=(key,size=19)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[key]}));
    const ib=(key,label,fn,props={})=>button(icon(key),fn,{className:'nest-icon',title:label,'aria-label':label,...props});
    const day=t=>new Date(t).toLocaleDateString();
    const timestamp = (value) => new Date(value).toLocaleTimeString(undefined, { hour:'2-digit', minute:'2-digit' });
    const newId = () => {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
      const hex = [...bytes].map((n) => n.toString(16).padStart(2,'0')).join('');
      return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    };
    function NestIcon({ size = 18 }) {
      return h('svg', { width:size, height:size, viewBox:'0 0 20 20', fill:'none', 'aria-hidden':true, stroke:'currentColor', strokeWidth:1.4, strokeLinecap:'round', strokeLinejoin:'round' },
        h('path', { d:'M3 8.5 10 3l7 5.5v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z' }),
        h('path', { d:'M7 11h6m-5 2.5h4' }));
    }
    const qqProblems = {'invalid-config':'原配置无效，可重新填写。','socket-error':'未连到本机 OneBot，请确认它在运行、端口和令牌正确。','connect-failed':'连接失败。','login-not-confirmed':'未确认 QQ 登录，请在 OneBot 检查扫码状态。','login-id-mismatch':'实际登录 QQ 号与填写的不符。','send-not-confirmed':'上一条 QQ 出站状态未知，未自动重发。','send-rejected':'OneBot 拒绝了上一条发送。','empty-room':'小窝里还没有绑定任何成员。','input-rate-limit':'收到太多消息，部分消息未投递。'};
    function QqSettings({ call }) {
      const [status, setStatus] = r.useState(null);
      const [form, setForm] = r.useState(null);
      const [saving, setSaving] = r.useState(false);
      const [issue, setIssue] = r.useState('');
      const mounted = r.useRef(false);
      const savingRef = r.useRef(false);
      const generation = r.useRef(0);
      const reflect = (v) => { setForm({ port:String(v.port), groupId:v.groupId, botId:v.botId, users:v.allowedUsers.join('，'), token:'', hasToken:v.hasToken }); setStatus(v); };
      r.useEffect(() => {
        mounted.current = true;
        const ctrl = new AbortController();
        let timer;
        async function poll() {
          const version = generation.current;
          try {
            const v = await call('qq-status', {}, ctrl.signal);
            if (!ctrl.signal.aborted && generation.current === version && !savingRef.current) setStatus(v);
          } catch {}
          if (!ctrl.signal.aborted) timer = setTimeout(poll,2200);
        }
        call('qq-config', {}, ctrl.signal).then((v) => { if (!ctrl.signal.aborted) { reflect(v); poll(); } }, (e) => { if (!ctrl.signal.aborted) setIssue(e.message); });
        return () => { mounted.current = false; ctrl.abort(); clearTimeout(timer); };
      }, [call]);
      async function save(enabled) {
        if (!form || savingRef.current) return;
        setSaving(true); setIssue(''); savingRef.current = true; generation.current++;
        try {
          const payload = enabled ? { enabled, port:Number(form.port), groupId:form.groupId, botId:form.botId, allowedUsers:form.users.split(/[\s,，、]+/u).filter(Boolean), accessToken:form.token } : { enabled };
          const v = await call('qq-save', payload);
          if (mounted.current) reflect(v);
        } catch (e) { if (mounted.current) setIssue(e.message); }
        finally { generation.current++; savingRef.current = false; if (mounted.current) setSaving(false); }
      }
      const field = (label, key, props = {}) => h('label', null, label, h('input', { value:form[key], disabled:saving, onChange:(e) => setForm({ ...form, [key]:e.target.value }), ...props }));
      const info = status?.connected ? '已核对 QQ 登录账号' : status?.enabled ? '等待同机 OneBot' : '未启用';
      return h('section',{className:'nest-box nest-qq','aria-label':'本机 QQ 桥接'},
        h('strong', null, '本机 QQ 桥接 · ', info),
        h('div',{className:'nest-hint'},'只接一台手机上的 OneBot。加入群里的只有你选中的原会话；不会同步 DSH 私聊。'),
        status?.problem && h('div',{className:'nest-error'},qqProblems[status.problem] || '请核对本机 OneBot 状态。'),
        form && h(r.Fragment, null,
          field('OneBot 端口（127.0.0.1）','port',{ inputMode:'numeric',maxLength:5 }),
          field('私密小窝 QQ 群号','groupId',{ inputMode:'numeric',maxLength:20 }),
          field('专用机器人 QQ 号','botId',{ inputMode:'numeric',maxLength:20 }),
          field('允许发言的 QQ 号（多个用逗号分开）','users',{ maxLength:240 }),
          field('OneBot 访问令牌','token',{ type:'password', autoComplete:'new-password', maxLength:200, placeholder:form.hasToken ? '已保存，留空保留原令牌' : '只填在这里，不发进聊天' }),
          h('div',{className:'nest-qq-actions'},button('保存并连接',() => save(true),{disabled:saving}),button('停用 QQ 桥接',() => save(false),{disabled:saving || !status?.enabled}))),
        issue && h('div',{className:'nest-error',role:'status'},issue));
    }
    function RoomImage({call,messageId,memeId,alt,index = 0}) {
      const [src,setSrc] = r.useState('');
      const [error,setError] = r.useState(false);
      const area = r.useRef(null);
      r.useEffect(() => {
        const abort = new AbortController();
        let url;
        const load = async () => {
          try {
            const result = await call(messageId ? 'media' : 'meme-preview', messageId ? {messageId,index} : {id:memeId},abort.signal);
            if (abort.signal.aborted) return;
            const bytes = Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0));
            url = URL.createObjectURL(new Blob([bytes],{type:result.mediaType}));
            setSrc(url);
          } catch { if (!abort.signal.aborted) setError(true); }
        };
        let observer;
        if (typeof IntersectionObserver === 'function' && area.current) {
          observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); load(); }
          },{rootMargin:'180px'});
          observer.observe(area.current);
        } else load();
        return () => { abort.abort(); observer?.disconnect(); if (url) URL.revokeObjectURL(url); };
      },[call,messageId,memeId,index]);
      return h('div',{className:'nest-image-slot',ref:area},src && !error ? h('img',{className:'nest-image',src,alt,onError:() => setError(true)}) : h('span',{className:'nest-hint'},error ? '图片暂时读不到' : '图片…'));
    }
    function DraftImage({file}) {
      const [src,setSrc] = r.useState('');
      r.useEffect(() => { const url = URL.createObjectURL(file); setSrc(url); return () => URL.revokeObjectURL(url); },[file]);
      return src && h('img',{className:'nest-draft-image',src,alt:'待发送图片'});
    }
    function fileData(file) {
      return new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('读取所选图片失败。'));
        reader.readAsDataURL(file);
      });
    }
    const when = t => new Date(t).toLocaleString(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    const excerpt = m => (m.excerpt ?? m.body ?? '').replace(/\s+/gu,' ').slice(0,100) || '[图片]';
    const faceKey = member => `nest-face:v1:${member || 'self'}`;
    function face(member,author) {
      let src;
      try { src=localStorage.getItem(faceKey(member)); } catch {}
      if(src?.startsWith('data:image/jpeg;base64,'))return h('img',{className:'nest-face',src,alt:author});
      const path=(d,fill,props={})=>h('path',{d,fill,...props});
      const dot=(cx,cy,r,fill='#233252')=>h('circle',{cx,cy,r,fill});
      const line=(d,stroke='#233252')=>path(d,'none',{stroke,strokeWidth:1.6,strokeLinecap:'round'});
      const art=(bg,...parts)=>h('svg',{viewBox:'0 0 48 48',className:'nest-face',role:'img','aria-label':author},dot(24,24,24,bg),...parts);
      if(!member)return art('#ffedce',path('M24 4l4 7 8-2-1 8 8 4-6 6 3 8-9 1-4 8-6-7-9 2 1-9-8-4 6-6-3-8 9 1z','#ffb35f'),dot(24,24,13,'#ffda80'),dot(19,23,1.6),dot(29,23,1.6),line('M21 28q3 3 6 0'));
      if(author.includes('龙'))return art('#c5eee5',path('M12 21Q4 19 4 13l11 2M36 21q8-2 8-8l-11 2','#419b91'),path('M12 18Q8 12 13 5q1 5 6 8M36 18q4-6-1-13-1 5-6 8','#e8ae51'),path('M8 29Q6 11 24 11t16 18Q40 41 24 41T8 29','#62c2ab'),path('M10 32q0-6 14-5t14 5q0 8-14 8t-14-8','#fff6e2'),dot(16,23,2.2),dot(32,23,2.2),dot(12,27,2,'#ffa39b'),dot(36,27,2,'#ffa39b'),line('M21 33q3 3 6 0'),path('M24 12l3 4-3 3-3-3z','#fff4c8'));
      if(author.includes('鱼'))return art('#e1e4ff',path('M6 29C5 15 24 10 31 23Q36 30 39 21Q33 19 34 14Q39 14 41 18Q43 14 48 15Q47 22 42 22Q39 40 19 39Q7 39 6 29','#7889e7'),path('M6 29Q14 37 34 33Q17 47 6 29','#faf9ff'),path('M22 30q2 8 10 6l-4-6','#5769bf'),dot(14,25,2),dot(12,29,2,'#ffabb4'),line('M19 13q-2-6-6-4M20 13q2-6 5-5','#738de2'),dot(10,12,1.5,'#738de2'));
      return h('span',{className:'nest-face','aria-hidden':true},Array.from(author)[0]);
    }
    async function portrait(file) {
      const bitmap = await createImageBitmap(file);
      try {
        const size=Math.min(bitmap.width,bitmap.height), canvas=document.createElement('canvas');
        canvas.width=canvas.height=96;
        const pen=canvas.getContext('2d');
        pen.fillStyle='#f9f5ee'; pen.fillRect(0,0,96,96);
        pen.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,96,96);
        return canvas.toDataURL('image/jpeg',0.85);
      } finally { bitmap.close(); }
    }
    function Archive({call,members,initial,close,reply}) {
      const [mode,setMode]=r.useState('search'), [q,setQ]=r.useState(''), [who,setWho]=r.useState(''), [date,setDate]=r.useState('');
      const [target,setTarget]=r.useState(initial), [context,setContext]=r.useState(null);
      const [page,setPage]=r.useState({items:[],next:null}), [loading,setLoading]=r.useState(false), [error,setError]=r.useState('');
      const [filters,setFilters]=r.useState({mode:'search'});
      const box=r.useRef(null), picked=r.useRef(null), seq=r.useRef(0), offset=r.useRef(0), photo=r.useRef(0);
      const open=(id,index=0)=>{ photo.current=index; if(!target) offset.current=box.current?.scrollTop||0; setTarget(id); };
      function applyFilters(nextMode) {
        const opts={mode:nextMode,q,memberId:who};
        if(date) { const d=new Date(date+'T00:00:00');opts.from=d.getTime();d.setDate(d.getDate()+1);opts.until=d.getTime(); }
        setMode(nextMode);setFilters(opts);offset.current=0;
      }
      async function load(cursor) {
        const run=++seq.current;
        setError('');setLoading(true);
        if(!cursor) {setContext(null);if(!target) setPage({items:[],next:null});}
        try {
          const result=target ? await call('context',{messageId:target}) : await call('browse',{...filters,cursor});
          if(run!==seq.current)return;
          if(target) setContext(result);
          else setPage(old=>cursor?{items:old.items.concat(result.items),next:result.next,filterKey:filters}:{...result,filterKey:filters});
        } catch(e) { if(run===seq.current)setError(e.message); }
        finally { if(run===seq.current)setLoading(false); }
      }
      r.useEffect(()=>{
        if(!target && page.items.length && page.filterKey===filters) return;
        load(); return ()=>{seq.current++;};
      },[target,filters]);
      r.useLayoutEffect(()=>{
        if(context && target) (picked.current?.querySelectorAll('.nest-image-slot')[photo.current] || picked.current)?.scrollIntoView({block:'center'});
        else if(!target && box.current && offset.current!==null){box.current.scrollTop=offset.current;offset.current=null;}
      },[context,page,target]);
      async function pin(m) {
        const run=++seq.current;setLoading(true);setError('');
        try {
          const result=await call('pin',{messageId:m.id,index:m.position,pinned:!m.pinned});
          if(run===seq.current)setPage(old=>({...old,items:mode==='wall'?old.items.filter(x=>x!==m):old.items.map(x=>x===m?{...m,pinned:result.pinned}:x)}));
        } catch(e){if(run===seq.current)setError(e.message);}
        finally{if(run===seq.current)setLoading(false);}
      }
      const label=m=>`${m.author} · ${when(m.published_at)}`;
      const tabs={search:'搜索',album:'群相册',wall:'照片墙'};
      const detail=m=>h('article',{key:m.id,ref:m.id===target?picked:null,className:'nest-row'+(m.id===target?' nest-picked':'')},
        h('div',{className:'nest-meta'},face(m.member_id,m.author),label(m),button('引用',()=>reply(m),{className:'nest-link'})),
        m.quote && button(`↩ ${m.quote.author}：${excerpt(m.quote)}`,()=>open(m.quote.id),{className:'nest-quote'}),
        h('div',{className:'nest-bubble'},m.body,(m.mediaList||[]).map((pic,index)=>h(RoomImage,{key:index,call,messageId:m.id,index,alt:pic.description||'群图'}))));
      const card=m=>mode==='search' ? button(h(r.Fragment,null,h('div',{className:'nest-meta'},label(m)),m.body||'[图片]'),()=>open(m.id),{key:m.id,className:'nest-result'}) :
        h('div',{key:m.id+':'+m.position,className:'nest-tile'},
          button(h(RoomImage,{call,messageId:m.id,index:m.position,alt:m.description||'群图'}),()=>open(m.id,m.position),{className:'nest-photo','aria-label':'定位原图消息'}),
          h('div',{className:'nest-hint'},label(m)),
          button(m.pinned?'★ 从墙上摘下':'☆ 挂上照片墙',()=>pin(m),{disabled:loading,className:'nest-link'}));
      return h('section',{className:'nest-archive',role:'dialog','aria-label':'小窝回忆'},
        h('div',{className:'nest-members'},target ? h(r.Fragment,null,!initial && button('‹ 返回',()=>{setContext(null);setTarget(null);},{'data-nest-route':'archive'}),h('b',null,'原消息与上下文')) :
          Object.entries(tabs).map(([k,v])=>button(v,()=>applyFilters(k),{key:k,'aria-pressed':mode===k})),button('关闭',close,{'data-nest-route':'archive',style:{marginInlineStart:'auto'}})),
        !target && h('form',{className:'nest-entry',onSubmit:e=>{e.preventDefault();applyFilters(mode);}},
          h('input',{className:'nest-filter',value:q,maxLength:160,placeholder:'搜群消息或昵称','aria-label':'关键词',onChange:e=>setQ(e.target.value)}),
          h('select',{className:'nest-filter',value:who,'aria-label':'筛选成员',onChange:e=>setWho(e.target.value)},h('option',{value:''},'全部成员'),h('option',{value:'self'},'你 / QQ'),members.map(m=>h('option',{key:m.id,value:m.id},m.alias+(m.left_at?'（已离开）':'')))),
          h('input',{type:'date',className:'nest-filter',value:date,'aria-label':'本地日期',onChange:e=>setDate(e.target.value)}),
          h('button',{type:'submit',className:'nest-send'},'查找'),button('重置',()=>{setQ('');setWho('');setDate('');offset.current=0;setFilters({mode});})),
        error && h('div',{role:'alert',className:'nest-error'},error),
        h('div',{ref:box,className:'nest-results'+(!target && mode!=='search'?' nest-grid':'')},
          target ? context?.messages.map(detail) : page.items.map(card),
          !target && !loading && !error && !page.items.length && h('p',{className:'nest-hint'},mode==='wall'?'这里还没有照片，去群相册选图挂上吧。':'没有匹配的群消息。'),
          loading && h('p',{role:'status'},'读取中…'),!target && page.next && button('查看更多',()=>load(page.next),{disabled:loading})));
    }
    function Page({ call, leave }) {
      const [state, setState] = r.useState(null);
      const [history, setHistory] = r.useState([]);
      const [older, setOlder] = r.useState(null);
      const [paging, setPaging] = r.useState(false);
      const [sessions, setSessions] = r.useState(null);
      const [sessionQuery, setSessionQuery] = r.useState('');
      const [loadedQuery, setLoadedQuery] = r.useState('');
      const [nextOffset, setNextOffset] = r.useState(null);
      const [adding, setAdding] = r.useState(false),[changing,setChanging]=r.useState(null);
      const [nativeId, setNativeId] = r.useState('');
      const [alias, setAlias] = r.useState('');
      const [membersOpen, setMembersOpen] = r.useState(false);
      const [qqOpen, setQqOpen] = r.useState(false);
      const [mentions, setMentions] = r.useState([]);
      const [archive,setArchive]=r.useState(null),[reply,setReply]=r.useState(null);
      const [away,setAway]=r.useState(false),[pending,setPending]=r.useState(0);
      const prev=r.useRef(null), [,refreshFace]=r.useState(0);
      function avatarEdit(member,alias) {
        return h('div',{key:member||'self',className:'nest-members'},face(member,alias),alias,
          h('label',{className:'nest-hint'},'换头像',h('input',{type:'file',accept:'image/jpeg,image/png,image/webp',style:{display:'none'},onChange:async e=>{
            const file=e.target.files?.[0];e.target.value='';if(!file)return;
            try {localStorage.setItem(faceKey(member),await portrait(file));refreshFace(n=>n+1);}catch{setProblem('头像保存失败，请换张小图。');}
          }})),button('还原',()=>{localStorage.removeItem(faceKey(member));refreshFace(n=>n+1);},{className:'nest-link'}));
      }
      function chooseReply(m){setReply(m);setArchive(null);window.requestAnimationFrame(()=>composer.current?.focus());}
      function latest(){keepBottom.current=true;setPending(0);setAway(false);if(flow.current)flow.current.scrollTop=flow.current.scrollHeight;}
      function jump(id){
        const el=flow.current?.querySelector(`[data-post="${id}"]`);
        if(!el){setArchive({id});return;}
        keepBottom.current=false;el.scrollIntoView({block:'center'});el.classList.add('nest-picked');setTimeout(()=>el.classList.remove('nest-picked'),1700);
      }
      const [optionsOpen,setOptionsOpen]=r.useState(false);
      const [draft, setDraft] = r.useState('');
      const [pictures,setPictures] = r.useState([]);
      const [memeOpen,setMemeOpen] = r.useState(false);
      const [memeQuery,setMemeQuery] = r.useState('');
      const [memes,setMemes] = r.useState(null);
      const filePicker = r.useRef(null);
      const [followCount, setFollowCount] = r.useState('0');
      const [firstSpeaker, setFirstSpeaker] = r.useState('random');
      const [busy, setBusy] = r.useState(false);
      const [problem, setProblem] = r.useState('');
      const [status, setStatus] = r.useState('');
      const room = r.useRef(null);
      const composer = r.useRef(null);
      const flow = r.useRef(null);
      const stamp = r.useRef(0);
      const alive = r.useRef(true);
      const keepBottom = r.useRef(true);
      const actionToken = r.useRef(null);
      const fetchedHistory = r.useRef(false);
      const busyGuard = r.useRef(false);
      const hasActive = Boolean(state?.relay || state?.deliveries?.some((d) => active.has(d.status)));
      const hasActiveRef = r.useRef(hasActive);
      hasActiveRef.current = hasActive;
      const show = (snap) => {
        const last=prev.current, end=snap.messages.at(-1)?.seq;
        if(last?.length && end>last.at(-1).seq && (!keepBottom.current || fetchedHistory.current)){
          const added=snap.messages.filter(m=>m.seq>last.at(-1).seq);
          if(!keepBottom.current)setPending(n=>n+added.length);
          const displaced=last.filter(m=>m.seq<snap.messages[0].seq);
          if(displaced.length){
            if(added.length===snap.messages.length && snap.messages[0].seq>last.at(-1).seq+1){
              // A long offline gap must remain pageable rather than looking contiguous.
              fetchedHistory.current=false;setHistory([]);
            }else{fetchedHistory.current=true;setHistory(old=>old.concat(displaced));}
          }
        }
        if(keepBottom.current){setPending(0);setAway(false);}
        prev.current=snap.messages;setState(snap); if (!fetchedHistory.current) setOlder(snap.older);
      };
      r.useEffect(() => {
        alive.current = true;
        let stopped = false;
        let timer;
        const controller = new AbortController();
        async function poll() {
          const generation = stamp.current;
          try {
            const view = await call('state', {}, controller.signal);
            if (!stopped && stamp.current === generation) { show(view); setStatus(''); }
          } catch (error) {
            if (!stopped && stamp.current === generation) setStatus(error.message || '正在等待小窝服务');
          } finally {
            if (!stopped) timer = setTimeout(poll, hasActiveRef.current ? 1150 : 4500);
          }
        }
        poll();
        return () => { stopped = true; alive.current = false; controller.abort(); clearTimeout(timer); };
      }, [call]);
      r.useLayoutEffect(() => {
        const element = flow.current;
        if (keepBottom.current && element) element.scrollTop = element.scrollHeight;
      }, [state?.newest]);
      r.useLayoutEffect(() => {
        const panel = room.current;
        if (!panel) return;
        const viewport = window.visualViewport;
        let frame = 0;
        let restingHeight = 0;
        const measure = () => {
          const { top, bottom } = panel.getBoundingClientRect();
          const focused = document.activeElement === composer.current;
          const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
          const visibleTop = viewport?.offsetTop ?? 0;
          const nativeInset = parseFloat(window.getComputedStyle(panel).getPropertyValue('--dsh-android-ime-bottom')) || 0;
          const overlap = viewport ? Math.max(0, bottom - visibleBottom) : (focused ? Math.max(0,nativeInset) : 0);
          const height = Math.max(0, Math.min(bottom - overlap, visibleBottom) - Math.max(top, visibleTop));
          if (!focused && nativeInset < 40 && overlap < 40) restingHeight = height;
          const editing = focused && window.matchMedia('(pointer: coarse)').matches &&
            (nativeInset >= 40 || overlap >= 40 || restingHeight - height >= 80);
          // Native resize and a reported IME inset can describe the same keyboard.
          // Reserve only the area that still overlaps the actual panel.
          panel.style.setProperty('--nest-keyboard-overlap', `${Math.ceil(overlap)}px`);
          panel.style.setProperty('--nest-visible-height', `${Math.floor(height)}px`);
          panel.toggleAttribute('data-nest-keyboard', editing);
          if (keepBottom.current && flow.current) flow.current.scrollTop = flow.current.scrollHeight;
        };
        const schedule = () => { window.cancelAnimationFrame(frame); frame = window.requestAnimationFrame(measure); };
        measure();
        window.addEventListener('resize', schedule);
        viewport?.addEventListener('resize', schedule);
        viewport?.addEventListener('scroll', schedule);
        panel.addEventListener('focusin', schedule);
        panel.addEventListener('focusout', schedule);
        const observer = new ResizeObserver(schedule);
        observer.observe(panel);
        return () => {
          window.cancelAnimationFrame(frame);
          window.removeEventListener('resize', schedule);
          viewport?.removeEventListener('resize', schedule);
          viewport?.removeEventListener('scroll', schedule);
          panel.removeEventListener('focusin', schedule);
          panel.removeEventListener('focusout', schedule);
          observer.disconnect();
        };
      }, []);
      async function action(endpoint, payload, run) {
        if (busyGuard.current) return;
        busyGuard.current = true;
        setBusy(true); setProblem(''); stamp.current++;
        try {
          const value = await call(endpoint, typeof payload === 'function' ? await payload() : payload);
          if (!alive.current) return;
          stamp.current++;
          run(value);
        } catch (error) {
          if (endpoint === 'send' && actionToken.current) actionToken.current.uploads = {};
          if (alive.current) setProblem(error.message);
        }
        finally { busyGuard.current = false; if (alive.current) setBusy(false); }
      }
      const joined = (state?.members || []).filter((m) => !m.left_at);
      const speaker=firstSpeaker==='random'?'随机首句':joined.find(m=>m.id===firstSpeaker)?.alias || '同时回复';
      r.useLayoutEffect(()=>{
        const el=composer.current;
        if(el?.style){el.style.height='auto';el.style.height=Math.max(40,el.scrollHeight+2)+'px';}
        if(keepBottom.current && flow.current)flow.current.scrollTop=flow.current.scrollHeight;
      },[draft,optionsOpen,reply,memeOpen,pictures,membersOpen,qqOpen]);
      const chosenSession = sessions?.find((s) => s.id === nativeId);
      const mentionIds = mentions.filter((x) => joined.some((m) => m.id === x));
      function loadSessions(query, offset = 0) {
        action('sessions', { query, offset }, (v) => {
          setSessions((old) => offset ? [...new Map([...(old || []), ...v.sessions].map((s) => [s.id,s])).values()] : v.sessions);
          setLoadedQuery(query); setNextOffset(v.nextOffset);
          if (!offset) setNativeId('');
        });
      }
      function openAdd(member) {
        const m=member?.session_id?member:null;
        setChanging(m);setAlias(m?.alias||'');setNativeId('');
        setAdding(true); setQqOpen(false); setMembersOpen(true);
        setSessionQuery(''); loadSessions('');
      }
      function addMember() {
        if(changing&&!window.confirm('将「'+changing.alias+'」换到所选会话？新会话会接收后续群消息和待补读内容。'))return;
        action(changing?'switch-session':'add', { sessionId: nativeId, alias, ...(changing?{memberId:changing.id}:{}) }, (v) => { show(v); setAdding(false); setNativeId(''); setAlias(''); });
      }
      function send() {
        const text = draft.trim();
        if ((!text && !pictures.length) || !joined.length || busyGuard.current) return;
        if (pictures.some((p) => p.file && p.kind === 'meme' && !p.description?.trim())) { setProblem('请填写表情包描述。'); return; }
        const count = followCount === 'unlimited' ? followCount : Number(followCount);
        const first = firstSpeaker === 'all' || firstSpeaker === 'random' || joined.some((m) => m.id === firstSpeaker) ? firstSpeaker : 'all';
        const key = JSON.stringify([text, mentionIds, count, first, reply?.id, pictures.map((p) => [p.key,p.kind,p.description])]);
        if (actionToken.current?.key !== key) actionToken.current = { key, clientId:newId(), uploads:{} };
        const token = actionToken.current;
        action('send', async () => {
          const images = [];
          for (const picture of pictures) {
            if (picture.file) {
              if (!token.uploads[picture.key]) {
                const staged = await call('upload-stage',{upload:{data:await fileData(picture.file),name:picture.file.name,kind:picture.kind,description:picture.description}});
                token.uploads[picture.key] = staged.id;
              }
              images.push({uploadId:token.uploads[picture.key]});
            } else images.push({memeId:picture.memeId});
          }
          return {text,replyTo:reply?.id,mentions:mentionIds,clientId:token.clientId,followCount:count,firstSpeaker:first,...(images.length ? {images} : {})};
        }, (v) => {
          actionToken.current = null; latest(); setOptionsOpen(false); setMemeOpen(false); setReply(null); setDraft(''); setPictures([]); setMentions([]); show(v.state);
        });
      }
      async function olderMessages() {
        if (paging || !older) return;
        setPaging(true); setProblem('');
        const element = flow.current;
        const before = element ? { top:element.scrollTop, height:element.scrollHeight } : null;
        try {
          const more = await call('state', { before: older });
          if (!alive.current) return;
          fetchedHistory.current = true; keepBottom.current = false;
          setHistory((old) => [...more.messages, ...old]); setOlder(more.older);
          if (before) window.requestAnimationFrame(() => { if (flow.current === element) element.scrollTop = before.top + element.scrollHeight - before.height; });
        } catch (error) { if (alive.current) setProblem(error.message); }
        finally { if (alive.current) setPaging(false); }
      }
      function roomBack(){
        if(archive){const child=room.current?.querySelector('[data-nest-route=archive]');if(child)child.click();else setArchive(null);return;}
        if(adding){setAdding(false);return;}
        if(membersOpen||qqOpen){setMembersOpen(false);setQqOpen(false);return;}
        if(memeOpen){setMemeOpen(false);return;}
        if(optionsOpen){setOptionsOpen(false);return;}
        if(reply){setReply(null);return;}
        leave();
      }
      const messages = [...new Map([...history, ...(state?.messages ?? [])].map((m) => [m.id,m])).values()].sort((a,b) => a.seq - b.seq);
      return h('section', { ref:room, 'data-dsh-nest':true, 'aria-label':'家庭小窝' },
        h('header',{className:'nest-top'},ib('back','返回',roomBack,{'data-nest-route':'chat'}),
          h('div',{className:'nest-heading'},h('h1',null,state?.room?.title||'家庭小窝'),
            h('span',null,hasActive?'正在接话…':`${joined.length} 位成员`)),
          button(h(r.Fragment,null,icon('history',17),'回忆'),()=>{setMembersOpen(false);setQqOpen(false);setArchive({});},{className:'nest-history','aria-label':'回忆：搜索、群相册、照片墙'}),
          ib('people','成员管理',()=>{setMembersOpen(!membersOpen && !qqOpen);setQqOpen(false);setOptionsOpen(false);setMemeOpen(false);},{'aria-expanded':membersOpen || qqOpen})),
        archive && h(Archive,{call,members:state?.members||[],initial:archive.id||null,close:()=>setArchive(null),reply:chooseReply}),
        (membersOpen || qqOpen) && h('nav',{className:'nest-switch'},button('成员与头像',()=>{setMembersOpen(true);setQqOpen(false);},{'aria-pressed':membersOpen}),button('QQ 桥接',()=>{setMembersOpen(false);setQqOpen(true);},{'aria-pressed':qqOpen}),ib('close','关闭管理',()=>{setMembersOpen(false);setQqOpen(false);})),
        qqOpen && h(QqSettings,{call}),
        membersOpen && h('div', { className:'nest-box' },
          h('div', { className:'nest-hint' }, '绑定后，群消息将进入原会话，AI 的群回复会公开。按工作区生成房间；退群不删除历史。换页请点换绑。'),
          h('details',null,h('summary',null,'设置头像 · 仅本机'),avatarEdit(null,'你'),joined.map(m=>avatarEdit(m.id,m.alias))),
          h('div', { className:'nest-members' }, joined.map((m) => h('div', { key:m.id }, m.alias, (state?.unreadCounts || []).find((u) => u.member_id === m.id)?.count ? ` · 待补读 ${(state.unreadCounts.find((u) => u.member_id === m.id)).count} 条` : '', ' ',
            button('换绑',()=>openAdd(m),{disabled:busy}),button('移出', () => { if (window.confirm(`把「${m.alias}」移出群聊？`)) action('remove',{ memberId:m.id },show); }, { disabled:busy, 'aria-label':`移出${m.alias}` }))),
            button('添加原会话', openAdd, { disabled:busy })),
          adding && h('div', { className:'nest-entry' },
            h('input', { 'aria-label':'搜索原会话', placeholder:'搜会话标题、工作区或 ID', maxLength:160, value:sessionQuery, disabled:busy,
              onChange:(e) => setSessionQuery(e.target.value), onKeyDown:(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) loadSessions(sessionQuery); } }),
            button('搜索', () => loadSessions(sessionQuery), { disabled:busy }),
            nextOffset != null && button('更多会话', () => loadSessions(loadedQuery, nextOffset), { disabled:busy }),
            h('select', { 'aria-label':'要绑定的原会话', value:nativeId, disabled:busy, onChange:(e) => setNativeId(e.target.value) },
              h('option',{ value:'' },sessions ? (sessions.length ? '选择未归档会话' : '没有匹配的未归档会话') : '正在读取会话列表'),
              (sessions || []).map((s) => h('option', { key:s.id, value:s.id }, `${s.pinned ? '置顶 · ' : ''}${s.title} · ${s.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? '工作区未知'} · ${s.id.slice(-6)}${s.running ? '（忙）' : ''}`))),
            chosenSession && h('div', { className:'nest-hint' }, `原会话 ID：${chosenSession.id}${chosenSession.cwd ? ` · ${chosenSession.cwd}` : ''}`),
            h('input', { 'aria-label':'群昵称', placeholder:'填群昵称，如「小月」', maxLength:40, value:alias, disabled:busy||!!changing, onChange:(e) => setAlias(e.target.value) }),
            button(changing?'确认换绑':'绑定', addMember, { disabled:busy || !nativeId || !alias.trim() }), button('取消', () => setAdding(false)))),
        h('div', { className:'nest-flow', ref:flow, onScroll:(e) => { const box = e.currentTarget; keepBottom.current = box.scrollHeight-box.scrollTop-box.clientHeight < 52;setAway(!keepBottom.current);if(keepBottom.current)setPending(0); } },
          h('div', { className:'nest-main' },
            older && button(paging ? '读取中…' : '查看更早消息', olderMessages, { disabled:paging }),
            messages.length === 0 && h('p', { className:'nest-hint' }, state ? '添加已有会话进群，就可以直接发群消息。这里不会导入任何私聊。' : (status || '正在打开小窝……')),
            messages.length === 0 && state && !membersOpen && button('添加已有会话', openAdd, { disabled:busy }),
            messages.map((m,i) => h(r.Fragment,{key:m.id},
              (!i || day(messages[i-1].published_at)!==day(m.published_at)) && h('div',{className:'nest-date'},day(m.published_at)===day(Date.now())?'今天':day(m.published_at)),
              h('article', {'data-post':m.id, 'data-tone':!m.member_id?'sun':m.author.includes('龙')?'mint':'iris',className:`nest-row nest-post${m.member_id ? '' : ' nest-user'}` },
              face(m.member_id,m.author),
              h('div',{className:'nest-meta'},h('b',{title:m.author},m.author),h('time',null,timestamp(m.published_at)),h(Star,{item:{messageId:m.id,author:m.author,time:m.published_at}}),ib('reply','引用',()=>chooseReply(m),{className:'nest-reply-icon',disabled:busy})),
              h('div', { className:'nest-bubble' },
                m.quote && button(h(r.Fragment,null,h('b',null,m.quote.author), '：',excerpt(m.quote),m.quote.clipped?'…':''),()=>jump(m.quote.id),{className:'nest-quote',title:'跳到原消息'}), m.mentions?.length ? h('strong', { className:'nest-mentions' }, m.mentions.map((alias) => `@${alias}`).join(' '), '\n') : null, m.body, m.truncated ? '\n[…] ' : '',
                 (m.mediaList || (m.media ? [m.media] : [])).map((item,index) => h(r.Fragment,{key:index},h(RoomImage,{call,messageId:m.id,index,alt:item.description || '小窝图片'}),item.description && h('div',{className:'nest-hint'},item.description)))), 
              h('div',{className:'nest-receipts'},(state?.deliveries || []).filter((d) => d.message_id === m.id).map((d) => h('div', { key:d.id, className:'nest-receipt' },
                d.status==='replied' ? h('span',{title:`${d.alias} · 已回复`},'✓ ',d.alias.replace(/～\d+月\d+日$/u,''),' 已回复') : `${d.alias} · ${titles[d.status] || d.status}${reasons[d.reason] ? '：'+reasons[d.reason] : ''}`,
                active.has(d.status) && d.status !== 'stopping' && button('停止', () => action('stop', { deliveryId:d.id }, (v) => v.state && show(v.state)), { disabled:busy, 'aria-label':`停止${d.alias}的群回复` }))))))))),
        (away||pending>0) && button(pending?`↓ ${pending} 条新消息`:'↓ 回到最新',latest,{className:'nest-jump','aria-live':'polite'}),
        h('footer', null, h('div', { className:'nest-main' },
          reply && h('div',{className:'nest-replybar'},h('span',null,`回复 ${reply.author}：${excerpt(reply)}`),button('取消引用',()=>setReply(null),{disabled:busy})),
          optionsOpen && joined.length > 0 && h('div',{className:'nest-targets'}, h('span',{className:'nest-hint'},'提醒（可选）：'),
            joined.map((m) => button(`@${m.alias}`, () => setMentions((old) => old.includes(m.id) ? old.filter((x) => x !== m.id) : [...old,m.id]),
              { key:m.id, 'aria-pressed':mentionIds.includes(m.id), disabled:busy })),
             h('select', {className:'nest-follow-select', 'aria-label':'本条消息由谁先说', value: firstSpeaker === 'all' || firstSpeaker === 'random' || joined.some((m) => m.id === firstSpeaker) ? firstSpeaker : 'all', disabled:busy, onChange:(e) => setFirstSpeaker(e.target.value)},
               h('option',{value:'all'},'首句：同时回复'), h('option',{value:'random'},'首句：随机一位'),
               ...joined.map((m) => h('option',{key:m.id,value:m.id},`首句：${m.alias}`))),
             h('select', {className:'nest-follow-select', 'aria-label':'本条消息的接话次数', value:followCount, disabled:busy, onChange:(e) => setFollowCount(e.target.value)},
               ...[...Array.from({length:10},(_,i) => i),15,20,30,50,99,'unlimited'].map((n) => h('option',{key:n,value:String(n)},`接话：${n === 'unlimited' ? '∞' : n}`)))),
          h('div',{className:'nest-attach'},
             h('input',{type:'file',accept:'image/png,image/jpeg,image/webp,image/gif',multiple:true,hidden:true,ref:filePicker,onChange:(e) => {
               const files = [...(e.target.files || [])]; e.target.value = '';
               if (!files.length) return;
               const limit = state?.imageLimits?.maxImageBytes;
               if (limit && files.some((file) => file.size > limit)) { setProblem(`DSH 当前单图上限为 ${Math.floor(limit / 1024 / 1024 * 100) / 100} MiB；照片超过此限制。`); return; }
               if (pictures.length + files.length > 20) { setProblem('每条消息最多 20 张图片。'); return; }
               setProblem(''); setMemeOpen(false); setPictures((old) => [...old,...files.map((file) => ({file,kind:'image',key:newId(),description:''}))]);
             }}),
             button(h(r.Fragment,null,icon('tune',16),h('span',null,`${mentionIds.length?'@'+mentionIds.length+' · ':''}${speaker} · ${followCount==='unlimited'?'∞':followCount} 次`),icon('down',13)),()=>{setOptionsOpen(v=>!v);setMemeOpen(false);},{disabled:!joined.length,className:'nest-options','aria-label':'提醒、首句与接话设置','aria-expanded':optionsOpen}),
             state?.relay && button('停止接话', () => action('stop-relay',{root:state.relay.root},show), { className:'nest-stop',disabled:busy }),
             ib('album','图片',() => filePicker.current?.click(),{disabled:busy || !joined.length || pictures.length >= 20}),
             ib('smile','表情包',() => { setOptionsOpen(false); setMemeOpen((v) => !v); if (!memeOpen && !memes) action('meme-search',{query:memeQuery},(v) => setMemes(v.items)); },{disabled:busy || !joined.length || pictures.length >= 20,'aria-expanded':memeOpen}),
             h('div',{className:'nest-draft-list'},pictures.map((picture,i) => h('div',{key:picture.key,className:'nest-attach'},
               picture.file ? h(DraftImage,{file:picture.file}) : h(RoomImage,{call,memeId:picture.memeId,alt:picture.description}),
               picture.memeId && h('span',{className:'nest-hint'},picture.description),
               button(`移除第${i+1}张`,() => setPictures((old) => old.filter((p) => p.key !== picture.key)),{disabled:busy}),
               picture.file && button(picture.kind === 'meme' ? '改为普通图片' : '作为表情包',() => setPictures((old) => old.map((p) => p.key === picture.key ? {...p,kind:p.kind === 'meme' ? 'image' : 'meme'} : p)),{disabled:busy}),
               picture.file && picture.kind === 'meme' && h('input',{'aria-label':'表情包描述',placeholder:'表情包描述（与配文分开）',maxLength:500,value:picture.description,disabled:busy,onChange:(e) => setPictures((old) => old.map((p) => p.key === picture.key ? {...p,description:e.target.value} : p))}))))), 
           memeOpen && h('div',null,
             h('form',{className:'nest-attach',onSubmit:(e) => {e.preventDefault(); action('meme-search',{query:memeQuery},(v) => setMemes(v.items));}},
               h('input',{'aria-label':'搜索表情包',placeholder:'按描述找图',maxLength:120,value:memeQuery,onChange:(e) => setMemeQuery(e.target.value),disabled:busy}),
               h('button',{type:'submit',disabled:busy},'搜图')),
             h('div',{className:'nest-meme-grid'},memes?.length ? memes.map((item) => button(
               h(r.Fragment,null,h(RoomImage,{call,memeId:item.id,alt:item.description}),h('span',{className:'nest-hint'},item.description)),
               () => {setPictures((old) => [...old,{memeId:item.id,key:newId(),description:item.description}]);setMemeOpen(false);},{key:item.id,disabled:busy || pictures.length >= 20})) : h('span',{className:'nest-hint'},memes ? '没找到表情包' : '正在找图…'))),
           h('div', { className:'nest-compose' }, h('textarea', { ref:composer, rows:1, maxLength:4000, 'aria-label':'群消息', placeholder:joined.length ? '给小窝捎句话…' : '先添加群成员', value:draft, disabled:busy, onChange:(e) => setDraft(e.target.value) }),
            ib('send','发送', send, { className:'nest-send', disabled:busy || (!draft.trim() && !pictures.length) || !joined.length })), 
          (problem || status) && h('div',{className:'nest-error',role:'status'},problem || status))));
    }
    // 家：与群聊同一插件，私有视图不注册模型工具。
    const homeKey='nest:home:v1:';
    function getLocal(key,fallback){try{return JSON.parse(localStorage.getItem(homeKey+key))??fallback}catch{return fallback}}
    function saveLocal(key,value){try{localStorage.setItem(homeKey+key,JSON.stringify(value));return true}catch{window.alert('本机存储空间不足，未保存。');return false}}
    const markKey=m=>[m.room,m.sessionId,m.seq,m.path,m.messageId].join('|');
    function changeMark(item){
      const all=getLocal('marks',[]), key=markKey(item),found=all.find(x=>markKey(x)===key);
      if(found){if(window.confirm('从收藏中移除？原内容会保留。'))saveLocal('marks',all.filter(x=>markKey(x)!==key));return;}
      const tag=window.prompt('加个标签（可留空）','');if(tag===null)return;
      saveLocal('marks',[{...item,tag:tag.trim().slice(0,50),saved:Date.now()},...all]);
    }
    function Star({item}){
      const [,update]=r.useState(0),on=getLocal('marks',[]).some(x=>markKey(x)===markKey(item));
      return button(on?'★':'☆',()=>{changeMark(item);update(x=>x+1)},{className:'nest-star','aria-label':on?'移除收藏':'收藏','aria-pressed':on});
    }
    async function coverFile(file,limit=850){
      const pic=await createImageBitmap(file);try{
        const c=document.createElement('canvas'),scale=Math.min(1,limit/Math.max(pic.width,pic.height));
        c.width=Math.max(1,Math.round(pic.width*scale));c.height=Math.max(1,Math.round(pic.height*scale));
        c.getContext('2d').drawImage(pic,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.78);
      }finally{pic.close()}
    }
    // One avatar source: the existing avatar service resolves workspace/global precedence.
    function RoomFace({cwd,name,tick,fallback}){
      const [src,setSrc]=r.useState('');
      r.useEffect(()=>{
        let serial=0;
        const refresh=async()=>{
          const current=++serial;
          try{
            const args=new URLSearchParams({workspace:cwd});
            const res=await fetch('/dsh-chat-avatar/settings?'+args,{cache:'no-store'});
            if(!res.ok)throw Error();
            const state=await res.json();
            if(current!==serial)return;
            if(!state.ok||!state.available?.ai){setSrc('');return;}
            args.set('kind','ai');args.set('v',state.versions?.ai??'workspace-v1');
            setSrc('/dsh-chat-avatar/avatar?'+args);
          }catch{if(current===serial)setSrc('')}
        };
        refresh();window.addEventListener('focus',refresh);
        return ()=>{serial++;window.removeEventListener('focus',refresh)};
      },[cwd,tick]);
      const url=src||fallback;
      return url?h('img',{className:'nest-face',src:url,alt:name,onError:()=>setSrc('')}):face('room',name);
    }
    function wallpaper(d){return d.useCover?d.cover:d.wall}
    // Coordinates refer to the unobstructed WebView, not the shrinking message area.
    let viewW=0,viewH=0,orientation;
    function fullView(){
      const w=window.innerWidth||1,h=window.innerHeight||1,angle=window.screen?.orientation?.angle;
      if(Math.abs(w-viewW)>2||angle!==orientation)viewH=0;
      orientation=angle;viewW=w;viewH=Math.max(viewH,h);
      return {w,h:viewH};
    }
    const clampWall=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
    function wallBox(v,img,d){
      const zoom=clampWall(+d.zoom||1,1,4),scale=Math.max(v.w/img.w,v.h/img.h)*zoom;
      const w=img.w*scale,h=img.h*scale,x=clampWall(d.wallX??.5),y=clampWall(d.wallY??({top:0,bottom:1}[d.pos]??.5));
      return {w,h,left:(v.w-w)*x,top:(v.h-h)*y,zoom};
    }
    function wallpaperCSS(d){
      const image=wallpaper(d);
      if(typeof image!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(image))return '';
      const strength=Math.min(95,Math.max(10,Number(d.shade)||55));
      const pos=['top','center','bottom'].includes(d.pos)?d.pos:'center';
      return `--moon-tint:color-mix(in srgb,var(--dsw-alias-bg-base) ${strength}%,transparent);background-image:linear-gradient(var(--moon-tint),var(--moon-tint)),url("${image}")!important;background-size:100% 100%,var(--moon-size,cover)!important;background-repeat:no-repeat!important;background-position:0 0,var(--moon-at,center ${pos})!important;background-origin:border-box!important;`;
    }
    function bindWallpaper(ctx){
      const list=ctx.get('sessions').list;
      const sheet=document.createElement('style');sheet.dataset.moonbay='wallpaper';document.head.append(sheet);
      const base='[data-conversation-content][data-conversation-region="chat"]:has(> [data-conversation-scroll] [data-chat-flow])';
      let scope,img,settings,frame,target;
      fullView();
      const observer=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
      function place(){
        frame=0;const v=fullView();
        if(!img?.naturalWidth)return;
        const el=document.querySelector(base);
        if(el!==target){observer?.disconnect();target=el;if(el)observer?.observe(el)}
        if(!el)return;
        const box=wallBox(v,{w:img.naturalWidth,h:img.naturalHeight},settings),rect=el.getBoundingClientRect();
        el.style.setProperty('--moon-size',`${box.w}px ${box.h}px`);
        el.style.setProperty('--moon-at',`${box.left-rect.left}px ${box.top-rect.top}px`);
      }
      function schedule(){if(!frame&&window.requestAnimationFrame)frame=window.requestAnimationFrame(place)}
      const mounted=typeof MutationObserver==='function'?new MutationObserver(()=>{if(img&&(!target?.isConnected||!target.matches(base)))schedule()}):null;
      function sync(force=false){
        const main=Object.values(list.getSnapshot()?.byId||{}).find(s=>(s.retainedBy?.mainView??0)>0);
        const next=main?.cwd||null;
        if(next===scope&&!force){if(img&&!target?.isConnected)schedule();return}
        scope=next;settings=scope?getLocal('decor:'+scope,{}):{};
        const css=wallpaperCSS(settings);
        observer?.disconnect();mounted?.disconnect();target=null;
        if(img)img.onload=null;img=null;
        if(css&&typeof Image==='function'){
          img=new Image();img.onload=schedule;img.src=wallpaper(settings);
          mounted?.observe(document.body,{childList:true,subtree:true});
        }
        // DSH scrolls the whole conversation, including ChatView.frame and the composer.
        // Only its stationary parent owns the image. Never paint a content-sized child.
        sheet.textContent=css?`${base}{${css}}
        ${base} > [data-conversation-scroll],
        ${base} > [data-conversation-scroll] div:has([data-chat-flow]):not([data-chat-flow], [data-chat-flow] *),
        ${base} > [data-conversation-scroll] [data-chat-flow]:not([data-chat-flow] *){background:transparent!important;}
        ${base} [data-chat-flow] [data-chat-flow-kind="assistant-step"]{background-color:color-mix(in srgb,var(--dsw-alias-bg-base) 67%,transparent);border-radius:15px;box-shadow:0 0 0 4px color-mix(in srgb,var(--dsw-alias-bg-base) 67%,transparent)}`:'';
      }
      const update=()=>sync(true),off=list.subscribe(()=>sync());sync();
      window.addEventListener('moonbay-decor',update);window.addEventListener('storage',update);
      window.addEventListener('resize',schedule);
      return ()=>{off();observer?.disconnect();mounted?.disconnect();if(img)img.onload=null;if(frame)window.cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);sheet.remove();window.removeEventListener('moonbay-decor',update);window.removeEventListener('storage',update)};
    }
    function WallEditor({draft,save,close}){
      const [d,set]=r.useState(draft),[size,measure]=r.useState(null),[mode,modeSet]=r.useState(1),[hide,hideSet]=r.useState(false),[v,resize]=r.useState(fullView());
      const dialog=r.useRef(null),points=r.useRef(new Map()).current,start=r.useRef(null),[bad,fail]=r.useState(false);
      r.useEffect(()=>{const el=dialog.current;el.showModal();const change=()=>{points.clear();resize(fullView())};window.addEventListener('resize',change);return ()=>{window.removeEventListener('resize',change);el.close()}},[]);
      const box=size&&wallBox(v,size,d),patch=p=>set(old=>({...old,...p}));
      function fingers(){const [a,b]=[...points.values()];return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,len:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,len:1}}
      function begin(e){if(!box||points.size>=2)return;e.currentTarget.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});start.current={box,...fingers()}}
      function move(e){if(!points.has(e.pointerId))return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});const a=start.current,b=fingers();
        const zoom=clampWall(a.box.zoom*b.len/a.len,1,4),k=zoom/a.box.zoom;
        const dx=a.box.w*k-v.w,dy=a.box.h*k-v.h;
        patch({zoom,wallX:dx>.01?clampWall(((a.x-a.box.left)*k-b.x)/dx):.5,wallY:dy>.01?clampWall(((a.y-a.box.top)*k-b.y)/dy):.5});
      }
      function end(e){if(points.delete(e.pointerId)&&points.size)start.current={box,...fingers()}}
      const chip={background:'#15171ce6',color:'white',borderRadius:18,padding:'8px 12px',border:'1px solid #ffffff36',fontSize:14};
      const key=(name,fn,props)=>button(name,fn,{style:chip,...props});
      const row={display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'};
      const range=(title,value,min,max,step,onChange)=>h('label',{style:row},title,h('input',{style:{flex:1,minWidth:80,accentColor:'#58d7c6'},type:'range',min,max,step,value,'aria-label':title,onChange:e=>onChange(+e.target.value)}),`${Math.round(value)}%`);
      return h('dialog',{ref:dialog,'aria-label':'全屏壁纸预览',onCancel:e=>{e.preventDefault();close()},style:{position:'fixed',inset:0,width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',padding:0,margin:0,border:0,borderRadius:0,overflow:'hidden',background:'var(--dsw-alias-bg-base)',color:'white'}},
        h('div',{style:{position:'absolute',inset:0,touchAction:'none',userSelect:'none',overflow:'hidden'},onPointerDown:begin,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end},
          h('img',{src:wallpaper(d),draggable:false,alt:'',onLoad:e=>measure({w:e.target.naturalWidth,h:e.target.naturalHeight}),onError:()=>fail(true),style:{position:'absolute',pointerEvents:'none',maxWidth:'none',maxHeight:'none',visibility:box?'visible':'hidden',width:box?.w,height:box?.h,left:box?.left,top:box?.top}}),
          h('div',{style:{position:'absolute',inset:0,background:'var(--dsw-alias-bg-base)',opacity:(d.shade||55)/100}}),
          mode>0&&h('div',{style:{position:'absolute',inset:'16% 5% auto',color:'var(--dsw-alias-fg-base,white)',pointerEvents:'none'}},
            h('div',{style:{...chip,width:'fit-content',marginLeft:'auto'}},'我回来啦～'),h('div',{style:{...chip,background:'color-mix(in srgb,var(--dsw-alias-bg-base) 67%,transparent)',color:'inherit',marginTop:36,width:'fit-content'}},'欢迎回家。')), 
          mode>0&&h('div',{style:{position:'absolute',top:0,left:0,right:0,padding:'16px 22px',background:'var(--dsw-alias-bg-base)',color:'inherit',textAlign:'center'}},'私聊预览'),
          mode>0&&h('div',{style:{...chip,position:'absolute',bottom:mode===2?'37%':'4%',left:'3%',right:'3%',minHeight:'10%',padding:'16px'}},'输入消息…'),
          mode===2&&h('div',{style:{position:'absolute',bottom:0,width:'100%',height:'36%',background:'#292a2e',textAlign:'center',paddingTop:20,boxSizing:'border-box'}},'键盘遮挡示意'),
          bad&&h('p',{style:{position:'absolute',top:'40%',...chip}},'图片读取失败，请取消后重选。')),
        h('div',{style:{...row,position:'absolute',top:12,left:12,right:12}},hide?key('调整',()=>hideSet(false)):h(r.Fragment,null,key('取消',close),key('隐藏面板',()=>hideSet(true)),key('保存',()=>save(d),{disabled:!box}))),
        !hide&&h('div',{style:{...chip,position:'absolute',bottom:12,left:12,right:12,display:'grid',gap:8,maxHeight:'45%',overflow:'auto'}},
          h('div',{style:row},...['纯壁纸','聊天','键盘'].map((t,i)=>key((mode===i?'✓ ':'')+t,()=>modeSet(i),{key:t})),key('复位',()=>patch({zoom:1,wallX:.5,wallY:.5,shade:55}))),
          range('缩放',(d.zoom||1)*100,100,400,1,x=>patch({zoom:x/100})),range('遮罩',d.shade||55,10,95,1,shade=>patch({shade})),h('small',null,'单指拖动 · 双指缩放 · 放大后可移动更多')));
    }
    const homeTabs=['客厅','房间','成果','收藏','记忆','任务','流量'];
    const mood=['#287c76','#7060a8','#a65467','#90663a','#3c679f'];
    const sizes=b=>b>=1048576?(b/1048576).toFixed(2)+' MiB':b>=1024?(b/1024).toFixed(1)+' KiB':b+' B';
    async function timedCall(call,endpoint,payload,ms=10000){
      const abort=new AbortController();let timer;
      try{return await Promise.race([call(endpoint,payload,abort.signal),new Promise((_,reject)=>{
        timer=setTimeout(()=>{reject(new Error('读取超时'));abort.abort()},ms);
      })]);}finally{clearTimeout(timer)}
    }
    function Home({call,go,enter,menu}){
      const [naming,setNaming]=r.useState(false),[name,setName]=r.useState(''),[user,setUser]=r.useState(getLocal('owner',''));
      const title=dashTitle();
      function dashTitle(){return getLocal('familyTitle','月湾')}
      function startName(){setName(dash.title||title);setUser(getLocal('owner',''));setNaming(true)}
      async function rename(){try{
        const v=await timedCall(call,'home',{op:'rename',title:name});saveLocal('familyTitle',v.title);saveLocal('owner',user.trim());D(old=>({...old,title:v.title}));setNaming(false);E('');refresh();
      }catch(e){E(e.message)}}
      const [dash,D]=r.useState({rooms:[],tasks:[],pending:true}),[tab,T]=r.useState('客厅'),[pick,P]=r.useState(0),[tick,R]=r.useState(0);
      const [data,V]=r.useState(null),[preview,B]=r.useState(null),[error,E]=r.useState(''),[wait,W]=r.useState(false);
      const [folder,F]=r.useState(''),[level,L]=r.useState('lesson'),[query,Q]=r.useState(''),[text,S]=r.useState(''),[offset,O]=r.useState(0);
      const [sid,I]=r.useState(''),[before,H]=r.useState(null),[tag,A]=r.useState(''),[editing,Z]=r.useState(false);
      const generation=r.useRef(0), [marks,M]=r.useState([]),[saved,U]=r.useState({});
      const room=dash.rooms[pick]||dash.rooms[0],cwd=room?.cwd,sessionId=sid||room?.current;
      const api=(op,args={})=>timedCall(call,'home',{...args,op,room:cwd});
      const refresh=()=>R(x=>x+1);
      function navigate(t,n=pick){generation.current++;P(n);T(t);B(null);V(null);E('');W(false);I('');H(null);F('');O(0);A('');Z(false);refresh()}
      function decor(c){return saved[c]||getLocal('decor:'+c,{})}
      const [draft,editWall]=r.useState(null);
      function decorate(c,patch){const d={...decor(c),...patch};if(saveLocal('decor:'+c,d)){U(x=>({...x,[c]:d}));window.dispatchEvent(new Event('moonbay-decor'));return true}}
      function newWall(c,patch){editWall({c,d:{...decor(c),...patch,zoom:1,wallX:.5,wallY:.5}})}
      r.useEffect(()=>{
        let off=false,timer,misses=0,busy=false,ready=false;
        if(!['任务','客厅','房间','收藏'].includes(tab))return;
        let entered=false,opening=false;
        function resume(){if(!off&&!busy&&!ready&&document.visibilityState!=='hidden'){clearTimeout(timer);poll()}}
        async function entrances(){
          if(entered||opening||tab!=='客厅')return;
          opening=true;
          try{
            const fast=await timedCall(call,'home',{op:'entrances'},3500);
            if(off||ready||!fast?.rooms?.some(x=>x.current))return;
            entered=true;
            const rooms=fast.rooms.map(x=>({...x,sessions:x.bound.map(b=>({id:b.id,title:b.alias,status:'同步中…'}))}));
            D(prev=>prev.pending?{...prev,title:fast.title,rooms}:prev);
          }catch{}finally{opening=false}
        }
        async function poll(){
          if(off||busy)return;
          busy=true;entrances();
          try{
            const v=await timedCall(call,'home',{op:'dashboard'},12000);
            if(off)return;
            if(!Array.isArray(v?.rooms)||!Array.isArray(v.tasks))throw new Error('首页接口没有返回房间');
            ready=true;misses=0;
            if(v.title&&v.title!==getLocal('familyTitle',''))saveLocal('familyTitle',v.title);
            D({rooms:v.rooms,tasks:v.tasks,title:v.title,missing:v.missing});
            if(['任务','客厅'].includes(tab))timer=setTimeout(poll,tab==='任务'?5000:20000);
          }catch(e){
            if(off)return;
            const note='首页状态未同步：'+String(e?.message||'服务无响应').slice(0,120);
            ready=false;misses++;
            if(misses<=5&&/404|502|503|504|transport|fetch|超时|连接/i.test(note)){
              D(prev=>({...prev,note:'正在连接小窝，稍后自动同步…'}));
              return;
            }
            D(prev=>({...prev,pending:false,note}));
          }finally{
            busy=false;
            if(!off&&misses)timer=setTimeout(()=>{if(document.visibilityState!=='hidden')poll()},[0,250,500,1000,2000,4000,8000][misses]||20000);
          }
        }
        document.addEventListener?.('visibilitychange',resume);
        poll();return ()=>{off=true;clearTimeout(timer);document.removeEventListener?.('visibilitychange',resume)};
      },[tab,tick]);
      r.useEffect(()=>{
        const id=++generation.current;
        M(getLocal('marks',[]));V(null);W(false);
        if(!cwd&&tab!=='流量')return;E('');
        const task=tab==='记忆'?api('memory',{level,q:query,offset}):tab==='流量'?api('traffic'):tab==='成果'?api('files',{folder}):tab==='收藏'&&sid?api('messages',{sessionId,before}):null;
        if(!task)return;
        W(true);task.then(v=>{if(id===generation.current)V(v)}).catch(e=>{if(id===generation.current)E(e?.message||'读取失败，请点刷新。')}).finally(()=>{if(id===generation.current)W(false)});
        return ()=>{generation.current++};
      },[tab,cwd,tick,folder,level,query,offset,sid,before]);
      async function inspect(item){
        const id=++generation.current;W(true);E('');
        try{
          let v;
          if(item.messageId){const c=await call('context',{messageId:item.messageId});const m=c.messages.find(x=>x.id===item.messageId);v={text:m.body,post:m};}
          else v=await api(item.ref?'source':item.path?'file':'messages',item);
          if(id===generation.current)B({...v,title:item.path||item.ref||item.author||'原消息'});
        }catch(e){if(id===generation.current)E(e.message)}finally{if(id===generation.current)W(false)}
      }
      const small=t=>h('div',{className:'nest-hint'},t);
      const bar=(...children)=>h('div',{className:'home-bar'},...children);
      const card=(key,...children)=>h('section',{key,className:'home-card'},...children);
      const choose=(v,fn,items,title)=>h('select',{value:v,'aria-label':title,onChange:e=>fn(e.target.value)},items.map(([k,label])=>h('option',{key:k,value:k},label)));
      const switcher=()=>bar(...dash.rooms.map((x,i)=>button(x.name,()=>navigate(tab,i),{key:x.cwd,'aria-pressed':i===pick})));
      const tagButton=(item)=>{const on=marks.some(x=>markKey(x)===markKey(item));return button(on?'★ 已收藏':'☆ 收藏',()=>{changeMark(item);M(getLocal('marks',[]))},{'aria-pressed':on})};
      const status=t=>t?.status==='idle'?'空闲':!t||t.status==='offline'?'未运行':t.status==='running'?'运行中':t.status;
      const roomCard=(x,i)=>{
        const d=decor(x.cwd),current=x.sessions.find(t=>t.id===x.current),bg=d.cover?.startsWith('data:image/jpeg;base64,')?`url(${d.cover})`:'none';
        return h('section',{key:x.cwd,className:'home-room',style:{'--hue':d.color||mood[i%5],'--cover':bg}},
          h('div',{className:'home-art'},h(RoomFace,{key:x.cwd,cwd:x.cwd,name:x.name,tick,fallback:d.avatar||localStorage.getItem(faceKey(x.memberId))}),h('div',null,h('b',null,x.name),h('div',null,current?status(current):dash.pending?'正在连接…':dash.note?'状态未知':'暂无会话'))),
          h('p',null,d.welcome||('欢迎回家'+(getLocal('owner','')?'，'+getLocal('owner',''):'')+'。')),current&&h('p',{style:{whiteSpace:'nowrap',textOverflow:'ellipsis',overflow:'hidden'}},current.title),
          bar(...(x.bound?.length>1?x.bound.map(b=>button(b.alias,()=>enter(b.id),{key:b.id})):[button('进入对话',()=>enter(x.current),{disabled:!current,key:'open'})]),button('布置房间',()=>{navigate('房间',i);Z(true)})));
      };
      function lobby(){return h(r.Fragment,null,
        h('div',{className:'home-banner'},h('strong',null,dash.title||title),h('p',null,dash.rooms.length?'见见大家，翻翻最近的照片。':'欢迎入住。给家取名，再邀请已有会话。'),bar(button(dash.rooms.length?'去小窝  →':'添加成员  →',go),button('家庭设置',startName))),
        naming&&card('settings',h('b',null,'给家取个名字'),h('input',{value:name,maxLength:32,placeholder:'家庭名称',onChange:e=>setName(e.target.value)}),h('input',{value:user,maxLength:24,placeholder:'怎么称呼你？（本机欢迎语，可不填）',onChange:e=>setUser(e.target.value)}),bar(button('保存设置',rename,{disabled:!name.trim()}),button('取消',()=>setNaming(false)))),
        !!dash.missing?.length&&card('missing',small('请在小窝 → 成员管理重新绑定：'+dash.missing.join('、')),button('去管理',go)),
        !dash.rooms.length&&!dash.pending&&card('setup',h('b',null,'第一间房'),small('先在 DSH 里创建并聊过一次私聊。进入小窝 → 添加已有会话，选择会话并填写昵称，返回这里即可。一个工作区一间房。'),small('发群消息可能同时调用多位成员的模型。建议先指定一位，关闭自动接话。')),
        h('div',{className:'home-rooms'},dash.rooms.map(roomCard)),bar(button(dash.note||dash.pending?'任务管家':`任务管家 · ${dash.tasks.length}`,()=>navigate('任务')),button('流量透视',()=>navigate('流量'))),h('label',null,h('input',{type:'checkbox',checked:getLocal('start',true),onChange:e=>{saveLocal('start',e.target.checked);refresh()}}),' 下次打开 DSH 时先回家'),small('已绑定工作区内的普通会话、成果和记忆可在本机查看，不会自动发进群。'))}
      function rooms(){const d=decor(cwd);return h(r.Fragment,null,switcher(),roomCard(room,pick),editing&&card('decor',
        h('b',null,'房间装饰 · 仅本机'),bar(...mood.map((color,i)=>button((d.color||mood[pick])===color?'✓':'',()=>decorate(cwd,{color}),{key:color,style:{background:color,color:'white',width:36},'aria-label':'主题色 '+(i+1)}))),
        h('input',{placeholder:'写一句欢迎语',value:d.welcome||'',maxLength:80,onChange:e=>decorate(cwd,{welcome:e.target.value})}),
        small('优先使用工作区头像插件，未安装时使用本机头像。'),bar(h('label',null,'选房间头像',h('input',{type:'file',hidden:true,accept:'image/*',onChange:async e=>{const file=e.target.files?.[0];if(file)try{decorate(cwd,{avatar:await portrait(file)})}catch{E('头像读取失败。')}}})),button('还原头像',()=>decorate(cwd,{avatar:''}))),
        bar(h('label',null,'选房间封面',h('input',{type:'file',hidden:true,accept:'image/png,image/jpeg,image/webp',onChange:async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          try{decorate(cwd,{cover:await coverFile(file)})}catch{E('封面读取失败，请换张图片。')}
        }})),button('重置封面与配色',()=>decorate(cwd,{cover:'',welcome:'',color:mood[pick]}))),
        h('b',null,'私聊壁纸'),
        bar(h('label',null,wallpaper(d)?'更换壁纸':'选择壁纸',h('input',{type:'file',hidden:true,accept:'image/png,image/jpeg,image/webp',onChange:async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          try{newWall(cwd,{wall:await coverFile(file,1600),useCover:false})}catch{E('壁纸读取失败，请换张图片。')}
        }})),d.cover&&button('沿用封面',()=>newWall(cwd,{useCover:true}),{'aria-pressed':!!d.useCover}),wallpaper(d)&&button('移除壁纸',()=>decorate(cwd,{wall:'',useCover:false}))),
        wallpaper(d)&&button('全屏预览与调整',()=>editWall({c:cwd,d})),
        draft&&h(WallEditor,{draft:draft.d,close:()=>editWall(null),save:value=>{if(decorate(draft.c,value))editWall(null)}}),
        small('仅本房间私聊生效，切换房间自动更换。图片只存当前设备。'),button('完成',()=>Z(false))),
        bar(button('看成果',()=>navigate('成果')),button('看记忆',()=>navigate('记忆')),button('选消息',()=>{navigate('收藏');I(room.current||'')})),
        h('b',null,'会话'),room.sessions.map(t=>button(`${t.title} · ${status(t)}`,()=>enter(t.id),{key:t.id,className:'home-row'})));}
      function works(){return h(r.Fragment,null,switcher(),small('房间内的作品文件 · 点星标收进成果柜'),
        marks.filter(m=>m.room===cwd&&m.path).map(m=>bar(button('★ '+m.path,()=>inspect(m)),tagButton(m))),
        bar(button('根目录',()=>F('')),folder&&button('上一级',()=>F(folder.split('/').slice(0,-1).join('/'))),folder),
        data?.items.map(f=>card(f.path,bar(button((f.dir?'▸ ':'')+f.name,()=>f.dir?F(f.path):inspect(f),{className:'home-name'}),!f.dir&&tagButton({room:cwd,path:f.path})))),data&&!data.items.length&&small('这里没有支持预览的文件。'));}
      function library(){
        const list=marks.filter(m=>!m.path&&(!m.room||m.room===cwd)&&[m.author,m.tag,day(m.time||m.saved)].join(' ').toLowerCase().includes(tag.trim().toLowerCase()));
        return h(r.Fragment,null,switcher(),choose(sid,x=>{I(x);H(null)},[['','我的收藏 · 本房间与群聊'],...room.sessions.map(t=>[t.id,'选消息：'+t.title])],'消息来源'),
          sid?h(r.Fragment,null,small('仅按需查看所选会话的文字，不会发到群里。'),data?.items.map(m=>card(m.seq,small(m.author+' · '+when(m.time)),button(m.text,()=>inspect({sessionId,seq:m.seq}),{className:'home-row'}),tagButton({room:cwd,sessionId,seq:m.seq,author:m.author==='你'?'你':room.name,time:m.time}))),bar(before!==null&&button('回到最新',()=>H(null)),data?.more&&button('更早消息',()=>H(data.items.at(-1).seq)))):
          h(r.Fragment,null,h('input',{value:tag,placeholder:'筛选名字、日期或标签',onChange:e=>A(e.target.value)}),small('点小窝消息旁的 ☆，或从上方选择会话。只保存定位和标签。'),!list.length&&small('还没有匹配的收藏。'),list.map(m=>card(markKey(m),small(`${m.author} · ${when(m.time||m.saved)}`),bar(button(m.tag||'查看原消息',()=>inspect(m)),tagButton(m))))));}
      function memories(){return h(r.Fragment,null,switcher(),choose(level,x=>{L(x);O(0)},Object.entries({lesson:'经验',rules:'规则',fact:'事实',topic:'话题',user:'用户',soul:'自身',project:'项目'}),'记忆分类'),
        h('form',{className:'home-bar',onSubmit:e=>{e.preventDefault();O(0);Q(text)}},h('input',{value:text,placeholder:'查找有效便条',onChange:e=>S(e.target.value)}),h('button',{type:'submit'},'搜索')),
        small('便条 → 已建立的关联。点击分支按需查看当前来源，内容可能已变动。'),data?.items.map(m=>card(m.id,small(when(m.updated_at)),h('div',null,m.content),m.edges.map(edge=>button('↳ '+edge.ref.replace(/^doc:/,'日记 · ').replace(/^chat:/,'原文 · ').replace(/^mem:/,'便条 · '),()=>inspect(edge),{key:edge.ref,className:'home-edge'})))),data&&!data.items.length&&small(data.installed===false?'这个工作区没有 meow-memory 记忆库。':'这类便条暂无匹配。'),bar(offset>0&&button('上一页',()=>O(offset-30)),data?.more&&button('下一页',()=>O(offset+30))));}
      function tasks(){return h(r.Fragment,null,small('显示运行中、排队中及有已加载目标的会话。暂停只阻止自动续跑，不中断当前回复。'),!dash.pending&&!dash.note&&!dash.tasks.length&&small('没有发现活动任务。'),dash.tasks.map(t=>card(t.id,
        h('b',null,t.title),small(`${t.cwd.split('/').at(-1)} · ${status(t)} · 排队 ${t.queued}`),t.goal&&h('div',null,t.goal.objective),t.goal&&small(`${t.goal.phase} · 自动续跑 ${t.goal.activation==='armed'?'已开启':'未开启'} · 已续 ${t.goal.rounds} 轮`),
        bar(button('打开会话',()=>enter(t.id)),t.goal?.phase==='active'&&button('暂停目标',async()=>{if(!window.confirm('暂停此目标的自动续跑？当前回复仍会继续。'))return;try{await api('pause',{sessionId:t.id,id:t.goal.id,revision:t.goal.revision});refresh()}catch(e){E(e.message)}})))));}
      function traffic(){const rows=data?.items||[],sum=rows.reduce((n,x)=>n+x.bytes,0);return h(r.Fragment,null,small('Codex · 最近 100 次发送尝试，重启清空。请求体大小不含网络协议开销，不等于手机实际流量。'),data&&card('sum',h('h2',null,sizes(sum)),small(!data.loaded?'未加载可选 Codex 计量模块，其他功能不受影响。':`${rows.length} 次 · 重复图片 ${sizes(rows.reduce((n,x)=>n+x.repeatBytes,0))}`)),rows.map((x,i)=>card(i,bar(h('b',null,sizes(x.bytes)),small(when(x.at)+' · '+x.transport)),x.parsed?h(r.Fragment,null,h('div',{className:'home-meter'},...[x.imageBytes,x.tools,x.system].map((n,j)=>h('i',{key:j,style:{width:100*n/Math.max(x.bytes,1)+'%',background:['#dd9761','#798ce5','#3ba79a'][j]}}))),small(`图片 ${x.images} 张 ${sizes(x.imageBytes)}（重复 ${x.repeat} 张）· 工具 ${sizes(x.tools)} · 指令 ${sizes(x.system)} · 其他 ${sizes(Math.max(0,x.bytes-x.imageBytes-x.tools-x.system))}`)):small('仅统计总大小'))));}
      function up(){
        if(preview){B(null);E('');return;}
        if(editing){Z(false);return;}
        if(tab==='成果'&&folder){F(folder.split('/').slice(0,-1).join('/'));return;}
        if(tab==='收藏'&&sid){I('');H(null);return;}
        navigate('客厅',0);
      }
      const root=tab==='客厅'&&!preview;
      return h('section',{'data-dsh-nest':true,className:'home-panel'},h('header',{className:'nest-top'},root?ib('menu','打开侧栏',menu,{'data-nest-route':'root'}):ib('back','返回上一级',up,{'data-nest-route':'detail'}),h('div',{className:'nest-heading'},h('h1',null,(dash.title||title)+' · 家')),button('刷新',refresh),button('小窝',go)),
        h('nav',{className:'home-tabs'},homeTabs.map(t=>button(t,()=>navigate(t),{key:t,'aria-pressed':t===tab}))),
        h('div',{className:'home-scroll',key:tab+cwd},['客厅','任务','房间','收藏'].includes(tab)&&(dash.note? h('div',{role:'status',className:'home-card'},dash.note):dash.pending&&small('正在同步会话与任务…')),error&&h('p',{className:'nest-error'},error),wait&&small('读取中…'),!room&&!['客厅','任务','流量'].includes(tab)?card('empty',small('请先在小窝绑定已有会话。'),button('去小窝',go)):({'客厅':lobby,'房间':rooms,'成果':works,'收藏':library,'记忆':memories,'任务':tasks,'流量':traffic}[tab])()),
        preview&&h('section',{className:'nest-archive'},bar(button('返回',()=>B(null)),small(preview.title)),error&&h('div',{className:'nest-error'},error),h('div',{className:'nest-results'},preview.image&&h('img',{src:preview.image,style:{maxWidth:'100%'}}),h('div',{style:{whiteSpace:'pre-wrap'}},preview.text),preview.links?.map(ref=>button('↳ '+ref,()=>inspect({ref}),{key:ref,className:'home-edge'})),preview.post?.mediaList?.map((pic,index)=>h(RoomImage,{key:index,call,messageId:preview.post.id,index,alt:pic.description||'群图'})))));
    }
    function apply(ctx) {
      ctx.effect(()=>bindWallpaper(ctx));
      const call = async (endpoint, data, signal) => {
        const got = await ctx.get('connection').rpc.call('/api', `${prefix}/${endpoint}`, data, signal);
        if (!got?.ok) throw new Error(got?.error?.message || '小窝服务未载入，请稍后重试。');
        return got.value;
      };
      ctx.effect(() => {
        const node = document.createElement('style');
        node.dataset.plugin = 'dsh-nest-chat'; node.textContent = style; document.head.append(node);
        return () => node.remove();
      });
      ctx.slots.inject('main', () => ctx.slots.register({name:'main',key:'nest-home',inject:()=>({call,sessionList:ctx.get('sessions').list,
        go:()=>ctx.get('layout').selectPanel(id),menu:()=>ctx.get('layout').toggleSidebar(),
        enter:sessionId=>{ctx.get('uiWorkspace').openSession(sessionId);ctx.get('layout').selectPanel(null);}
      })}, Home));
      ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id:'nest-home',order:21,label:()=>'月湾 · 家'},({size=18})=>icon('people',size)));
      const returnHome=()=>ctx.get('layout').selectPanel('nest-home');
      function ChatChrome(){
        const [expanded,setExpanded]=r.useState(()=>getLocal('chat-expanded',false)===true);
        function toggle(){
          const next=!expanded;setExpanded(next);saveLocal('chat-expanded',next);
        }
        return h('span',{'data-moon-chat':expanded?'full':'compact'},
          button(icon('home',18),returnHome,{'data-nest-route':'conversation','aria-label':'返回家庭主页',title:'返回家庭主页'}),
          button(h(r.Fragment,null,expanded?'收起':'展开',icon('down',14)),toggle,{'aria-expanded':expanded,'aria-label':expanded?'收起标签栏':'展开标签栏',className:'moon-expand'}));
      }
      ctx.slots.inject('conversation.session.header.actions',()=>ctx.slots.register({name:'conversation.session.header.actions',order:-100,id:'nest-return-home'},ChatChrome));
      if(getLocal('start',true)&&typeof window.setTimeout==='function')ctx.effect(()=>{
        const timer=setTimeout(()=>{const layout=ctx.get('layout');if(layout.panelInfo?.getSnapshot()?.activePanelId===null)returnHome();},500);
        return ()=>clearTimeout(timer);
      });
      ctx.slots.inject('main', () => ctx.slots.register({ name:'main', key:id,
        inject:() => ({ call, leave:returnHome }) }, Page));
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name:'sidebar.panellist', id, order:22, label:() => '小窝群聊' }, NestIcon));
    }
    return { apply, inject:['slots','connection','layout','uiWorkspace','sessions'] };
  }
});
