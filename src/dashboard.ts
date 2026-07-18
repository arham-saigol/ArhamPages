const FONT_CSS = String.raw`
@font-face{font-family:"Plantin Pages";src:url("/_pages/fonts/PlantinMTProRg.TTF") format("truetype");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"Plantin Pages";src:url("/_pages/fonts/PlantinMTProRgIt.TTF") format("truetype");font-weight:400;font-style:italic;font-display:swap}
@font-face{font-family:"Plantin Pages";src:url("/_pages/fonts/PlantinMTProSmBd.TTF") format("truetype");font-weight:600;font-style:normal;font-display:swap}
@font-face{font-family:"Commit Pages";src:url("/_pages/fonts/CommitMono-400-Regular.otf") format("opentype");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"Commit Pages";src:url("/_pages/fonts/CommitMono-700-Regular.otf") format("opentype");font-weight:700;font-style:normal;font-display:swap}`;

const DASHBOARD_CSS = String.raw`
${FONT_CSS}
:root{color-scheme:dark;--bg:#0d1319;--bg-elevated:#121a22;--surface:#151e27;--surface-2:#1a242e;--text:#d5dce2;--muted:#7f8a94;--faint:#77838d;--line:#29333d;--line-strong:#3a4651;--accent:#77aeca;--accent-ink:#b6d8e8;--danger:#d17f78;--shadow:rgba(0,0,0,.28);--grid:rgba(137,160,179,.055);--serif:"Plantin Pages",Georgia,"Times New Roman",serif;--mono:"Commit Pages","SFMono-Regular",Consolas,"Liberation Mono",monospace}
:root[data-theme="light"]{color-scheme:light;--bg:#dedbd6;--bg-elevated:#e8e5e1;--surface:#efede9;--surface-2:#f5f3ef;--text:#30373e;--muted:#57626b;--faint:#57626b;--line:#c7c3bd;--line-strong:#aaa69f;--accent:#356d89;--accent-ink:#25566e;--danger:#9e4d47;--shadow:rgba(60,53,45,.12);--grid:rgba(49,59,66,.065)}
*{box-sizing:border-box}
html{min-height:100%;background:var(--bg)}
body{min-width:300px;margin:0;color:var(--text);background-color:var(--bg);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:24px 24px;font-family:var(--serif);font-size:17px;line-height:1.48;text-rendering:optimizeLegibility}
button,input{font:inherit}
button,a{touch-action:manipulation}
button{color:inherit}
a{color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.topbar{position:sticky;z-index:20;top:0;height:64px;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(14px)}
.topbar__inner{width:min(1180px,calc(100% - 40px));height:100%;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:24px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;font-family:var(--mono);font-size:13px;letter-spacing:.04em;text-transform:uppercase}
.brand__mark{width:21px;height:21px;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);gap:2px}
.brand__mark i{display:block;background:currentColor}.brand__mark i:nth-child(2),.brand__mark i:nth-child(4),.brand__mark i:nth-child(8){opacity:0}
.top-actions{display:flex;align-items:center;gap:8px}
.chrome-button,.chrome-link,.icon-button{height:34px;border:1px solid var(--line);border-radius:2px;background:var(--bg-elevated);font-family:var(--mono);font-size:12px;letter-spacing:.02em;cursor:pointer}
.chrome-button,.chrome-link{padding:0 13px}.chrome-link{display:flex;align-items:center;text-decoration:none}.icon-button{width:34px;padding:0;display:grid;place-items:center}
.chrome-button:hover,.chrome-link:hover,.icon-button:hover{border-color:var(--line-strong);background:var(--surface)}
main{width:min(1180px,calc(100% - 40px));margin:0 auto;padding:68px 0 100px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:64px;align-items:end;margin-bottom:64px}
.eyebrow,.section-kicker,.micro{font-family:var(--mono);font-size:11px;line-height:1.4;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
h1,h2,h3,p{margin:0}
h1{max-width:700px;margin-top:12px;font-size:clamp(38px,5.2vw,64px);font-weight:400;line-height:.96;letter-spacing:-.035em}
.hero__note{max-width:300px;color:var(--muted);font-size:18px;line-height:1.4}
.search-wrap{position:relative;margin-bottom:68px}
.search-label{position:absolute;left:18px;top:50%;translate:0 -50%;font-family:var(--mono);font-size:12px;color:var(--muted);pointer-events:none}
#search{width:100%;height:58px;padding:0 18px 0 94px;border:1px solid var(--line-strong);border-radius:2px;color:var(--text);background:var(--bg-elevated);font-family:var(--mono);font-size:14px;box-shadow:0 12px 34px var(--shadow)}
#search::placeholder{color:var(--faint)}
.section{margin-top:56px}
.section[hidden]{display:none}
.section-heading{display:flex;align-items:baseline;justify-content:space-between;gap:20px;margin-bottom:17px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.section-heading h2{font-family:var(--mono);font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.section-count{font-family:var(--mono);font-size:11px;color:var(--muted)}
.rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(280px,360px);gap:12px;overflow-x:auto;padding-bottom:8px;scrollbar-color:var(--line-strong) transparent;scroll-snap-type:x proximity}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.page-card{position:relative;min-height:194px;display:flex;flex-direction:column;padding:18px;border:1px solid var(--line);border-radius:3px;background:color-mix(in srgb,var(--bg-elevated) 96%,transparent);scroll-snap-align:start;transition:border-color 120ms ease,background-color 120ms ease}
.page-card:hover{border-color:var(--line-strong);background:var(--surface)}
.card-top,.card-meta,.card-actions{display:flex;align-items:center;justify-content:space-between;gap:12px}
.page-code{font-family:var(--mono);font-size:11px;letter-spacing:.08em;color:var(--accent)}
.pin-mark{font-family:var(--mono);font-size:10px;color:var(--muted)}
.page-name{margin:22px 0 8px;border:0;padding:0;background:none;text-align:left;font-size:25px;line-height:1.05;letter-spacing:-.018em;cursor:pointer}
.page-name:hover{color:var(--accent-ink)}
.page-url{overflow:hidden;color:var(--muted);font-family:var(--mono);font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.card-bottom{margin-top:auto;padding-top:20px}
.card-meta{color:var(--faint);font-family:var(--mono);font-size:10px;text-transform:uppercase}
.card-actions{margin-top:13px;justify-content:flex-start}
.text-button{border:0;padding:0;background:none;color:var(--muted);font-family:var(--mono);font-size:11px;cursor:pointer}
.text-button:hover{color:var(--text)}
.text-button.danger:hover{color:var(--danger)}
.empty{min-height:180px;display:grid;place-items:center;border:1px dashed var(--line);color:var(--muted);font-style:italic}
.status{min-height:22px;margin-top:16px;color:var(--muted);font-family:var(--mono);font-size:11px}
.theme-toggle{position:fixed;z-index:25;right:18px;bottom:18px;width:42px;height:34px;border:1px solid var(--line-strong);border-radius:2px;background:var(--bg-elevated);cursor:pointer;box-shadow:0 8px 24px var(--shadow);font-family:var(--mono);font-size:13px}
dialog{width:min(720px,calc(100% - 28px));max-height:min(760px,calc(100vh - 28px));padding:0;border:1px solid var(--line-strong);border-radius:3px;color:var(--text);background:var(--bg-elevated);box-shadow:0 28px 80px rgba(0,0,0,.5)}
dialog::backdrop{background:rgba(5,8,11,.72);backdrop-filter:blur(3px)}
.dialog-head{position:sticky;top:0;z-index:2;display:flex;align-items:start;justify-content:space-between;gap:24px;padding:24px;border-bottom:1px solid var(--line);background:var(--bg-elevated)}
.dialog-head h2{margin-top:7px;font-size:31px;font-weight:400;line-height:1.05}
.dialog-body{padding:8px 24px 28px}
.dialog-section{padding:22px 0;border-bottom:1px solid var(--line)}.dialog-section:last-child{border:0}
.fact-grid{display:grid;grid-template-columns:110px minmax(0,1fr);gap:10px 18px;font-family:var(--mono);font-size:12px}
.fact-grid dt{color:var(--muted)}.fact-grid dd{margin:0;overflow-wrap:anywhere}
.revision-list,.token-list{display:grid;gap:0}
.revision,.token{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:14px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line)}
.revision:last-child,.token:last-child{border:0}
.revision-number{font-family:var(--mono);font-size:12px;color:var(--accent)}
.revision-meta,.token-meta{color:var(--muted);font-family:var(--mono);font-size:10px;line-height:1.7}
.dialog-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.primary-button,.danger-button{min-height:38px;padding:0 15px;border:1px solid var(--line-strong);border-radius:2px;background:var(--surface);font-family:var(--mono);font-size:11px;cursor:pointer}
.primary-button:hover{background:var(--surface-2)}.danger-button{color:var(--danger)}
.confirm-copy{max-width:520px;color:var(--muted);font-size:18px}
@media (max-width:900px){.hero{grid-template-columns:1fr;gap:24px}.hero__note{max-width:560px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:620px){.topbar{height:58px}.topbar__inner,main{width:min(100% - 28px,1180px)}.brand__name{display:none}.chrome-button,.chrome-link{padding:0 10px}main{padding-top:46px}.hero{margin-bottom:42px}h1{font-size:39px;line-height:1}.hero__note{font-size:17px}.search-wrap{margin-bottom:48px}.search-label{left:13px}#search{height:54px;padding-left:82px}.section{margin-top:44px}.grid{grid-template-columns:1fr}.rail{grid-auto-columns:minmax(260px,88vw)}.page-card{min-height:178px}.dialog-head,.dialog-body{padding-left:18px;padding-right:18px}.revision,.token{grid-template-columns:58px minmax(0,1fr)}.revision .text-button,.token .text-button{grid-column:2}.theme-toggle{right:12px;bottom:12px}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;

export function dashboardHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <title>Arham Pages</title>
  <style>${DASHBOARD_CSS}</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar__inner">
      <a class="brand" href="/" aria-label="Arham Pages home">
        <span class="brand__mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
        <span class="brand__name">Arham Pages</span>
      </a>
      <div class="top-actions">
        <button class="chrome-button" id="tokens-button" type="button">Tokens</button>
        <button class="chrome-button" id="refresh-button" type="button">Refresh</button>
        <a class="chrome-link" href="/cdn-cgi/access/logout">Sign out</a>
      </div>
    </div>
  </header>
  <main>
    <section class="hero" aria-labelledby="page-title">
      <div><div class="eyebrow">Private publishing system</div><h1 id="page-title">Generated work, ready to open.</h1></div>
      <p class="hero__note">Every page keeps one short address while its revisions remain intact.</p>
    </section>
    <div class="search-wrap">
      <label class="search-label" for="search">SEARCH /</label>
      <input id="search" type="search" autocomplete="off" placeholder="Name, URL, or ID" spellcheck="false">
    </div>
    <section class="section" id="pinned-section" hidden>
      <div class="section-heading"><h2>Pinned</h2><span class="section-count" id="pinned-count"></span></div>
      <div class="rail" id="pinned-list"></div>
    </section>
    <section class="section" id="recent-section">
      <div class="section-heading"><h2>Recent</h2><span class="section-count" id="recent-count"></span></div>
      <div class="rail" id="recent-list"></div>
    </section>
    <section class="section" id="all-section">
      <div class="section-heading"><h2>All pages</h2><span class="section-count" id="all-count"></span></div>
      <div class="grid" id="all-list"></div>
    </section>
    <div class="status" id="status" role="status" aria-live="polite"></div>
  </main>
  <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Use light theme" title="Change theme">◐</button>
  <dialog id="detail-dialog" aria-labelledby="detail-title">
    <div class="dialog-head"><div><div class="section-kicker">Page record</div><h2 id="detail-title"></h2></div><button class="icon-button" data-close="detail-dialog" type="button" aria-label="Close">×</button></div>
    <div class="dialog-body" id="detail-body"></div>
  </dialog>
  <dialog id="tokens-dialog" aria-labelledby="tokens-title">
    <div class="dialog-head"><div><div class="section-kicker">Publishing access</div><h2 id="tokens-title">Tokens</h2></div><button class="icon-button" data-close="tokens-dialog" type="button" aria-label="Close">×</button></div>
    <div class="dialog-body"><div class="dialog-section"><p class="confirm-copy">The CLI creates scoped tokens after Cloudflare Access confirms your email. Revoke any token you no longer use.</p></div><div class="token-list" id="token-list"></div></div>
  </dialog>
  <dialog id="confirm-dialog" aria-labelledby="confirm-title">
    <div class="dialog-head"><div><div class="section-kicker" id="confirm-kicker">Confirm</div><h2 id="confirm-title"></h2></div><button class="icon-button" data-close="confirm-dialog" type="button" aria-label="Close">×</button></div>
    <div class="dialog-body"><div class="dialog-section"><p class="confirm-copy" id="confirm-copy"></p><div class="dialog-actions"><button class="danger-button" id="confirm-action" type="button"></button><button class="primary-button" data-close="confirm-dialog" type="button">Cancel</button></div></div></div>
  </dialog>
  <script type="module" src="/_pages/dashboard.js"></script>
</body>
</html>`;
}

export const dashboardScript = String.raw`
const state={pages:[],query:"",selected:null};
const $=(selector,scope=document)=>scope.querySelector(selector);
const esc=(value)=>String(value??"").replace(/[&<>"']/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const shortDate=(value)=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",year:"numeric"}).format(new Date(value));
const ago=(value)=>{const delta=Date.now()-new Date(value).getTime();const mins=Math.max(0,Math.floor(delta/60000));if(mins<1)return"now";if(mins<60)return mins+"m";const hours=Math.floor(mins/60);if(hours<24)return hours+"h";const days=Math.floor(hours/24);return days+"d"};
const announce=(message)=>{$("#status").textContent=message;};
const failureMessage=(label,error)=>label+" failed: "+(error?.message||"Unexpected error");
async function runAction(label,handler){try{return await handler();}catch(error){announce(failureMessage(label,error));}}
async function api(path,options={}){const response=await fetch(path,{...options,headers:{"content-type":"application/json",...(options.headers||{})}});const data=await response.json().catch(()=>({error:{message:"Request failed"}}));if(!response.ok)throw new Error(data.error?.message||"Request failed");return data;}
async function copy(value,label){await navigator.clipboard.writeText(value);announce(label+" copied");}
function card(page){const code=new URL(page.url).pathname.split("/").filter(Boolean).pop();return '<article class="page-card" data-id="'+esc(page.id)+'"><div class="card-top"><span class="page-code">'+esc(code)+'</span><span class="pin-mark">'+(page.pinned?'PINNED':'R'+esc(page.revision))+'</span></div><button class="page-name" type="button" data-action="detail">'+esc(page.name)+'</button><div class="page-url">'+esc(page.url)+'</div><div class="card-bottom"><div class="card-meta"><span>'+ago(page.updatedAt)+'</span><span>'+esc(page.revisionCount||page.revision)+' rev</span></div><div class="card-actions"><button class="text-button" type="button" data-action="open">Open</button><button class="text-button" type="button" data-action="copy-url">Copy URL</button><button class="text-button" type="button" data-action="copy-id">Copy ID</button><button class="text-button" type="button" data-action="pin">'+(page.pinned?'Unpin':'Pin')+'</button></div></div></article>';}
function matches(page){const query=state.query.trim().toLowerCase();return !query||[page.name,page.id,page.url].some(value=>value.toLowerCase().includes(query));}
function render(){const visible=state.pages.filter(matches);const pinned=visible.filter(page=>page.pinned);const recent=visible.slice(0,5);const pinnedSection=$("#pinned-section");pinnedSection.hidden=!pinned.length;$("#pinned-list").innerHTML=pinned.map(card).join("");$("#recent-list").innerHTML=recent.length?recent.map(card).join(""):'<div class="empty">No matching pages</div>';$("#all-list").innerHTML=visible.length?visible.map(card).join(""):'<div class="empty">No matching pages</div>';$("#pinned-count").textContent=pinned.length+" / "+visible.length;$("#recent-count").textContent=recent.length+" shown";$("#all-count").textContent=visible.length+" page"+(visible.length===1?"":"s");}
async function load(){announce("Loading pages");const data=await api("/_pages/dashboard/pages");state.pages=data.pages;render();announce(state.pages.length+" page"+(state.pages.length===1?"":"s")+" loaded");}
function pageFor(target){const card=target.closest("[data-id]");return card&&state.pages.find(page=>page.id===card.dataset.id);}
async function openDetail(page){state.selected=page;$("#detail-title").textContent=page.name;$("#detail-body").innerHTML='<div class="dialog-section"><div class="fact-grid"><dt>URL</dt><dd><a href="'+esc(page.url)+'" target="_blank" rel="noreferrer">'+esc(page.url)+'</a></dd><dt>ID</dt><dd>'+esc(page.id)+'</dd><dt>Revision</dt><dd>'+esc(page.revision)+'</dd><dt>Updated</dt><dd>'+esc(shortDate(page.updatedAt))+'</dd></div><div class="dialog-actions"><button class="primary-button" type="button" data-detail-action="open">Open page</button><button class="primary-button" type="button" data-detail-action="copy-url">Copy URL</button><button class="primary-button" type="button" data-detail-action="copy-id">Copy ID</button><button class="primary-button" type="button" data-detail-action="pin">'+(page.pinned?'Unpin':'Pin')+'</button><button class="danger-button" type="button" data-detail-action="delete">Delete</button></div></div><div class="dialog-section"><div class="section-heading"><h2>Revisions</h2><span class="section-count">Loading</span></div><div class="revision-list" id="revision-list"></div></div>';$("#detail-dialog").showModal();const data=await api("/_pages/dashboard/pages/"+encodeURIComponent(page.id)+"/revisions");const list=$("#revision-list");$("#detail-body .section-count").textContent=data.revisions.length+" stored";list.innerHTML=data.revisions.map(revision=>'<div class="revision"><div class="revision-number">R'+esc(revision.revision)+'</div><div class="revision-meta">'+esc(shortDate(revision.createdAt))+'<br>'+esc(revision.fileCount)+' files · '+formatBytes(revision.totalBytes)+(revision.restoredFrom?' · restored R'+esc(revision.restoredFrom):'')+'</div>'+(revision.revision===page.revision?'<span class="micro">Current</span>':'<button class="text-button" type="button" data-restore="'+esc(revision.revision)+'">Restore</button>')+'</div>').join("");}
function formatBytes(value){if(value<1024)return value+" B";if(value<1048576)return(value/1024).toFixed(1)+" KiB";return(value/1048576).toFixed(1)+" MiB";}
async function setPin(page){const data=await api("/_pages/dashboard/pages/"+encodeURIComponent(page.id),{method:"PATCH",body:JSON.stringify({pinned:!page.pinned})});state.pages=state.pages.map(item=>item.id===page.id?{...item,...data.page}:item).sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt));render();announce(data.page.pinned?"Page pinned":"Page unpinned");return data.page;}
function confirmAction(title,copy,label,handler){$("#confirm-title").textContent=title;$("#confirm-copy").textContent=copy;const button=$("#confirm-action");button.textContent=label;button.onclick=async()=>{button.disabled=true;try{await handler();$("#confirm-dialog").close();}catch(error){const message=failureMessage(label,error);announce(message);$("#confirm-copy").textContent=message;}finally{button.disabled=false;}};$("#confirm-dialog").showModal();}
function requestDelete(page){confirmAction("Delete "+page.name+"?","This removes the page, every immutable revision, and all stored assets.","Delete page",async()=>{await api("/_pages/dashboard/pages/"+encodeURIComponent(page.id),{method:"DELETE"});state.pages=state.pages.filter(item=>item.id!==page.id);render();$("#detail-dialog").close();announce("Page deleted");});}
function restore(page,revision){confirmAction("Restore revision "+revision+"?","Pages will copy this revision into a new immutable revision. The name and URL stay the same.","Restore revision",async()=>{const data=await api("/_pages/dashboard/pages/"+encodeURIComponent(page.id)+"/revisions/"+revision+"/restore",{method:"POST",body:"{}"});state.pages=state.pages.map(item=>item.id===page.id?{...item,...data.page}:item);render();$("#detail-dialog").close();announce("Revision "+revision+" restored as revision "+data.page.revision);});}
async function loadTokens(){const data=await api("/_pages/dashboard/tokens");$("#token-list").innerHTML=data.tokens.length?data.tokens.map(token=>'<div class="token" data-token-id="'+esc(token.id)+'"><div class="revision-number">…'+esc(token.hint)+'</div><div class="token-meta">Created '+esc(shortDate(token.createdAt))+'<br>'+(token.lastUsedAt?'Used '+esc(shortDate(token.lastUsedAt)):'Never used')+'</div><button class="text-button danger" type="button" data-revoke>Revoke</button></div>').join(""):'<div class="empty">No active publishing tokens</div>';$("#tokens-dialog").showModal();}
document.addEventListener("click",async(event)=>{const target=event.target.closest("button");if(!target)return;if(target.dataset.close){$("#"+target.dataset.close).close();return;}const page=pageFor(target);if(page){const action=target.dataset.action;if(action==="open")window.open(page.url,"_blank","noopener");if(action==="copy-url")await runAction("Copy URL",()=>copy(page.url,"URL"));if(action==="copy-id")await runAction("Copy ID",()=>copy(page.id,"ID"));if(action==="pin")await runAction(page.pinned?"Unpin":"Pin",()=>setPin(page));if(action==="detail")await runAction("Open details",()=>openDetail(page));return;}if(target.dataset.detailAction&&state.selected){const action=target.dataset.detailAction;if(action==="open")window.open(state.selected.url,"_blank","noopener");if(action==="copy-url")await runAction("Copy URL",()=>copy(state.selected.url,"URL"));if(action==="copy-id")await runAction("Copy ID",()=>copy(state.selected.id,"ID"));if(action==="pin")await runAction(state.selected.pinned?"Unpin":"Pin",async()=>{state.selected=await setPin(state.selected);target.textContent=state.selected.pinned?"Unpin":"Pin";});if(action==="delete")requestDelete(state.selected);return;}if(target.dataset.restore&&state.selected)restore(state.selected,Number(target.dataset.restore));if(target.dataset.revoke!==undefined){const token=target.closest("[data-token-id]");confirmAction("Revoke token?","The CLI using this token will lose access at once.","Revoke token",async()=>{await api("/_pages/dashboard/tokens/"+encodeURIComponent(token.dataset.tokenId),{method:"DELETE"});token.remove();announce("Publishing token revoked");});}});
$("#search").addEventListener("input",event=>{state.query=event.target.value;render();});
$("#refresh-button").addEventListener("click",()=>load().catch(error=>announce(error.message)));
$("#tokens-button").addEventListener("click",()=>loadTokens().catch(error=>announce(error.message)));
const savedTheme=localStorage.getItem("arham-pages-theme");if(savedTheme==="light")document.documentElement.dataset.theme="light";
function syncThemeButton(){const light=document.documentElement.dataset.theme==="light";$("#theme-toggle").setAttribute("aria-label",light?"Use dark theme":"Use light theme");}
syncThemeButton();$("#theme-toggle").addEventListener("click",()=>{const light=document.documentElement.dataset.theme!=="light";document.documentElement.dataset.theme=light?"light":"dark";localStorage.setItem("arham-pages-theme",light?"light":"dark");syncThemeButton();});
load().catch(error=>announce(error.message));
`;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/gu, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

export function authorizeHtml(input: {
  state: string;
  challenge: string;
  redirectUri: string;
  email: string;
}): string {
  return `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Authorize Pages CLI</title><style>${DASHBOARD_CSS}
  body{min-height:100vh;display:grid;place-items:center;padding:24px}.authorize{width:min(560px,100%);padding:30px;border:1px solid var(--line-strong);border-radius:3px;background:var(--bg-elevated);box-shadow:0 24px 70px var(--shadow)}.authorize h1{font-size:44px}.authorize p{margin:22px 0;color:var(--muted)}.authorize code{font-family:var(--mono);font-size:12px;color:var(--accent-ink)}</style></head><body><main class="authorize"><div class="eyebrow">Arham Pages</div><h1>Authorize the Pages CLI</h1><p>The CLI will receive a revocable token scoped to reading and publishing your pages. Cloudflare credentials stay in the browser.</p><div class="fact-grid"><dt>Account</dt><dd>${escapeHtml(input.email)}</dd><dt>Scope</dt><dd><code>pages:read pages:write</code></dd></div><form method="post" action="/_pages/auth/authorize"><input type="hidden" name="state" value="${escapeHtml(input.state)}"><input type="hidden" name="challenge" value="${escapeHtml(input.challenge)}"><input type="hidden" name="redirect_uri" value="${escapeHtml(input.redirectUri)}"><div class="dialog-actions"><button class="primary-button" type="submit">Authorize CLI</button></div></form></main></body></html>`;
}

export function htmlError(title: string, message: string): string {
  return `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${DASHBOARD_CSS}body{min-height:100vh;display:grid;place-items:center;padding:24px}.error{width:min(560px,100%);padding:30px;border:1px solid var(--line-strong);background:var(--bg-elevated)}.error h1{font-size:42px}.error p{margin-top:20px;color:var(--muted)}</style></head><body><main class="error"><div class="eyebrow">Arham Pages</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p></main></body></html>`;
}
