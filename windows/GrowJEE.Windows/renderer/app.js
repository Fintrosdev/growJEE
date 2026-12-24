/* global gj, M3D */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let store=null,cloud={signedIn:false},web=null,sub=null,online=true,mins=25,tick=null,focusState={active:false};

/* ───── helpers ───── */
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2800)}
const fmtSec=t=>{t=Math.max(0,Math.round(t));const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return h?`${h}h ${m}m`:m?`${m}m ${s}s`:`${s}s`};
const clock=s=>{s=Math.max(0,Math.round(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const todayKey=()=>dkey(new Date());
const num=v=>parseFloat(v)||0;
const sum=(a,f)=>a.reduce((x,r)=>x+num(f(r)),0);
function xpFloat(txt){const e=document.createElement('div');e.className='xpfloat';e.textContent=txt;document.body.appendChild(e);setTimeout(()=>e.remove(),2300);if(window.M3D)M3D.boost=Math.max(M3D.boost,3)}

/* ───── game maths (same as the web app) ───── */
const RANKS=['Recruit','Cadet','Navigator','Pilot','Commander','Vanguard','Warden','Legend','Mythic'];
const HUES=[205,185,165,130,55,28,330,275,0];
const stars=sc=>{if(sc===''||sc==null)return null;const n=parseFloat(sc);if(isNaN(n))return null;return n<20?0:n<40?1:n<60?2:n<80?3:n<100?4:5};
function rec(){const r=web?.records||{};return{daily:r.daily||[],questions:r.questions||[],mocks:r.mocks||[],mistakes:r.mistakes||[],revisions:r.revisions||[],chapterMarks:r.chapterMarks||[]}}
function game(){
  const d=rec(),m=web?.master||[];
  const mn=sum(d.daily,r=>r['Duration (min)']),att=sum(d.questions,r=>r.Attempted),cor=sum(d.questions,r=>r.Correct);
  const starSum=sum(m,c=>stars(c.mockMarks)||0),done=m.filter(c=>c.status==='Completed').length;
  const revs=d.revisions.filter(r=>r.Status==='Completed').length,res=d.mistakes.filter(x=>x['Resolved?']==='Yes').length;
  const xp=Math.round(mn+cor*2+att*.5+starSum*30+done*80+d.mocks.length*100+revs*40+res*15);
  const lvl=Math.floor(Math.sqrt(xp/100))+1,lo=100*(lvl-1)**2,hi=100*lvl**2,ri=Math.min(RANKS.length-1,Math.floor((lvl-1)/2));
  return{xp,lvl,lo,hi,pct:Math.max(0,Math.min(1,(xp-lo)/(hi-lo))),rank:RANKS[ri],hue:HUES[ri],starSum,total:m.length,streak:streak()};
}
function streak(){
  const days=new Set(rec().daily.filter(r=>r.Date).map(r=>r.Date));let d=new Date(),n=0;
  if(!days.has(dkey(d)))d.setDate(d.getDate()-1);
  while(days.has(dkey(d))){n++;d.setDate(d.getDate()-1)}return n;
}
function quests(){
  const t=todayKey(),d=rec();
  const c={mins:sum(d.daily.filter(r=>r.Date===t),r=>r['Duration (min)']),att:sum(d.questions.filter(r=>r.Date===t),r=>r.Attempted),
    revs:d.revisions.filter(r=>r.Status==='Completed'&&r['Completed date']===t).length,rated:d.chapterMarks.filter(x=>x.date===t).length};
  return[{l:'Study 90 minutes',cur:c.mins,goal:90,u:'min'},{l:'Attempt 30 questions',cur:c.att,goal:30,u:'qs'},{l:'Complete a revision',cur:c.revs,goal:1,u:''},{l:'Rate a chapter',cur:c.rated,goal:1,u:''}];
}
function nextMove(){
  const t=todayKey(),d=rec(),m=web?.master||[];
  const due=d.revisions.filter(r=>r.Status!=='Completed'&&r['Due date']&&r['Due date']<=t).sort((a,b)=>a['Due date'].localeCompare(b['Due date']))[0];
  if(due)return{tag:'REVISION DUE',text:`${due.Chapter||'Revision'} · due ${due['Due date']}`,subject:due.Subject,chapter:due.Chapter,type:'Revision'};
  const rated=m.filter(c=>stars(c.mockMarks)!==null).sort((a,b)=>num(a.mockMarks)-num(b.mockMarks))[0];
  if(rated&&num(rated.mockMarks)<80)return{tag:'WEAKEST STAR',text:`${rated.chapter} · ${rated.mockMarks}/100`,subject:rated.subject,chapter:rated.chapter,type:'Problem Practice'};
  if(!m.some(c=>stars(c.mockMarks)!==null))return{tag:'FIRST STEP',text:'Rate a chapter in the web app to light your first star'};
  return{tag:'KEEP MOVING',text:'Start a focus run and bank some XP'};
}

/* ───── navigation ───── */
function showPage(n){
  $$('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===n));
  $$('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+n));
  ({home:renderHome,focus:refreshFocus,sites:renderSites,apps:renderApps,screentime:refreshST,account:renderAccount})[n]?.();
  $('main').scrollTop=0;
}
$$('.nav button').forEach(b=>b.onclick=()=>showPage(b.dataset.page));
$('.pilot').onclick=()=>showPage('home');

/* ───── crystal ───── */
function faces(){let h='';for(let i=0;i<4;i++)h+=`<div class="face up" style="transform:rotateY(${45+90*i}deg) rotateX(35.264deg) translateZ(48.2px)"></div>`;for(let i=0;i<4;i++)h+=`<div class="face dn" style="transform:rotateY(${45+90*i}deg) rotateX(-35.264deg) translateZ(48.2px)"></div>`;return h}
let cry={ry:0,rx:-18,vy:.35,drag:false,lx:0,ly:0,raf:0};
function initCrystal(){
  const st=$('#stage3d'),c=$('#crystal');if(!st||!c)return;cancelAnimationFrame(cry.raf);
  st.onmousedown=e=>{cry.drag=true;cry.lx=e.clientX;cry.ly=e.clientY};
  st.ondblclick=()=>{cry.vy=14;M3D.boost=Math.max(M3D.boost,4)};
  window.onmouseup=()=>cry.drag=false;
  window.onmousemove=e=>{if(!cry.drag)return;cry.ry+=(e.clientX-cry.lx)*.6;cry.rx=Math.max(-70,Math.min(70,cry.rx-(e.clientY-cry.ly)*.5));cry.lx=e.clientX;cry.ly=e.clientY};
  (function loop(){if(!document.body.contains(c))return;if(!cry.drag){cry.ry+=cry.vy;cry.vy+=(.35-cry.vy)*.03}
    c.style.transform=`rotateX(${cry.rx}deg) rotateY(${cry.ry}deg)`;cry.raf=requestAnimationFrame(loop)})();
}

/* ───── sidebar pilot chip ───── */
function paintPilot(){
  if(!cloud.signedIn||!web){$('#pLv').textContent='–';$('#pRank').textContent=cloud.signedIn?'No data yet':'Offline';$('#pXp').textContent=cloud.signedIn?'open the web app once':'sign in to sync';$('#pFg').style.strokeDashoffset=119.4;return}
  const g=game();$('#pLv').textContent=g.lvl;$('#pRank').textContent=g.rank;$('#pXp').textContent=`${g.xp.toLocaleString()} XP`;$('#pFg').style.strokeDashoffset=119.4*(1-g.pct);
  document.documentElement.style.setProperty('--rankhue',g.hue);
}
function paintCloudFoot(){
  const d=$('#cloudDot');d.className='dot '+(cloud.signedIn?(online?'ok':'bad'):'');
  $('#cloudTxt').textContent=cloud.signedIn?(online?cloud.email:'offline · cached'):'not signed in';
}

/* ───── HOME ───── */
const FLAME='<svg class="flame" viewBox="0 0 24 30"><path d="M12 1c1 5 7 8 7 15a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3 1-3-1-6 1-11z" fill="#ff9a3c"/><path d="M12 15c1 2 3 3 3 6a3 3 0 0 1-6 0c0-2 2-3 3-6z" fill="#ffe08a"/></svg>';
async function renderHome(){
  const el=$('#homeBody');
  if(!cloud.signedIn){
    el.innerHTML=`<div class="card gate" style="--i:1"><div class="eyebrow">Not linked</div><h2 style="margin:10px 0 0;font-size:20px">Plug into your web account</h2><p>Sign in with your GrowJEE login to see your rank, XP, streak and missions here — and have focus runs count as study time on the web app.</p><button class="btn primary" id="goAcct">Sign in</button></div>${localStats()}`;
    $('#goAcct').onclick=()=>showPage('account');return;
  }
  if(!web){el.innerHTML=`<div class="card gate"><h2 style="font-size:18px">No study data yet</h2><p>${online?'Open the web app once and add a chapter or a study log so your account has data to sync.':'Offline and nothing cached yet.'}</p></div>${localStats()}`;return}
  const g=game(),q=quests(),nm=nextMove(),allDone=q.every(x=>x.cur>=x.goal);
  const subBadge=sub?`${sub.plan==='free'?'Free':sub.plan==='monthly'?'Monthly':'Yearly'} plan`:'';
  el.innerHTML=`<div class="card deck" style="--i:1">
   <div class="stage3d" id="stage3d"><div class="crystal" id="crystal" style="--h:${g.hue}">${faces()}<div class="core3d"></div><div class="c-ring"></div><div class="c-ring b"></div></div><div class="c-shadow"></div><div class="c-lv">LV ${pad(g.lvl)}</div></div>
   <div class="deck-main"><div class="eyebrow">Rank · ${esc(subBadge)}</div><div class="rank-name">${g.rank}</div>
    <div class="xpbar"><i style="width:${(g.pct*100).toFixed(1)}%"></i></div>
    <div class="xp-line"><span><b>${g.xp.toLocaleString()}</b> XP</span><span>${(g.hi-g.xp).toLocaleString()} to LV ${g.lvl+1}</span></div>
    <div class="deck-stats"><div><b>${FLAME}${g.streak}</b><span>Day streak</span></div><div><b class="stars">★ ${g.starSum}</b><span>Stars</span></div><div><b>${g.total}</b><span>Chapters</span></div></div>
    <div class="nextmove"><div><small>${nm.tag}</small><span>${esc(nm.text)}</span></div>${nm.chapter||nm.tag==='KEEP MOVING'?'<button class="btn primary small" id="nmGo">Focus on it</button>':''}</div></div>
   <div class="deck-quests"><h3>Today's missions</h3>${q.map(x=>{const p=Math.min(1,x.cur/x.goal),d=x.cur>=x.goal;return`<div class="q ${d?'done':''}"><div class="ck">✓</div><div><strong>${x.l}</strong><div class="qbar"><i style="width:${p*100}%"></i></div></div><small>${Math.min(x.cur,9999)}/${x.goal}${x.u?' '+x.u:''}</small></div>`}).join('')}
    ${allDone?'<div class="hint" style="color:var(--lime);margin-top:12px;letter-spacing:.16em">ALL MISSIONS CLEAR</div>':''}
    <div class="hint" style="margin-top:12px">${online?'Synced just now':'Offline — showing cached data'}</div></div></div>${localStats()}`;
  initCrystal();
  const go=$('#nmGo');if(go)go.onclick=()=>{showPage('focus');if(nm.subject)$('#fSubject').value=nm.subject;fillChapters();if(nm.chapter)$('#fChapter').value=nm.chapter;if(nm.type)$('#fType').value=nm.type};
}
function localStats(){
  const d=store||{};const sess=(d.sessions||[]).filter(s=>dkey(new Date(s.start))===todayKey());
  const mm=Math.round(sess.reduce((a,s)=>a+(s.end-s.start)/60000,0));
  const blocked=(d.siteBlockList||[]).filter(s=>s.blocked).length+(d.appBlockList||[]).filter(a=>a.blocked).length;
  return`<div class="grid3"><div class="card stat" style="--i:2"><b>${mm}m</b><span>Focused on this PC today</span></div><div class="card stat" style="--i:3"><b>${sess.length}</b><span>Runs today</span></div><div class="card stat" style="--i:4"><b>${blocked}</b><span>Always-blocked items</span></div></div>`;
}

/* ───── FOCUS ───── */
function fillChapters(){
  const subj=$('#fSubject').value,list=(web?.master||[]).filter(c=>c.subject===subj).map(c=>c.chapter).sort();
  $('#fChapter').innerHTML=`<option value="">General</option>`+list.map(c=>`<option>${esc(c)}</option>`).join('');
}
$('#fSubject').onchange=fillChapters;
$$('#durChips .chip').forEach(c=>c.onclick=()=>{mins=+c.dataset.m;$$('#durChips .chip').forEach(x=>x.classList.toggle('on',x===c));$('#durCustom').value='';if(!focusState.active)setRing(1,clock(mins*60),'ready')});
$('#durCustom').oninput=e=>{const v=Math.round(+e.target.value);if(v>=1&&v<=480){mins=v;$$('#durChips .chip').forEach(x=>x.classList.remove('on'));if(!focusState.active)setRing(1,clock(mins*60),'ready')}};
function setRing(f,label,state){$('#rFg').style.strokeDashoffset=854.5*(1-f);$('#clock').textContent=label;$('#clockState').textContent=state}
async function refreshFocus(){
  fillChapters();
  $('#logHint').textContent=cloud.signedIn?`→ logs to ${cloud.email}`:'Sign in (Account) to log minutes to the web app';
  focusState=await gj.focusStatus();paintFocus();
  const ss=await gj.focusSessions();
  $('#sessList').innerHTML=ss.length?ss.slice(0,8).map(s=>`<div class="it"><span>${new Date(s.start).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</span><small class="hint">${Math.round((s.end-s.start)/60000)} / ${s.plannedMin} min</small><b style="color:${s.completed?'var(--lime)':'var(--amber)'};font:500 10px var(--f-mono)">${s.completed?'COMPLETE':'ENDED EARLY'}</b></div>`).join(''):'<div class="empty">No runs yet.</div>';
  renderExtras();
}
function paintFocus(){
  clearInterval(tick);const on=focusState.active;
  document.body.classList.toggle('focusing',on);if(window.M3D)M3D.base=on?3.2:1;
  $('#setup').style.display=on?'none':'';$('#running').style.display=on?'':'none';
  if(!on){setRing(1,clock(mins*60),'ready');return}
  const m=focusState.meta||{};
  $('#runInfo').textContent=`${m.subject||''}${m.chapter?' · '+m.chapter:''} · ${m.type||''}`;
  const end=focusState.end,total=focusState.plannedMin*60;
  const t=()=>{const rem=Math.max(0,(end-Date.now())/1000);setRing(rem/total,clock(rem),'focusing');if(rem<=0)clearInterval(tick)};t();tick=setInterval(t,500);
}
$('#startBtn').onclick=async()=>{
  try{focusState=await gj.focusStart(mins,{subject:$('#fSubject').value,chapter:$('#fChapter').value,type:$('#fType').value});paintFocus();toast('Run started — distractions blocked')}
  catch(e){toast(e.message||'Could not start')}
};
$('#stopBtn').onclick=async()=>{await gj.focusStop()};
gj.onFocusEnded(async r=>{
  focusState={active:false};paintFocus();
  const r2=r.result||{};
  if(r2.synced){xpFloat(`+${r.minutes} XP`);toast(`Run ${r.completed?'complete':'ended'} — ${r.minutes} min logged to the web app`);syncNow(true)}
  else if(r2.queued)toast(`${r.minutes} min saved — will sync when you're signed in & online`);
  else toast(r.completed?'Run complete':'Run ended (under 30s, not logged)');
  if($('#page-focus').classList.contains('active'))refreshFocus();
});
function tags(list,attr){return list.length?list.map(x=>`<span class="tag">${esc(x)}<button ${attr}="${esc(x)}">✕</button></span>`).join(''):'<div class="empty">None.</div>'}
function renderExtras(){
  const e=store.focusBlockExtra||{sites:[],apps:[]};$('#exSites').innerHTML=tags(e.sites||[],'data-rs');$('#exApps').innerHTML=tags(e.apps||[],'data-ra');
}
$('#exSiteAdd').onclick=async()=>{const v=$('#exSite').value.trim();if(!v)return;store.focusBlockExtra=await gj.addExtraSite(v);$('#exSite').value='';renderExtras()};
$('#exAppAdd').onclick=async()=>{const v=$('#exApp').value.trim();if(!v)return;store.focusBlockExtra=await gj.addExtraApp(v);$('#exApp').value='';renderExtras()};
$('#page-focus').addEventListener('click',async e=>{const rs=e.target.dataset?.rs,ra=e.target.dataset?.ra;
  if(rs){store.focusBlockExtra=await gj.removeExtraSite(rs);renderExtras()}if(ra){store.focusBlockExtra=await gj.removeExtraApp(ra);renderExtras()}});

/* ───── BLOCK LISTS ───── */
function listHTML(items,key,flag){return items.length?items.map(x=>`<div class="it ${x.blocked?'':'off'}"><span>${esc(x[key])}</span><button class="sw ${x.blocked?'on':''}" data-t="${esc(x[key])}"></button><button class="x" data-r="${esc(x[key])}">✕</button></div>`).join(''):'<div class="empty">Nothing here yet.</div>'}
function renderSites(){$('#siteList').innerHTML=listHTML(store.siteBlockList,'domain');hostsStatus()}
function renderApps(){$('#appList').innerHTML=listHTML(store.appBlockList,'name')}
$('#siteAdd').onclick=async()=>{const v=$('#siteInput').value.trim().replace(/^https?:\/\//,'').replace(/\/.*$/,'');if(!v)return;store.siteBlockList=await gj.addSite(v);$('#siteInput').value='';renderSites()};
$('#appAdd').onclick=async()=>{const v=$('#appInput').value.trim();if(!v)return;store.appBlockList=await gj.addApp(v);$('#appInput').value='';renderApps()};
$('#siteInput').onkeydown=e=>{if(e.key==='Enter')$('#siteAdd').click()};$('#appInput').onkeydown=e=>{if(e.key==='Enter')$('#appAdd').click()};
$('#siteList').onclick=async e=>{const t=e.target.dataset.t,r=e.target.dataset.r;if(t){store.siteBlockList=await gj.toggleSite(t);renderSites()}if(r){store.siteBlockList=await gj.removeSite(r);renderSites()}};
$('#appList').onclick=async e=>{const t=e.target.dataset.t,r=e.target.dataset.r;if(t){store.appBlockList=await gj.toggleApp(t);renderApps()}if(r){store.appBlockList=await gj.removeApp(r);renderApps()}};
async function hostsStatus(){
  const r=await gj.hostsOk();$('#hostsDot').className='dot '+(r.ok?'ok':'bad');$('#hostsTxt').textContent=r.ok?'blocker ready':'blocker needs admin';
  $('#hostsBanner').innerHTML=r.ok?'':`<div class="banner">Can't edit the hosts file: ${esc(r.error)}. Close and run GrowJEE Focus as administrator.</div>`;
}

/* ───── SCREEN TIME ───── */
function drawChart(cv,pts){
  const dpr=devicePixelRatio||1,w=cv.clientWidth||600,h=cv.clientHeight||170;cv.width=w*dpr;cv.height=h*dpr;
  const c=cv.getContext('2d');c.scale(dpr,dpr);const max=Math.max(1,...pts.map(p=>p.v)),pl=8,pb=24,pt=18,iw=w-pl*2,ih=h-pb-pt,bw=iw/pts.length;
  pts.forEach((p,i)=>{const bh=Math.max(3,p.v/max*ih),x=pl+i*bw+bw*.2,y=pt+ih-bh,ww=bw*.6;
    const g=c.createLinearGradient(0,y,0,y+bh);g.addColorStop(0,'#4df2e4');g.addColorStop(1,'#4df2e422');c.fillStyle=g;c.fillRect(x,y,ww,bh);
    c.fillStyle='#8a94ab';c.font='500 10px "JetBrains Mono",monospace';c.textAlign='center';c.fillText(p.l,x+ww/2,h-7);
    if(p.v){c.fillStyle='#e9eefb';c.fillText(p.v>=3600?(p.v/3600).toFixed(1)+'h':Math.round(p.v/60)+'m',x+ww/2,y-5)}});
}
async function refreshST(){
  const[range,today]=await Promise.all([gj.screenTimeRange(7),gj.screenTimeToday()]);
  const tot=Object.values(today).reduce((a,b)=>a+b,0),avg=range.reduce((a,d)=>a+d.totalSeconds,0)/range.length;
  const ent=Object.entries(today).sort((a,b)=>b[1]-a[1]);
  $('#stToday').textContent=fmtSec(tot);$('#stAvg').textContent=fmtSec(avg);$('#stTop').textContent=ent[0]?ent[0][0]:'–';
  drawChart($('#chart'),range.map(d=>({v:d.totalSeconds,l:new Date(d.day+'T00:00').toLocaleDateString(undefined,{weekday:'short'})})));
  const mx=ent[0]?ent[0][1]:1;
  $('#stApps').innerHTML=ent.length?ent.slice(0,10).map(([n,s])=>`<div class="bar-row"><span>${esc(n)}</span><div class="tr"><div class="fill" style="width:${s/mx*100}%"></div></div><small>${fmtSec(s)}</small></div>`).join(''):'<div class="empty">Nothing tracked yet today.</div>';
}

/* ───── ACCOUNT / SYNC ───── */
function renderAccount(){
  const el=$('#acctBody');
  if(cloud.signedIn){
    const p=sub?`${sub.plan} · ${sub.status}${sub.current_period_end?' · renews '+new Date(sub.current_period_end).toLocaleDateString():''}`:'–';
    el.innerHTML=`<div class="card" style="--i:1"><h2>Signed in</h2><div class="row" style="justify-content:space-between"><div><b style="font-size:16px">${esc(cloud.email)}</b><div class="hint">Plan: ${esc(p)}${online?'':' · offline'}</div></div><div class="row"><button class="btn small" id="syncBtn">Sync now</button><button class="btn small danger" id="outBtn">Sign out</button></div></div></div>`;
    $('#syncBtn').onclick=()=>syncNow(false);$('#outBtn').onclick=async()=>{await gj.cloudSignOut();cloud={signedIn:false};web=null;sub=null;paintPilot();paintCloudFoot();renderAccount();toast('Signed out')};
  }else{
    el.innerHTML=`<div class="card" style="--i:1"><h2>Sign in</h2><div class="row" style="align-items:flex-end"><label class="f" style="flex:1">Email<input type="email" id="aEmail" autocomplete="username"></label><label class="f" style="flex:1">Password<input type="password" id="aPass" autocomplete="current-password"></label><button class="btn primary" id="inBtn">Sign in</button></div><div class="hint" id="aErr" style="margin-top:12px;color:var(--rose)"></div></div>`;
    const go=async()=>{
      $('#aErr').textContent='';$('#inBtn').disabled=true;
      const r=await gj.cloudSignIn($('#aEmail').value,$('#aPass').value);
      $('#inBtn').disabled=false;
      if(r.error){$('#aErr').textContent=r.error;return}
      applyCloud(r);toast('Signed in — synced');renderAccount();showPage('home');
    };
    $('#inBtn').onclick=go;$('#aPass').onkeydown=e=>{if(e.key==='Enter')go()};
  }
}
function applyCloud(r){
  cloud={signedIn:!!r.signedIn,email:r.email};web=r.data||null;sub=r.subscription||null;online=r.online!==false;
  paintPilot();paintCloudFoot();if($('#page-home').classList.contains('active'))renderHome();
}
let syncing=false;
async function syncNow(quiet){
  if(!cloud.signedIn||syncing)return;syncing=true;
  try{const r=await gj.cloudSync();applyCloud(r);if(!quiet)toast(r.online===false?'Offline — using cached data':'Synced')}finally{syncing=false}
}

/* ───── settings ───── */
function paintSwitches(){$('#swMin').classList.toggle('on',store.settings.launchMinimized);$('#swDns').classList.toggle('on',store.settings.flushDnsOnChange)}
$('#swMin').onclick=async()=>{store.settings=await gj.updateSettings({launchMinimized:!store.settings.launchMinimized});paintSwitches()};
$('#swDns').onclick=async()=>{store.settings=await gj.updateSettings({flushDnsOnChange:!store.settings.flushDnsOnChange});paintSwitches()};
gj.onAppBlocked(n=>toast(`Closed ${n} — it's on your block list`));

/* ───── boot ───── */
(async function(){
  store=await gj.getStore();paintSwitches();hostsStatus();
  const st=await gj.cloudStatus();cloud={signedIn:st.signedIn,email:st.email};paintCloudFoot();
  focusState=await gj.focusStatus();paintFocus();
  renderHome();
  if(cloud.signedIn){const r=await gj.cloudSync();applyCloud(r)}
  setInterval(()=>syncNow(true),60000);
  addEventListener('focus',()=>syncNow(true));
})();
