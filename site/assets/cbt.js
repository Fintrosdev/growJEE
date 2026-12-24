/* ═════════════════════════════════════════════════════════════════════
   CBT 2.0  ·  PDF → proctored computer-based test
   No OCR / image recognition: questions are cut out using the PDF's own
   text positions, so the result is deterministic.
   Needs: assets/vendor/pdf.min.mjs + pdf.worker.min.mjs (falls back to CDN)
   Hooks used by index.html: window.cbtBuilder(), window.initCbtPage()
   Subscription hook: window.CBT_GATE = (action)=>true|false|Promise
   ═════════════════════════════════════════════════════════════════════ */
(()=>{
'use strict';
const BASE=(document.currentScript&&document.currentScript.src)?document.currentScript.src.replace(/[^/]*$/,''):'assets/';
const CDN='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const uid=()=>(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2));
const toastMsg=m=>{try{toast(m)}catch{console.log(m)}};
const gate=async a=>{try{return window.CBT_GATE?await window.CBT_GATE(a)!==false:true}catch{return true}};

/* ───────────────────────── styles ───────────────────────── */
const css=`
.cb2-drop{display:grid;place-items:center;gap:6px;padding:26px 16px;border:1.5px dashed #4df2e455;background:#4df2e408;border-radius:6px;text-align:center;cursor:pointer;transition:.2s;min-height:150px}
.cb2-drop:hover,.cb2-drop.over{background:#4df2e414;border-color:#4df2e4;transform:translateY(-2px)}
.cb2-drop b{font:600 14px var(--f-display,inherit);color:#fff}.cb2-drop small{color:#93a0ba;font-family:var(--f-mono,monospace);font-size:11px}
.cb2-drop.ok{border-style:solid;border-color:#b6ff5c88;background:#b6ff5c0d}.cb2-drop input{display:none}
.cb2-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.cb2-steps{display:grid;gap:8px;margin:14px 0}.cb2-step{display:flex;gap:10px;align-items:center;font:500 12px var(--f-mono,monospace);color:#6f7b94}
.cb2-step i{width:10px;height:10px;border-radius:50%;border:2px solid #ffffff30}.cb2-step.on{color:#fff}.cb2-step.on i{border-color:#4df2e4;box-shadow:0 0 10px #4df2e4;animation:cb2p 1s infinite}.cb2-step.done{color:#b6ff5c}.cb2-step.done i{background:#b6ff5c;border-color:#b6ff5c}
@keyframes cb2p{50%{opacity:.4}}
.cb2-bar{height:6px;background:#ffffff12;border-radius:3px;overflow:hidden}.cb2-bar i{display:block;height:100%;background:linear-gradient(90deg,#4df2e4,#b6ff5c);width:0;transition:width .25s}
.cb2-checks{display:grid;gap:6px;margin:12px 0}.cb2-chk{display:flex;gap:10px;font-size:13px;padding:8px 12px;border-radius:4px;background:#ffffff07}
.cb2-chk.ok:before{content:"✓";color:#b6ff5c}.cb2-chk.warn:before{content:"!";color:#ffb547;font-weight:800}.cb2-chk.bad:before{content:"✕";color:#ff5c8a}
.cb2-qgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px;max-height:520px;overflow:auto;padding:2px}
.cb2-qc{border:1px solid #ffffff14;border-radius:6px;background:#0a0f19;padding:8px;display:grid;gap:6px}.cb2-qc.flag{border-color:#ffb54788}
.cb2-qc img{width:100%;max-height:120px;object-fit:contain;object-position:top left;background:#fff;border-radius:3px;cursor:zoom-in}
.cb2-qc .r{display:flex;gap:6px;align-items:center;font:600 11px var(--f-mono,monospace);color:#93a0ba}.cb2-qc input,.cb2-qc select{background:#060a12;border:1px solid #ffffff1c;color:#fff;border-radius:3px;padding:4px 6px;font:12px var(--f-mono,monospace);width:100%}
.cb2-lib{display:grid;gap:10px}.cb2-test{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center;padding:14px 16px;border:1px solid #ffffff14;border-radius:6px;background:#ffffff05}
.cb2-test h3{margin:0 0 4px;font:600 15px var(--f-display,inherit);color:#fff}.cb2-test small{color:#93a0ba;font-family:var(--f-mono,monospace);font-size:11px}
.cb2-att{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.cb2-att button{border:1px solid #ffffff1c;background:#ffffff08;color:#cdd6ea;font:600 10px var(--f-mono,monospace);padding:5px 8px;border-radius:3px;cursor:pointer}
/* runner */
.cb2-run{position:fixed;inset:0;z-index:2000;background:#e9eef5;color:#14213a;display:flex;flex-direction:column;font:14px/1.4 'DM Sans',system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.cb2-run *{box-sizing:border-box}
.cb2-top{display:flex;align-items:center;gap:18px;padding:0 18px;height:56px;background:#0c1626;color:#fff;flex:none}.cb2-top b{font:600 15px 'Unbounded',sans-serif;letter-spacing:-.01em}
.cb2-top .sp{flex:1}.cb2-time{font:700 22px 'JetBrains Mono',monospace;background:#000;padding:6px 14px;border-radius:4px;color:#4df2e4;letter-spacing:.04em}.cb2-time.low{color:#ff5c8a;animation:cb2p 1s infinite}
.cb2-viol{font:700 11px 'JetBrains Mono',monospace;padding:6px 10px;border-radius:3px;background:#1f2a40;color:#9fb0cc}.cb2-viol.hot{background:#ff5c8a;color:#fff}
.cb2-tabs{display:flex;gap:2px;background:#d4dce8;padding:6px 12px 0;flex:none}.cb2-tab{padding:9px 20px;border:0;background:#c3cddc;color:#2b3a56;font-weight:700;border-radius:6px 6px 0 0;cursor:pointer}.cb2-tab.on{background:#fff;color:#0b4f9c}
.cb2-body{flex:1;display:grid;grid-template-columns:1fr 300px;min-height:0}
.cb2-main{display:flex;flex-direction:column;min-width:0;background:#fff;border-right:1px solid #c9d3e2}
.cb2-qh{display:flex;align-items:center;gap:12px;padding:10px 18px;border-bottom:1px solid #dde4ef;flex:none}.cb2-qh b{font-size:16px}.cb2-qh .tag{font:700 11px 'JetBrains Mono',monospace;padding:3px 8px;border-radius:3px;background:#e7eefb;color:#0b4f9c}.cb2-qh .mk{margin-left:auto;font:600 12px 'JetBrains Mono',monospace;color:#2b3a56}
.cb2-qh .zoom{display:flex;gap:4px}.cb2-qh .zoom button{color:#14213a;width:28px;height:28px;border:1px solid #c0cbdd;background:#f4f7fc;border-radius:4px;font-weight:700;cursor:pointer}
.cb2-img{flex:1;overflow:auto;padding:16px 22px;min-height:0;background:#fff}.cb2-img img{display:block;max-width:none;pointer-events:none;-webkit-user-drag:none}
.cb2-ans{flex:none;border-top:1px solid #dde4ef;padding:10px 18px;background:#f7f9fd;display:flex;align-items:center;gap:22px;flex-wrap:wrap;min-height:78px}
.cb2-opt{display:flex;align-items:center;gap:8px;padding:8px 16px;border:2px solid #b6c3d8;border-radius:30px;background:#fff;font-weight:700;font-size:15px;cursor:pointer;color:#1b2a47}.cb2-opt.on{background:#1e7ad6;border-color:#1e7ad6;color:#fff}
.cb2-numwrap{display:flex;gap:16px;align-items:flex-start}.cb2-numin{width:190px;padding:10px 12px;font:600 20px 'JetBrains Mono',monospace;border:2px solid #b6c3d8;border-radius:4px;background:#fff;color:#14213a;user-select:text}
.cb2-pad{display:grid;grid-template-columns:repeat(4,46px);gap:5px}.cb2-pad button{height:36px;border:1px solid #b6c3d8;background:#fff;border-radius:4px;font:700 15px 'JetBrains Mono',monospace;cursor:pointer;color:#14213a}
.cb2-foot{display:flex;gap:8px;align-items:center;padding:10px 18px;border-top:1px solid #c9d3e2;background:#eef2f9;flex:none;flex-wrap:wrap}.cb2-foot .sp{flex:1}
.cb2-b{padding:10px 16px;border:1px solid #9fb0cc;background:#fff;color:#14213a;font-weight:700;border-radius:4px;cursor:pointer;font-size:13px}.cb2-b.pri{background:#1e7ad6;border-color:#1e7ad6;color:#fff}.cb2-b.mark{background:#6b3fb8;border-color:#6b3fb8;color:#fff}.cb2-b.sub{background:#12a05a;border-color:#12a05a;color:#fff}
.cb2-side{display:flex;flex-direction:column;background:#eaf0f9;min-height:0}.cb2-leg{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;padding:12px;font-size:11px;color:#2b3a56}
.cb2-leg span{display:flex;align-items:center;gap:6px}.cb2-pal{flex:1;overflow:auto;padding:10px 12px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;align-content:start}
.cb2-n{aspect-ratio:1;border:0;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer;background:#dfe5ee;color:#33425e;position:relative}
.cb2-n.vis{background:#e5484d;color:#fff}.cb2-n.ans{background:#1fa463;color:#fff}.cb2-n.mrk{background:#7a49c6;color:#fff;border-radius:50%}.cb2-n.am{background:#7a49c6;color:#fff;border-radius:50%}.cb2-n.am:after{content:"";position:absolute;right:1px;bottom:1px;width:9px;height:9px;border-radius:50%;background:#2fe58b;border:1.5px solid #fff}.cb2-n.cur{outline:3px solid #0b4f9c;outline-offset:1px}
.cb2-leg i{width:18px;height:18px;border-radius:4px;display:inline-block;flex:none}
.cb2-over{position:fixed;inset:0;z-index:2100;background:#050a14f2;color:#fff;display:grid;place-items:center;text-align:center;padding:24px;font-family:'DM Sans',sans-serif}
.cb2-over .box{max-width:560px;display:grid;gap:14px}.cb2-over h2{margin:0;font:700 26px 'Unbounded',sans-serif}.cb2-over p{margin:0;color:#b6c3d8}
.cb2-over ul{text-align:left;color:#b6c3d8;padding-left:20px;margin:0;display:grid;gap:6px}
.cb2-banner{position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:2200;background:#ff5c8a;color:#fff;font-weight:700;padding:12px 22px;border-radius:6px;box-shadow:0 10px 40px #0006;animation:cb2in .3s both}
@keyframes cb2in{from{opacity:0;transform:translate(-50%,-14px)}}
.cb2-modal{position:fixed;inset:0;z-index:2150;background:#0008;display:grid;place-items:center}.cb2-modal>div{background:#fff;color:#14213a;border-radius:8px;padding:22px;max-width:520px;width:92%}.cb2-modal table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}.cb2-modal td,.cb2-modal th{padding:6px 8px;border-bottom:1px solid #e1e7f0;text-align:center}.cb2-modal th{background:#f1f5fb}
.cb2-res{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0}.cb2-res .k{padding:16px;border:1px solid #ffffff14;background:#ffffff06;border-radius:6px}.cb2-res .k b{display:block;font:600 26px var(--f-display,inherit);color:#fff}.cb2-res .k span{font:500 10px var(--f-mono,monospace);letter-spacing:.1em;color:#8795b0;text-transform:uppercase}
.cb2-rv{display:grid;gap:12px}.cb2-rq{border:1px solid #ffffff14;border-left:4px solid var(--c,#555);background:#0a0f19;border-radius:6px;padding:12px}.cb2-rq img{background:#fff;max-width:100%;border-radius:3px;margin:8px 0}.cb2-rq .m{display:flex;gap:14px;flex-wrap:wrap;font:600 12px var(--f-mono,monospace);color:#cdd6ea}
@media print{body>*{display:none!important}}
@media(max-width:900px){.cb2-two{grid-template-columns:1fr}.cb2-body{grid-template-columns:1fr}.cb2-side{display:none}.cb2-res{grid-template-columns:1fr 1fr}}
`;
const st=document.createElement('style');st.id='cb2-css';st.textContent=css;document.head.append(st);

/* ───────────────────────── pdf.js loader ───────────────────────── */
let pdfjs=null;
async function loadPdf(){
  if(pdfjs)return pdfjs;
  const tries=[BASE+'vendor/',CDN];let err;
  for(const b of tries){try{const m=await import(b+'pdf.min.mjs');m.GlobalWorkerOptions.workerSrc=b+'pdf.worker.min.mjs';pdfjs=m;return m}catch(e){err=e}}
  throw Error('Could not load the PDF engine ('+(err&&err.message)+'). Put pdf.min.mjs and pdf.worker.min.mjs in assets/vendor/.');
}

/* ───────────────────────── page text extraction ───────────────────────── */
function groupLines(items){
  const a=[...items].sort((p,q)=>p.y-q.y||p.x-q.x),lines=[];
  for(const it of a){
    let L=lines[lines.length-1];
    if(L&&Math.abs(it.y-L.y)<=0.55*Math.max(it.h,L.h)){L.items.push(it);L.y=(L.y*(L.items.length-1)+it.y)/L.items.length;L.h=Math.max(L.h,it.h)}
    else lines.push({items:[it],y:it.y,h:it.h});
  }
  for(const L of lines){
    L.items.sort((p,q)=>p.x-q.x);let t='',px=null;
    for(const it of L.items){if(px!==null&&it.x-px>0.18*L.h)t+=' ';t+=it.s;px=it.x+it.w}
    L.text=t.replace(/\s+/g,' ').trim();L.x0=L.items[0].x;L.x1=Math.max(...L.items.map(i=>i.x+i.w));
    L.top=Math.min(...L.items.map(i=>i.top));L.bot=Math.max(...L.items.map(i=>i.bot));
  }
  return lines;
}
async function readPages(pdf,onP){
  const pages=[];
  for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p),vp=page.getViewport({scale:1}),tc=await page.getTextContent(),items=[];
    for(const it of tc.items){
      if(!('str' in it)||!it.str.trim())continue;const t=it.transform;
      if(Math.abs(t[1])>0.25||Math.abs(t[2])>0.25)continue;           // rotated watermark text
      const[x,y]=vp.convertToViewportPoint(t[4],t[5]),hh=it.height||Math.abs(t[3])||10;
      items.push({s:it.str,x,y,w:it.width||0,h:hh,top:y-hh*0.95,bot:y+hh*0.3});
    }
    pages.push({n:p,W:vp.width,H:vp.height,items,page});onP&&onP(p/pdf.numPages);
  }
  return pages;
}

/* ───────────────────────── question segmentation ───────────────────────── */
const SECTION_RE=/^\s*section\s*[-–:]?\s*(?:I{1,3}|IV|[A-D]|[12])\b/i;
const SUBJ_RE=/^\s*(PHYSICS|CHEMISTRY|MATHEMATICS|MATHS)\b/;
const END=/^\s*(answer\s*key|answers?\s*:?$|solutions?\s*$|hints?\s*(&|and)\s*solutions?|detailed\s+solutions?)/i;
function strongMarker(text){
  let m;
  if(m=text.match(/^\s*Q(?:uestion)?\s*\.?\s*(\d{1,3})\s*[.):\]]?(?=\s|$)/i))return{n:+m[1],style:'q'};
  if(m=text.match(/^\s*(\d{1,3})\s*\.(?!\d)\s*(?=\S|$)/))return{n:+m[1],style:'dot'};
  if(m=text.match(/^\s*(\d{1,3})\s*\)\s*(?=\S|$)/))return{n:+m[1],style:'paren'};
  if(m=text.match(/^\s*(\d{1,3})\s*:\s*(?=\S|$)/))return{n:+m[1],style:'colon'};
  return null;
}
function detectColumns(pg,items){
  if(items.length<30)return null;
  let best=null;
  for(let f=0.4;f<=0.6;f+=0.01){
    const x=pg.W*f;let cross=0,l=0,r=0;
    for(const it of items){if(it.x<x&&it.x+it.w>x)cross++;else if(it.x+it.w<=x)l++;else r++}
    if(!best||cross<best.cross)best={x,cross,l,r};
  }
  const n=items.length;
  return best&&best.cross<=0.03*n&&best.l>=0.2*n&&best.r>=0.2*n?best.x:null;
}
// Options are a run A, B, C, D in order. The last run wins, so option lists inside
// the stem (column matching, "(1)…(4)" sub-items) are never taken for the answer options.
function detectOptions(text,allowDigits=true){
  const re=/\(\s*([A-D])\s*\)|(?:^|\s)([A-D])\)(?=\s|$)|\(\s*([1-4])\s*\)/g,hits=[];let m;
  const DIG={'1':'A','2':'B','3':'C','4':'D'};
  while((m=re.exec(text))){
    if(m[3]){if(!allowDigits)continue;hits.push({L:DIG[m[3]]});continue}
    hits.push({L:m[1]||m[2]});
  }
  for(let k=hits.length-1;k>=0;k--){
    if(hits[k].L!=='A')continue;
    let pos=k+1,ok=true;
    for(const w of ['B','C','D']){while(pos<hits.length&&hits[pos].L!==w)pos++;if(pos>=hits.length){ok=false;break}pos++}
    if(ok)return 'A';
  }
  return null;
}
function analyse(pages){
  const zone=pg=>pg.items.filter(i=>i.y<pg.H*0.085||i.y>pg.H*0.915);
  const keyCount=new Map();
  for(const pg of pages){const seen=new Set();for(const L of groupLines(zone(pg)))seen.add(L.text.toLowerCase().replace(/\d+/g,'#'));for(const k of seen)keyCount.set(k,(keyCount.get(k)||0)+1)}
  const rep=k=>pages.length>=3&&keyCount.get(k)>=Math.max(2,pages.length*0.5);
  const pageNo=t=>/^(page\s*)?\d{1,3}(\s*(of|\/)\s*\d{1,3})?$/i.test(t.trim());
  const flow=[];
  for(const pg of pages){
    let hdrBot=0,ftrTop=pg.H,body=[];
    for(const L of groupLines(pg.items)){
      const inZone=L.y<pg.H*0.085||L.y>pg.H*0.915,k=L.text.toLowerCase().replace(/\d+/g,'#');
      if(inZone&&(rep(k)||pageNo(L.text))){if(L.y<pg.H/2)hdrBot=Math.max(hdrBot,L.bot+2);else ftrTop=Math.min(ftrTop,L.top-2);continue}
      body.push(...L.items);
    }
    pg.hdrBot=hdrBot;pg.ftrTop=ftrTop;
    const split=detectColumns(pg,body),pad=8;
    const mk=(its,x0,x1)=>{if(!its.length)return;flow.push({pg,lines:groupLines(its),x0:Math.max(0,x0),x1:Math.min(pg.W,x1)})};
    if(split){const L=body.filter(i=>i.x<split),R=body.filter(i=>i.x>=split);if(L.length)mk(L,Math.min(...L.map(i=>i.x))-pad,split);if(R.length)mk(R,split,Math.max(...R.map(i=>i.x+i.w))+pad)}
    else if(body.length)mk(body,Math.min(...body.map(i=>i.x))-pad,Math.max(...body.map(i=>i.x+i.w))+pad);
  }
  for(const s of flow){const xs=s.lines.map(l=>l.x0).sort((a,b)=>a-b);s.left=xs.length?xs[Math.floor(xs.length*0.1)]:0}
  // Nothing before the first SECTION header can be a question (instructions live there).
  const hasSec=flow.some(s=>s.lines.some(L=>SECTION_RE.test(L.text)&&L.text.length<90));
  const cands=[];let started=!hasSec;
  for(const s of flow)for(const L of s.lines){
    if(SECTION_RE.test(L.text)&&L.text.length<90)started=true;
    if(!started)continue;
    const sm=strongMarker(L.text);
    // Strong markers ("12.", "Q.12", "12)") are specific enough not to need the
    // left-margin check; a bare lone digit ("12" with nothing else on the line)
    // still needs it, since a stray number is otherwise easy to mistake for one.
    if(sm&&L.x0<=s.left+80)cands.push({n:sm.n,style:sm.style,L,s,strong:true});
    else if(/^\d{1,3}$/.test(L.items[0].s.trim())&&L.items.length>1&&L.x0<=s.left+20&&L.items[1].x-(L.items[0].x+L.items[0].w)>2)cands.push({n:+L.items[0].s.trim(),style:'bare',L,s,strong:false});
  }
  // numbering style: the one whose numbers run longest in order
  const runBest={};
  for(const st of new Set(cands.map(c=>c.style))){
    let run=0,best=0,prev=0;
    for(const c of cands.filter(c=>c.style===st)){run=(c.n===prev+1)?run+1:(c.n===1?1:0);prev=c.n;best=Math.max(best,run)}
    runBest[st]=best;
  }
  const style=Object.keys(runBest).sort((a,b)=>runBest[b]-runBest[a])[0];
  if(!style||runBest[style]<3)throw Error('NOSTRUCT');
  const isMarker=new Map();let prev=0,group=-1;
  // A SECTION header restarts the numbering (IITM papers number Section-II from 1 again).
  const secCands=new Set();
  for(const s of flow)for(const L of s.lines)if(SECTION_RE.test(L.text)&&L.text.length<90)secCands.add(L);
  let resetNext=false;
  for(const s of flow)for(const L of s.lines){
    if(secCands.has(L)){resetNext=true;continue}
    const c=cands.find(x=>x.L===L);if(!c||c.style!==style)continue;
    let ok=false,gap=0;
    if(resetNext&&c.n===1){prev=0;group++;ok=true;resetNext=false}
    else if(c.n===prev+1)ok=true;
    else if(c.n===1&&(prev>=3||prev===0)){ok=true;group++}
    else if(c.n>prev+1&&c.n<=prev+3&&c.strong&&prev>0){ok=true;gap=c.n-prev-1}
    if(c.n===1&&prev===0&&group<0)group=0;
    if(ok){isMarker.set(c.L,{n:c.n,group,gap});prev=c.n}
  }
  const qs=[],segs=[];let open=null,curSubj=null,secHint=null,hintWin=0,stop=false;
  for(const s of flow){
    if(stop)break;let segStart=null;
    const bodyTop=s.pg.hdrBot,bodyBot=s.pg.ftrTop,X0=s.x0,X1=s.x1;
    const close=y1=>{if(open&&segStart!==null&&y1>segStart+6)segs.push({q:open,pg:s.pg.n-1,x0:X0,x1:X1,y0:segStart,y1});segStart=null};
    if(open)segStart=bodyTop;
    for(const L of s.lines){
      const t=L.text;
      if(END.test(t)&&qs.length){close(L.top-2);open=null;stop=true;break}
      const isSec=SECTION_RE.test(t)&&t.length<90;
      if(isSec){close(L.top-2);open=null;secHint=null;hintWin=5}
      else if(SUBJ_RE.test(t)&&t.length<=60){
        close(L.top-2);open=null;const w=t.match(SUBJ_RE)[1].toUpperCase();
        curSubj=w.startsWith('MATH')?'Mathematics':w[0]+w.slice(1).toLowerCase();continue;
      }
      if(hintWin>0){hintWin--;
        if(/numerical/i.test(t))secHint='num';
        else if(/one or more|more than one|multiple correct/i.test(t))secHint='multi';
        else if(/single correct|only one option/i.test(t))secHint='single'}
      if(isSec)continue;
      const mk=isMarker.get(L);
      if(mk){close(L.top-3);open={id:qs.length,n:mk.n,group:mk.group,gap:mk.gap,section:curSubj,hint:secHint,text:'',pages:[]};qs.push(open);segStart=Math.max(bodyTop,L.top-4);open.text+=t+'\n';continue}
      if(open)open.text+=t+'\n';
    }
    if(open)close(bodyBot);
  }
  if(!qs.length)throw Error('NOSTRUCT');
  return{qs,segs,pages,style};
}

/* ───────────────────────── render + cut ───────────────────────── */
async function cutQuestions(an,onP){
  const bySeg=new Map();an.segs.forEach(s=>{(bySeg.get(s.pg)||bySeg.set(s.pg,[]).get(s.pg)).push(s)});
  const pieces=new Map();let done=0;const total=bySeg.size||1;
  for(const[pi,list]of[...bySeg.entries()].sort((a,b)=>a[0]-b[0])){
    const pg=an.pages[pi],S=clamp(2600/pg.W,1.8,3),vp=pg.page.getViewport({scale:S}),cv=document.createElement('canvas');
    cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);
    const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
    await pg.page.render({canvasContext:ctx,viewport:vp}).promise;
    for(const s of list){
      const x=Math.max(0,Math.floor(s.x0*S)),y=Math.max(0,Math.floor(s.y0*S)),w=Math.min(cv.width-x,Math.ceil((s.x1-s.x0)*S)),hgt=Math.min(cv.height-y,Math.ceil((s.y1-s.y0)*S));
      if(w<10||hgt<8)continue;
      const c=document.createElement('canvas');c.width=w;c.height=hgt;c.getContext('2d').drawImage(cv,x,y,w,hgt,0,0,w,hgt);
      (pieces.get(s.q.id)||pieces.set(s.q.id,[]).get(s.q.id)).push({c,S});
    }
    cv.width=cv.height=0;onP&&onP(0.5*(++done/total));await new Promise(r=>setTimeout(r));
  }
  const out=new Map();let si=0;
  for(const q of an.qs){
    onP&&onP(0.5+0.5*(si++/an.qs.length));await new Promise(r=>setTimeout(r));
    const ps=pieces.get(q.id);if(!ps||!ps.length){out.set(q.id,null);continue}
    const W=Math.max(...ps.map(p=>p.c.width)),H=ps.reduce((a,p)=>a+p.c.height,0),c=document.createElement('canvas');c.width=W;c.height=H;
    const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,W,H);let y=0;for(const p of ps){g.drawImage(p.c,0,y);y+=p.c.height}
    const t=trim(c);const blob=dataToBlob(t.toDataURL('image/png'));
    out.set(q.id,{blob,w:t.width,h:t.height,S:ps[0].S});
  }
  return out;
}
function dataToBlob(u){const b=atob(u.slice(u.indexOf(',')+1)),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:'image/png'})}
function trim(c){
  const g=c.getContext('2d',{willReadFrequently:true}),W=c.width,H=c.height,d=g.getImageData(0,0,W,H).data;
  let x0=W,x1=0,y0=H,y1=0;
  for(let y=0;y<H;y++){for(let x=0;x<W;x++){const i=(y*W+x)*4;if(d[i]<240||d[i+1]<240||d[i+2]<240){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}}
  if(x1<x0||y1<y0){return c}
  const p=14,X=Math.max(0,x0-p),Y=Math.max(0,y0-p),w=Math.min(W,x1+p)-X,hh=Math.min(H,y1+p)-Y,o=document.createElement('canvas');o.width=w;o.height=hh;
  const og=o.getContext('2d');og.fillStyle='#fff';og.fillRect(0,0,w,hh);og.drawImage(c,X,Y,w,hh,0,0,w,hh);return o;
}

/* ───────────────────────── answer key ───────────────────────── */
const ANS='(?:[A-Da-d](?:\\s*[,&]\\s*[A-Da-d]|[A-Da-d]{1,3})*|[1-4](?:\\s*,\\s*[1-4])+|[-+]?\\d+(?:\\.\\d+)?|[Bb]onus|[Dd]ropped?|[Gg]race)';
const PAIR=new RegExp('(?:^|[\\s|,;(])(?:Q(?:uestion)?\\.?\\s*)?(\\d{1,3})\\s*[.):\\-–—→=|]*\\s*\\(?\\s*('+ANS+')\\s*\\)?(?=$|[\\s|,;.)])','g');
const ANS_TOK=new RegExp('^\\(?'+ANS+'\\)?$');
function normAns(raw){
  const t=raw.trim();
  if(/^(bonus|drop|grace)/i.test(t))return{bonus:true};
  if(/^[A-Da-d](?:[\s,&]*[A-Da-d])*$/.test(t)){const set=[...new Set(t.toUpperCase().replace(/[^A-D]/g,'').split('').map(c=>c.charCodeAt(0)-64))].sort();return{opts:set,raw:t}}
  if(/^[1-4](\s*,\s*[1-4])+$/.test(t))return{opts:[...new Set(t.split(',').map(x=>+x.trim()))].sort(),raw:t};
  return{num:t.replace(/^\+/,''),raw:t};
}
// a new group starts when the numbering goes back (1 after 20, say)
const groupsOf=list=>{const out=[];let cur=[],prev=0;for(const p of list){if(p.n<=prev&&cur.length){out.push(cur);cur=[]}cur.push(p);prev=p.n}if(cur.length)out.push(cur);return out};
const KEY_SUBJ_RE=/^\s*(PHYSICS|CHEMISTRY|MATHEMATICS|MATHS)\s*$/i;
function tagGroups(groups,rowSubj){
  // rowSubj: parallel array, rowSubj[i] = subject in force at row i (or null)
  return groups.map(g=>({subject:g.subj||null,rows:g.rows||g}));
}
async function readKey(pdf,onP){
  const pages=await readPages(pdf,onP),rows=[];let chars=0;
  for(const pg of pages)for(const L of groupLines(pg.items)){rows.push(L.text);chars+=L.text.length}
  if(chars<20)throw Error('SCAN_KEY');
  const subjAt=new Array(rows.length).fill(null);
  {let cur=null;for(let i=0;i<rows.length;i++){const m=rows[i].match(KEY_SUBJ_RE);if(m){const w=m[1].toUpperCase();cur=w.startsWith('MATH')?'Mathematics':w[0]+w.slice(1).toLowerCase()}subjAt[i]=cur}}
  // 1. row tables: "Q. 1 2 3 …" then (maybe a SECTION-* label line) "A. A D B …"
  const tab=[];
  for(let i=0;i<rows.length;i++){
    const q=rows[i].match(/^\s*Q\.?\s+((?:\d{1,3}\s+)*\d{1,3})\s*$/i);
    if(!q)continue;
    let j=i+1,a=null;
    while(j<rows.length&&j<=i+3){const m=rows[j].match(/^\s*A\.?\s+(.+?)\s*$/i);if(m){a=m;break}if(!SECTION_RE.test(rows[j])&&rows[j].trim())break;j++}
    if(!a)continue;
    const ns=q[1].trim().split(/\s+/).map(Number),as=a[1].split(/\s+/);
    if(ns.length<2||ns.length!==as.length)continue;
    const subj=subjAt[i];
    ns.forEach((n,k)=>tab.push({n,a:as[k],subj}));i=j;
  }
  if(tab.length>=5)return groupsOf(tab);
  // 1b. row tables without the "Q." prefix: "1 2 3 4 5" over "A D A A B"
  const tab2=[];
  for(let i=0;i<rows.length-1;i++){
    const q=rows[i].trim(),a=rows[i+1].trim();
    if(!/^\d{1,3}(\s+\d{1,3}){2,}$/.test(q)||!/^(?:[A-Da-d]|\d{1,3})(\s+(?:[A-Da-d]|\d{1,3}))+$/.test(a))continue;
    const ns=q.split(/\s+/).map(Number),as=a.split(/\s+/),subj=subjAt[i];
    if(ns.length!==as.length)continue;
    // a genuine "numbers" row runs consecutively (1 2 3 4 5, or 21 22 23 24 25);
    // this rules out an inline-pairs row like "1 1 6 4 11 4 16 1 21 32" (Q,A,Q,A,…)
    let consec=true;for(let k=1;k<ns.length;k++)if(ns[k]!==ns[k-1]+1){consec=false;break}
    if(!consec)continue;
    ns.forEach((n,k)=>tab2.push({n,a:as[k],subj}));i++;
  }
  if(tab2.length>=5)return groupsOf(tab2);
  // 2. solution style: "1. Ans ( A )" / "2. Ans ( 96 )"
  const sol=[],re=/(\d{1,3})\s*\.\s*Ans\.?\s*\(\s*([^()]{1,14}?)\s*\)/gi;
  for(let i=0;i<rows.length;i++)for(const m of rows[i].matchAll(re))sol.push({n:+m[1],a:m[2].trim(),subj:subjAt[i]});
  if(sol.length>=5)return groupsOf(sol);
  // 3. plain pairs: "1. A", "7) (B)", "Q.5 4"
  const text=rows.join('\n'),pairs=[];
  for(const m of text.matchAll(PAIR)){const n=+m[1];if(n>=1&&n<=300)pairs.push({n,a:m[2]})}
  const groups=[];let cur=null;
  for(const p of pairs){if(!cur||cur.has(p.n)){cur=new Map();groups.push(cur)}cur.set(p.n,p)}
  const mx=Math.max(0,...groups.map(g=>g.size)),keep=groups.filter(g=>g.size>=Math.max(5,mx*0.3));
  return keep.map(g=>[...g.values()].sort((a,b)=>a.n-b.n));
}

/* ───────────────────────── build a test ───────────────────────── */
const PRESETS={
  main:{label:'JEE Main',exam:'JEE Main',dur:180,single:[4,-1],multi:[4,-2,1],num:[4,0]},
  custom:{label:'Custom',exam:'Custom',dur:180,single:[4,-1],multi:[4,-2,1],num:[4,0]}
};
async function buildTest(qFile,kFile,opts,onStage){
  const P=await loadPdf();onStage('read',0);
  const qpdf=await P.getDocument({data:await qFile.arrayBuffer()}).promise;
  const pages=await readPages(qpdf,p=>onStage('read',p));
  const chars=pages.reduce((a,p)=>a+p.items.reduce((s,i)=>s+i.s.length,0),0);
  if(chars<40*Math.max(1,pages.length)*0.25)throw Error('SCAN_Q');
  onStage('find',0.2);
  const an=analyse(pages);
  onStage('find',1);
  let kgroups=[];
  if(kFile){const kpdf=await P.getDocument({data:await kFile.arrayBuffer()}).promise;onStage('key',0);kgroups=await readKey(kpdf,p=>onStage('key',p));onStage('key',1)}
  else onStage('key',1);
  onStage('cut',0);const imgs=await cutQuestions(an,p=>onStage('cut',p));onStage('cut',1);
  onStage('check',0.5);
  const qG=[];an.qs.forEach(q=>{(qG[q.group]||(qG[q.group]=[])).push(q)});
  const qgroups=qG.filter(Boolean),kFlat=kgroups.flat(),warnings=[],keyFor=new Map();
  const mode=(arr=>{const c={};arr.forEach(x=>{if(x)c[x]=(c[x]||0)+1});let best=null;for(const k in c)if(!best||c[k]>c[best])best=k;return best})
  const qSubj=qgroups.map(g=>mode(g.map(q=>q.section)));
  const kSubj=kgroups.map(g=>mode(g.map(p=>p.subj)));
  const haveSubj=qSubj.some(Boolean)&&kSubj.some(Boolean);
  if(!kFile)warnings.push('No answer key uploaded. Enter the answers in the next step.');
  else if(!kFlat.length)warnings.push('Could not read any answers from the key PDF.');
  else if(haveSubj&&qSubj.every(Boolean)&&kSubj.every(Boolean)){
    // align per subject, in order, when both sides tag every block with a subject
    const bySubjQ=new Map(),bySubjK=new Map();
    qgroups.forEach((g,gi)=>{(bySubjQ.get(qSubj[gi])||bySubjQ.set(qSubj[gi],[]).get(qSubj[gi])).push(gi)});
    kgroups.forEach((g,gi)=>{(bySubjK.get(kSubj[gi])||bySubjK.set(kSubj[gi],[]).get(kSubj[gi])).push(gi)});
    let mismatch=false;
    for(const [subj,qis] of bySubjQ){
      const kis=bySubjK.get(subj)||[];
      if(kis.length!==qis.length)mismatch=true;
      qis.forEach((qi,idx)=>{const ki=kis[idx];if(ki==null)return;const km=new Map(kgroups[ki].map(p=>[p.n,p]));qgroups[qi].forEach(q=>{if(km.has(q.n))keyFor.set(q.id,km.get(q.n))})});
    }
    if(mismatch)warnings.push('Some subjects had a different number of key blocks than question blocks; matched by question number within each subject, check the answers.');
  }else if(qgroups.length===kgroups.length){
    qgroups.forEach((g,gi)=>{const km=new Map(kgroups[gi].map(p=>[p.n,p]));g.forEach(q=>{if(km.has(q.n))keyFor.set(q.id,km.get(q.n))})});
  }else{
    const km=new Map();kFlat.forEach(p=>{if(!km.has(p.n))km.set(p.n,p)});
    an.qs.forEach(q=>{if(km.has(q.n))keyFor.set(q.id,km.get(q.n))});
    warnings.push(`The key has ${kgroups.length} blocks and the paper ${qgroups.length}; matched by question number, check the answers.`);
  }
  const sections=[],secIndex=new Map();
  const questions=an.qs.map(q=>{
    const kp=keyFor.get(q.id),k=kp?normAns(kp.a):null,hasOpt=!!detectOptions(q.text,q.hint!=='num');
    const name=q.section||(qgroups.length===3?['Physics','Chemistry','Mathematics'][q.group]:qgroups.length>1?'Section '+(q.group+1):'Questions');
    if(!secIndex.has(name)){secIndex.set(name,sections.length);sections.push({name})}
    const o={id:q.id,n:q.n,sec:secIndex.get(name),secName:name,labels:'A',flag:[],img:imgs.get(q.id),type:'single',key:null,bonus:false};
    // the section header decides the type; the options in the text must agree
    let base=q.hint==='num'?'num':hasOpt?(q.hint==='multi'?'multi':'single'):(q.hint==='single'||q.hint==='multi'?null:'num');
    if(q.hint==='num'&&hasOpt)o.flag.push('Options found in a numerical section');
    if(base===null){o.flag.push('No options found under a choice section');base='single'}
    o.type=base;
    if(q.gap)o.flag.push(`Numbering skipped before Q${q.n}, check`);
    if(!o.img)o.flag.push('Could not cut this question');
    else if(o.img.h<45)o.flag.push('Cut looks very short');
    if(!kFile){/* answers are typed in the review step */}
    else if(!k)o.flag.push('No answer found in key');
    else if(k.bonus)o.bonus=true;
    else if(k.opts){
      if(base==='num')o.flag.push('Key has option letters but the section is numerical');
      o.type=k.opts.length>1?'multi':'single';o.key=k.opts;
    }else if(base!=='num'&&hasOpt&&/^[1-4]$/.test(k.num)){o.type='single';o.key=[+k.num]}
    else{o.type='num';o.key=k.num;if(base!=='num')o.flag.push('Key is a number but the question has options')}
    return o;
  });
  const per={};questions.forEach(q=>{per[q.sec]=(per[q.sec]||0)+1});
  const checks=[{t:'ok',m:`${questions.length} questions found in ${sections.length} section${sections.length>1?'s':''}: ${sections.map((s,i)=>`${s.name} (${per[i]||0})`).join(', ')}`}];
  const nNum=questions.filter(q=>q.type==='num').length;
  checks.push({t:'ok',m:`${questions.length-nNum} choice and ${nNum} numerical questions detected`});
  if(!kFile)checks.push({t:'warn',m:'No answer key uploaded. Enter the answers in the next step before saving.'});
  else{const matched=questions.filter(q=>q.key!=null||q.bonus).length;checks.push({t:matched===questions.length?'ok':'bad',m:`Answer key matched for ${matched} of ${questions.length} questions`})}
  warnings.forEach(w=>checks.push({t:'warn',m:w}));
  const flagged=questions.filter(q=>q.flag.length).length;
  checks.push({t:flagged?'warn':'ok',m:flagged?`${flagged} question${flagged>1?'s':''} need a quick look (highlighted below)`:'Every question was cut cleanly and has a valid key'});
  onStage('check',1);
  return{questions,sections,scheme:'A',checks,kCount:kFlat.length};
}

/* ───────────────────────── storage ───────────────────────── */
let _db=null;
function db(){
  return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('jee-cbt-v2',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('tests',{keyPath:'id'});d.createObjectStore('attempts',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
}
const store={
  async op(s,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(s,mode),o=fn(t.objectStore(s));t.oncomplete=()=>res(o&&o.result);t.onerror=()=>rej(t.error)})},
  put(s,v){return this.op(s,'readwrite',o=>o.put(v))},get(s,k){return this.op(s,'readonly',o=>o.get(k))},all(s){return this.op(s,'readonly',o=>o.getAll())},del(s,k){return this.op(s,'readwrite',o=>o.delete(k))}
};

/* ───────────────────────── scoring ───────────────────────── */
function markOf(q,cfg){return q.type==='num'?cfg.num:q.type==='multi'?cfg.multi:cfg.single}
function scoreQ(q,a,cfg){
  const m=markOf(q,cfg),pos=m[0];
  if(q.bonus)return{s:a&&a.v!=null&&a.v.length!==0?pos:pos,st:'bonus'};
  if(!a||a.v==null||(Array.isArray(a.v)&&!a.v.length)||a.v==='')return{s:0,st:'skip'};
  if(q.type==='num'){const x=parseFloat(a.v),k=parseFloat(q.key);return Math.abs(x-k)<=0.011?{s:pos,st:'ok'}:{s:m[1],st:'bad'}}
  const sel=[...a.v].sort(),key=[...q.key].sort();
  if(sel.length===key.length&&sel.every((v,i)=>v===key[i]))return{s:pos,st:'ok'};
  if(q.type==='multi'){if(sel.every(v=>key.includes(v)))return{s:(m[2]||1)*sel.length,st:'part'};return{s:m[1],st:'bad'}}
  return{s:m[1],st:'bad'};
}
function evaluate(test,att){
  const per=test.sections.map(s=>({name:s.name,score:0,max:0,ok:0,bad:0,skip:0}));let total=0,max=0;const rows=[];
  for(const q of test.questions){
    const r=scoreQ(q,att.answers[q.id],test.cfg),sc=per[q.sec];
    sc.score+=r.s;sc.max+=markOf(q,test.cfg)[0];total+=r.s;max+=markOf(q,test.cfg)[0];
    if(r.st==='ok'||r.st==='bonus')sc.ok++;else if(r.st==='part')sc.ok++;else if(r.st==='bad')sc.bad++;else sc.skip++;
    rows.push({q,r,a:att.answers[q.id]});
  }
  return{per,total,max,rows};
}
const fmtKey=(q,test)=>q.bonus?'Bonus':q.type==='num'?String(q.key):q.key.map(i=>optLabel(i,test.scheme)).join(', ');
const optLabel=(i,sch)=>sch==='A'?String.fromCharCode(64+i):String(i);
const fmtAns=(q,a,test)=>!a||a.v==null||a.v===''||(Array.isArray(a.v)&&!a.v.length)?'—':q.type==='num'?a.v:[...a.v].sort().map(i=>optLabel(i,test.scheme)).join(', ');
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),hh=Math.floor(s/3600);return(hh?String(hh).padStart(2,'0')+':':'')+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};

/* ───────────────────────── proctoring ───────────────────────── */
const Proctor={
  on:false,
  start(root,o){
    this.o=o;this.on=true;this.last={};this.root=root;
    const v=(type,count=true)=>{if(!this.on)return;const now=Date.now();if(this.last[type]&&now-this.last[type]<1500)return;this.last[type]=now;o.violation(type,count)};
    this.v=v;
    this.fs=()=>{if(!document.fullscreenElement&&this.on){v('fullscreen-exit');o.needFs()}};
    this.vis=()=>{if(document.hidden)v('tab-hidden')};
    this.blur=()=>{setTimeout(()=>{if(this.on&&!document.hasFocus()&&!document.hidden&&Date.now()-(this.last['tab-hidden']||0)>1200)v('window-blur')},350)};
    this.key=e=>{
      const k=e.key,c=e.ctrlKey||e.metaKey,a=e.altKey;
      const dev=k==='F12'||(c&&e.shiftKey&&/^[ijcIJC]$/.test(k))||(c&&/^[uU]$/.test(k));
      const blocked=dev||k==='F5'||k==='F11'||(c&&/^[rpsdfgohnwtuk]$/i.test(k))||(c&&k==='Tab')||(a&&(k==='ArrowLeft'||k==='ArrowRight'||k==='Tab'||k==='F4'))||k==='Escape'||k==='ContextMenu'||k==='PrintScreen'||(c&&/^F\d+$/.test(k))||k==='Meta'||k==='OS';
      if(k==='PrintScreen'){v('screenshot-key');try{navigator.clipboard.writeText(' ')}catch{}}
      if(dev)v('devtools-shortcut');
      if(blocked){e.preventDefault();e.stopPropagation();return false}
    };
    this.noop=e=>{if(e.target&&e.target.closest&&e.target.closest('input,textarea'))return;e.preventDefault()};
    this.nomenu=e=>{e.preventDefault()};
    this.before=e=>{if(!this.on)return;e.preventDefault();e.returnValue='';return''};
    this.pop=()=>{history.pushState({cbt:1},'',location.href)};
    document.addEventListener('fullscreenchange',this.fs);document.addEventListener('visibilitychange',this.vis);addEventListener('blur',this.blur);
    addEventListener('keydown',this.key,true);addEventListener('keyup',e=>{if(e.key==='PrintScreen'){try{navigator.clipboard.writeText(' ')}catch{}}},true);
    ['copy','cut','paste','dragstart','selectstart'].forEach(t=>document.addEventListener(t,this.noop,true));
    document.addEventListener('contextmenu',this.nomenu,true);addEventListener('beforeunload',this.before);
    history.pushState({cbt:1},'',location.href);addEventListener('popstate',this.pop);
    this.keyLock();
  },
  keyLock(){try{navigator.keyboard&&navigator.keyboard.lock&&navigator.keyboard.lock(['Escape','Tab','F5','F11','F12','KeyW','KeyT','KeyN','KeyR','AltLeft','AltRight','MetaLeft','MetaRight','ControlLeft','ControlRight'])}catch{}},
  stop(){
    if(!this.on)return;this.on=false;
    document.removeEventListener('fullscreenchange',this.fs);document.removeEventListener('visibilitychange',this.vis);removeEventListener('blur',this.blur);
    removeEventListener('keydown',this.key,true);['copy','cut','paste','dragstart','selectstart'].forEach(t=>document.removeEventListener(t,this.noop,true));
    document.removeEventListener('contextmenu',this.nomenu,true);removeEventListener('beforeunload',this.before);removeEventListener('popstate',this.pop);
    try{navigator.keyboard&&navigator.keyboard.unlock&&navigator.keyboard.unlock()}catch{}
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  }
};

/* ───────────────────────── runner ───────────────────────── */
const VIOL_TXT={'fullscreen-exit':'Left full-screen','tab-hidden':'Switched tab / window','window-blur':'Clicked outside the test','devtools-shortcut':'Developer-tools shortcut','screenshot-key':'Screenshot key','page-reloaded':'Page reloaded'};
let RUN=null;
async function runTest(test,resumeAtt){
  if(RUN)return;
  if(!(await gate('start')))return;
  const strict=test.cfg.strict;
  if(strict&&!document.documentElement.requestFullscreen){toastMsg('This browser cannot do full-screen. Use Chrome or Edge on a laptop or desktop.');return}
  if(strict&&window.screen&&window.screen.isExtended){toastMsg('A second monitor is connected. Unplug it to start a proctored test.');return}
  const urls=new Map();const url=q=>{if(!urls.has(q.id))urls.set(q.id,URL.createObjectURL(q.img.blob));return urls.get(q.id)};
  const att=resumeAtt||{id:uid(),testId:test.id,testName:test.name,startedAt:0,answers:{},violations:[],terminated:false,cur:0,zoom:1};
  const el=document.createElement('div');el.className='cb2-run';el.id='cb2Run';document.body.append(el);
  RUN={el,att,test};
  const secQs=si=>test.questions.filter(q=>q.sec===si);
  const instr=()=>new Promise(res=>{
    const dur=test.cfg.durationMin;
    el.innerHTML=`<div class="cb2-over" style="position:absolute"><div class="box"><h2>${h(test.name)}</h2><p>${test.questions.length} questions · ${dur} minutes · ${test.sections.map(s=>h(s.name)).join(' / ')}</p>
    <ul><li>The test runs in <b>full-screen</b>${strict?' and is proctored':' (practice mode, not proctored)'}.</li>
    ${strict?`<li>Leaving full-screen, switching tab or window, or opening developer tools counts as a violation. After <b>${test.cfg.maxViolations}</b> violations the test is submitted automatically.</li><li>Right-click, copy/paste, reload and most shortcuts are disabled. Keep to one screen.</li>`:''}
    <li>The timer keeps running even if you are interrupted. Answers save as you go.</li>
    <li>Marking: single correct ${test.cfg.single[0]>0?'+':''}${test.cfg.single[0]} / ${test.cfg.single[1]} · numerical ${test.cfg.num[0]>0?'+':''}${test.cfg.num[0]} / ${test.cfg.num[1]}${test.questions.some(q=>q.type==='multi')?` · multiple correct +${test.cfg.multi[0]} / ${test.cfg.multi[1]} with partial marks`:''}.</li></ul>
    ${resumeAtt?'<p style="color:#ffb547">Resuming a test in progress. The clock never stopped.</p>':''}
    <div style="display:flex;gap:10px;justify-content:center"><button class="cb2-b" id="cb2Cancel">Cancel</button><button class="cb2-b sub" id="cb2Begin">I am ready · Begin</button></div></div></div>`;
    $('#cb2Cancel',el).onclick=()=>res(false);
    $('#cb2Begin',el).onclick=async()=>{
      if(strict){try{await el.requestFullscreen({navigationUI:'hide'})}catch(e){toastMsg('Full-screen was blocked. Allow it and try again.');return}}
      res(true)};
  });
  const ok=await instr();
  if(!ok){el.remove();RUN=null;urls.forEach(u=>URL.revokeObjectURL(u));return}
  if(!att.startedAt){att.startedAt=Date.now();att.endAt=att.startedAt+test.cfg.durationMin*60000}
  const persist=()=>{try{localStorage.setItem('cb2-att-'+test.id,JSON.stringify(att))}catch{}};persist();
  const A=q=>att.answers[q.id]||(att.answers[q.id]={v:null,marked:false,visited:false,ms:0});
  let curQ=test.questions[clamp(att.cur||0,0,test.questions.length-1)],qStart=Date.now(),sec=curQ.sec,over=null,done=false;
  const bannerTimer={t:null};
  const banner=m=>{$('.cb2-banner')?.remove();const b=document.createElement('div');b.className='cb2-banner';b.textContent=m;el.append(b);clearTimeout(bannerTimer.t);bannerTimer.t=setTimeout(()=>b.remove(),4500)};
  const status=q=>{const a=att.answers[q.id];if(!a||!a.visited)return'';const has=a.v!=null&&a.v!==''&&!(Array.isArray(a.v)&&!a.v.length);return a.marked?(has?'am':'mrk'):has?'ans':'vis'};
  const flush=()=>{const a=A(curQ);a.ms+=Date.now()-qStart;qStart=Date.now()};
  const go=q=>{flush();curQ=q;sec=q.sec;A(q).visited=true;att.cur=q.id;qStart=Date.now();persist();draw()};
  const nextOf=q=>{const i=test.questions.indexOf(q);return test.questions[Math.min(test.questions.length-1,i+1)]};
  const prevOf=q=>{const i=test.questions.indexOf(q);return test.questions[Math.max(0,i-1)]};
  const numLimitHit=q=>{const L=test.cfg.numLimit;if(!L||q.type!=='num')return false;const a=A(q);if(a.v)return false;return secQs(q.sec).filter(x=>x.type==='num'&&A(x).v).length>=L};
  const setAns=(q,v)=>{
    const a=A(q);if(v&&numLimitHit(q)){banner(`Only ${test.cfg.numLimit} numerical questions per subject can be attempted. Clear another one first.`);return false}
    a.v=v;persist();return true};
  function draw(){
    if(done)return;const q=curQ,a=A(q);a.visited=true;
    const secs=test.sections,qs=secQs(sec),idx=test.questions.indexOf(q),lab=test.scheme;
    const cnt=Object.fromEntries(['','vis','ans','mrk','am'].map(k=>[k,0]));test.questions.forEach(x=>cnt[status(x)]++);
    el.innerHTML=`<div class="cb2-top"><b>${h(test.name)}</b><span class="sp"></span><span class="cb2-viol ${att.violations.length?'hot':''}" id="cb2V">${strict?`Violations ${att.violations.length}/${test.cfg.maxViolations}`:'Practice'}</span><span class="cb2-time" id="cb2T">--:--</span></div>
    <div class="cb2-tabs">${secs.map((s,i)=>`<button class="cb2-tab ${i===sec?'on':''}" data-s="${i}">${h(s.name)}</button>`).join('')}</div>
    <div class="cb2-body"><div class="cb2-main"><div class="cb2-qh"><b>Question ${idx+1}</b><span class="tag">${q.type==='num'?'NUMERICAL':q.type==='multi'?'ONE OR MORE CORRECT':'SINGLE CORRECT'}</span>
      <span class="zoom"><button data-z="-">−</button><button data-z="+">+</button></span><span class="mk">+${markOf(q,test.cfg)[0]} / ${markOf(q,test.cfg)[1]}</span></div>
      <div class="cb2-img" id="cb2Img"><img id="cb2I" alt="Question ${idx+1}" draggable="false"></div>
      <div class="cb2-ans" id="cb2A"></div>
      <div class="cb2-foot"><button class="cb2-b" data-a="back">« Back</button><button class="cb2-b mark" data-a="mark">Mark for Review &amp; Next</button><button class="cb2-b" data-a="clear">Clear Response</button><span class="sp"></span><button class="cb2-b pri" data-a="save">Save &amp; Next</button><button class="cb2-b sub" data-a="submit">Submit Test</button></div></div>
    <div class="cb2-side"><div class="cb2-leg"><span><i style="background:#dfe5ee"></i>${cnt['']} Not visited</span><span><i style="background:#e5484d"></i>${cnt.vis} Not answered</span><span><i style="background:#1fa463"></i>${cnt.ans} Answered</span><span><i style="background:#7a49c6;border-radius:50%"></i>${cnt.mrk} Review</span><span style="grid-column:1/3"><i style="background:#7a49c6;border-radius:50%;box-shadow:inset -5px -5px 0 #2fe58b"></i>${cnt.am} Answered &amp; marked (counted)</span></div>
      <div class="cb2-pal">${qs.map(x=>`<button class="cb2-n ${status(x)} ${x===q?'cur':''}" data-q="${x.id}">${test.questions.indexOf(x)+1}</button>`).join('')}</div></div></div>`;
    const img=$('#cb2I',el);img.src=url(q);const z=att.zoom||1;img.style.width=Math.round(q.img.w/q.img.S*1.9*z)+'px';
    // answer area
    const A_=$('#cb2A',el);
    if(q.type==='num'){
      A_.innerHTML=`<div class="cb2-numwrap"><div><div style="font-size:12px;font-weight:700;margin-bottom:6px;color:#2b3a56">Your answer</div><input class="cb2-numin" id="cb2N" inputmode="decimal" autocomplete="off" value="${h(a.v||'')}"></div>
      <div class="cb2-pad">${['7','8','9','⌫','4','5','6','.','1','2','3','−','0','C'].map(k=>`<button data-k="${k}" ${k==='0'?'style="grid-column:span 3"':''}>${k}</button>`).join('')}</div></div>`;
      const inp=$('#cb2N',el);inp.oninput=()=>{const t=inp.value.replace(/[^0-9.\-]/g,'');inp.value=t;if(!setAns(q,t))inp.value=''};
      inp.onkeydown=e=>{if(!/^[0-9.\-]$|^Backspace$|^Delete$|^Arrow(Left|Right)$|^Home$|^End$/.test(e.key))e.preventDefault()};
      $$('[data-k]',A_).forEach(b=>b.onclick=()=>{const k=b.dataset.k;let t=inp.value;t=k==='⌫'?t.slice(0,-1):k==='C'?'':k==='−'?(t.startsWith('-')?t.slice(1):'-'+t):(k==='.'&&t.includes('.')?t:t+k);inp.value=t;if(!setAns(q,t))inp.value='';else drawPal()});
      inp.addEventListener('input',drawPal);
    }else{
      const multi=q.type==='multi';
      A_.innerHTML=`<span style="font-weight:700;color:#2b3a56">${multi?'Select all that apply':'Select one'}:</span>${[1,2,3,4].map(i=>`<button class="cb2-opt ${(a.v||[]).includes(i)?'on':''}" data-o="${i}">${optLabel(i,lab)}</button>`).join('')}`;
      $$('[data-o]',A_).forEach(b=>b.onclick=()=>{const i=+b.dataset.o;let v=[...(a.v||[])];
        if(multi)v=v.includes(i)?v.filter(x=>x!==i):[...v,i].sort();else v=v[0]===i?[]:[i];
        setAns(q,v.length?v:null);draw()});
    }
  }
  function drawPal(){const p=$('.cb2-pal',el);if(!p)return;$$('.cb2-n',p).forEach(b=>{const x=test.questions.find(y=>y.id==b.dataset.q);b.className='cb2-n '+status(x)+(x===curQ?' cur':'')})}
  el.addEventListener('click',e=>{
    if(done)return;const b=e.target.closest('[data-s],[data-q],[data-a],[data-z]');if(!b)return;
    if(b.dataset.s!=null){const first=secQs(+b.dataset.s)[0];if(first)go(first)}
    else if(b.dataset.q!=null)go(test.questions.find(x=>x.id==b.dataset.q));
    else if(b.dataset.z){att.zoom=clamp((att.zoom||1)+(b.dataset.z==='+'?.15:-.15),.5,2.4);draw()}
    else{
      const q=curQ,a=A(q),act=b.dataset.a;
      if(act==='save'){a.marked=false;go(nextOf(q))}
      else if(act==='mark'){a.marked=true;go(nextOf(q))}
      else if(act==='clear'){a.v=null;persist();draw()}
      else if(act==='back')go(prevOf(q));
      else if(act==='submit')confirmSubmit();
    }
  });
  function confirmSubmit(){
    flush();const rows=test.sections.map((s,i)=>{const qs=secQs(i);let an=0,na=0,mr=0,nv=0;qs.forEach(q=>{const st=status(q);if(st==='ans'||st==='am')an++;else if(st==='vis'||st==='mrk')na++;else nv++;if(st==='mrk'||st==='am')mr++});return`<tr><td>${h(s.name)}</td><td>${qs.length}</td><td>${an}</td><td>${na}</td><td>${mr}</td><td>${nv}</td></tr>`}).join('');
    const m=document.createElement('div');m.className='cb2-modal';m.innerHTML=`<div><h3 style="margin:0">Submit test?</h3><table><tr><th>Section</th><th>Total</th><th>Answered</th><th>Not answered</th><th>Marked</th><th>Not visited</th></tr>${rows}</table><p style="margin:0 0 14px;color:#4b5a77">You cannot change answers after submitting.</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="cb2-b" id="cb2No">Go back</button><button class="cb2-b sub" id="cb2Yes">Yes, submit</button></div></div>`;
    el.append(m);$('#cb2No',m).onclick=()=>m.remove();$('#cb2Yes',m).onclick=()=>{m.remove();finish(false)};
  }
  async function finish(auto){
    if(done)return;done=true;flush();clearInterval(tick);Proctor.stop();
    att.submittedAt=Date.now();att.auto=!!auto;att.terminated=att.terminated||false;
    const ev=evaluate(test,att);att.total=ev.total;att.max=ev.max;att.per=ev.per;
    await store.put('attempts',att);try{localStorage.removeItem('cb2-att-'+test.id)}catch{}
    el.remove();RUN=null;urls.forEach(u=>URL.revokeObjectURL(u));
    saveToApp(test,att,ev);S.view='result';S.attId=att.id;S.testId=test.id;try{render()}catch{view()}
  }
  // proctor
  if(strict){
    Proctor.start(el,{
      violation:(type)=>{if(done)return;att.violations.push({t:Date.now(),type});persist();const n=att.violations.length,max=test.cfg.maxViolations;
        const hv=$('#cb2V',el);if(hv){hv.textContent=`Violations ${n}/${max}`;hv.classList.add('hot')}
        if(n>=max){att.terminated=true;banner('Violation limit reached. Submitting your test.');setTimeout(()=>finish(true),1200)}
        else banner(`Warning ${n}/${max}: ${VIOL_TXT[type]||type}. At ${max} the test is submitted automatically.`)},
      needFs:()=>{if(over||done)return;over=document.createElement('div');over.className='cb2-over';over.innerHTML=`<div class="box"><h2>Full-screen required</h2><p>You left full-screen. This was recorded. The timer is still running.</p><button class="cb2-b sub" id="cb2Back" style="justify-self:center">Return to the test</button></div>`;el.append(over);
        $('#cb2Back',over).onclick=async()=>{try{await el.requestFullscreen({navigationUI:'hide'});over.remove();over=null;Proctor.keyLock()}catch{toastMsg('Press the button again to enter full-screen.')}}}
    });
    if(resumeAtt){att.violations.push({t:Date.now(),type:'page-reloaded'});persist()}
  }
  document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement&&over){over.remove();over=null}});
  const tick=setInterval(()=>{const left=att.endAt-Date.now(),t=$('#cb2T',el);if(t){t.textContent=mmss(left);t.classList.toggle('low',left<600000)}if(left<=0){banner('Time is up. Submitting.');finish(true)}},500);
  draw();
}

/* ───────────────────────── saving into the main app ───────────────────────── */
function saveToApp(test,att,ev){
  try{
    if(att.savedToApp||typeof data==='undefined')return;
    const pick=n=>ev.per.find(p=>p.name===n),P=pick('Physics'),C=pick('Chemistry'),M=pick('Mathematics'),d=new Date(att.submittedAt);
    const date=typeof localDateKey==='function'?localDateKey(d):d.toISOString().slice(0,10),id=uid();
    const rec={id,Date:date,Exam:test.cfg.exam==='JEE Advanced'?'JEE Advanced':'JEE Main','Test name':test.name,
      'Physics score':P?String(P.score):'','Physics max':P?String(P.max):'','Chemistry score':C?String(C.score):'','Chemistry max':C?String(C.max):'',
      'Mathematics score':M?String(M.score):'','Mathematics max':M?String(M.max):'','Total score':String(ev.total),'Total max':String(ev.max),
      'Duration (min)':String(Math.max(1,Math.round(((att.submittedAt-att.startedAt))/60000))),Notes:`CBT test · ${att.violations.length} proctor violation(s)`};
    data.records.mocks.unshift(rec);att.savedToApp=id;save();store.put('attempts',att);toastMsg('Score saved to Mock Test Analytics');
  }catch(e){console.warn(e)}
}
function addMistakes(test,att,ev){
  try{
    const mockId=att.savedToApp,label=test.name,date=typeof localDateKey==='function'?localDateKey(new Date()):new Date().toISOString().slice(0,10);let n=0;
    for(const r of ev.rows){if(r.r.st!=='bad'&&r.r.st!=='skip')continue;
      data.records.mistakes.unshift({id:uid(),Date:date,'Mock test':mockId||'','Mock test label':label,Subject:r.q.secName,Chapter:'','Mistake type':r.r.st==='skip'?'Time Management':'','Question / source':`${label} · ${r.q.secName} Q${test.questions.indexOf(r.q)+1}`,'What went wrong':`${r.r.st==='skip'?'Not attempted':'Marked '+fmtAns(r.q,r.a,test)}; correct answer ${fmtKey(r.q,test)}`,'Correct approach':'','Resolved?':'No'});n++}
    save();toastMsg(`${n} mistake${n===1?'':'s'} added to the Mistake Register`);
  }catch(e){toastMsg('Could not add mistakes: '+e.message)}
}

/* ───────────────────────── page UI ───────────────────────── */
const S={view:'home',stage:null,files:{q:null,k:null},prep:null,attId:null,testId:null,busy:false};
window.CBT2={buildTest,readKey,parse:{PAIR,normAns},store,evaluate,S,runTest};
window.cbtBuilder=()=>`<div id="cb2Root"></div>`;
window.initCbtPage=()=>{view()};
const STEPS=[['read','Reading the question paper'],['find','Locating every question'],['key','Reading the answer key'],['cut','Cutting questions into images'],['check','Cross-checking paper against key']];
function errMsg(e){
  const m=e.message||String(e);
  if(m==='SCAN_Q')return'This question paper has no text layer (it looks like a scan or photo). Automatic cutting needs a PDF with selectable text. Run it through OCR (for example, upload it to Google Drive and open it as a Google Doc, or use Adobe “Recognize Text”) and try again.';
  if(m==='SCAN_KEY')return'The answer key PDF has no text layer (it looks like a scan). Please use a text-based key PDF.';
  if(m==='NOSTRUCT')return'I could not find numbered questions (1, 2, 3 …) in this PDF. Check that you chose the question paper and not the key or solutions.';
  return m;
}
async function view(){
  const root=$('#cb2Root');if(!root)return;
  const hd=(t,sub,act='')=>`<div class="heading"><div><div class="eyebrow">Computer based test</div><h1>${t}</h1><p>${sub}</p></div>${act?`<div class="actions">${act}</div>`:''}</div>`;
  if(S.view==='result')return resultView(root,hd);
  if(S.view==='review')return reviewView(root,hd);
  if(S.view==='prep')return prepView(root,hd);
  const tests=(await store.all('tests')).sort((a,b)=>b.createdAt-a.createdAt),atts=await store.all('attempts');
  root.innerHTML=hd('CBT Builder','Upload a question paper and its answer key. Get a full, proctored exam in under a minute.')+
  `<section class="panel"><div class="panel-head"><div><h2>New test</h2><p class="sub">Papers must be text PDFs (not scans). The answer key is optional.</p></div></div>
  <div class="cb2-two"><label class="cb2-drop ${S.files.q?'ok':''}" data-d="q"><input type="file" accept="application/pdf,.pdf" data-f="q"><b>${S.files.q?h(S.files.q.name):'Question paper PDF'}</b><small>${S.files.q?'Ready. Click to replace':'Drop here or click to choose'}</small></label>
  <label class="cb2-drop ${S.files.k?'ok':''}" data-d="k"><input type="file" accept="application/pdf,.pdf" data-f="k"><b>${S.files.k?h(S.files.k.name):'Answer key PDF (optional)'}</b><small>${S.files.k?'Ready. Click to replace':'Drop here or click to choose'}</small></label></div>
  <div class="form-grid" style="margin-top:16px"><div class="field wide"><label>Test name</label><input id="cb2Name" placeholder="e.g. JEE Main 2025 · 22 Jan Shift 1" value="${h(S.name||'')}"></div>
  <div class="field"><label>Pattern</label><select id="cb2Preset"><option value="main">JEE Main (+4 / −1, numerical +4 / 0)</option><option value="custom">Custom marking</option></select></div>
  <div class="field"><label>Duration (minutes)</label><input id="cb2Dur" type="number" min="5" max="400" value="180"></div></div>
  <details style="margin-top:12px"><summary class="muted" style="cursor:pointer;font-size:12px">Marking and proctoring settings</summary>
  <div class="form-grid" style="margin-top:12px"><div class="field"><label>Single correct: + / −</label><div style="display:flex;gap:6px"><input id="cb2S1" type="number" value="4"><input id="cb2S2" type="number" value="-1"></div></div>
  <div class="field"><label>Numerical: + / −</label><div style="display:flex;gap:6px"><input id="cb2N1" type="number" value="4"><input id="cb2N2" type="number" value="0"></div></div>
  <div class="field"><label>Multiple correct: full / wrong / per-option partial</label><div style="display:flex;gap:6px"><input id="cb2M1" type="number" value="4"><input id="cb2M2" type="number" value="-2"><input id="cb2M3" type="number" value="1"></div></div>
  <div class="field"><label>Attempt only N numericals per subject (0 = all)</label><input id="cb2NL" type="number" min="0" value="0"></div>
  <div class="field"><label>Auto-submit after N violations</label><input id="cb2MV" type="number" min="1" max="20" value="3"></div>
  <div class="field"><label>Proctoring</label><select id="cb2Strict"><option value="1">Strict (full-screen lock)</option><option value="0">Practice (no lock)</option></select></div></div></details>
  <div class="modal-actions"><button class="btn primary" id="cb2Build" ${S.files.q?'':'disabled style="opacity:.4"'}>Build test ▸</button></div>
  <div id="cb2Prog"></div></section>
  <section class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>Your tests</h2><p class="sub">Stored privately in this browser.</p></div></div><div class="cb2-lib">${tests.length?tests.map(t=>{const a=atts.filter(x=>x.testId===t.id&&x.submittedAt).sort((x,y)=>y.submittedAt-x.submittedAt),inProg=localStorage.getItem('cb2-att-'+t.id);
    return `<div class="cb2-test"><div><h3>${h(t.name)}</h3><small>${t.questions.length} questions · ${t.cfg.durationMin} min · ${t.sections.map(s=>h(s.name)).join(' / ')} · ${new Date(t.createdAt).toLocaleDateString()}</small>
    ${a.length?`<div class="cb2-att">${a.slice(0,6).map(x=>`<button data-r="${x.id}">${x.total}/${x.max} · ${new Date(x.submittedAt).toLocaleDateString()}</button>`).join('')}</div>`:''}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-start="${t.id}">${inProg?'Resume':'Start'}</button><button class="btn" data-del="${t.id}">Delete</button></div></div>`}).join(''):'<div class="empty">No tests yet. Upload a paper and key above.</div>'}</div></section>`;
  // bind
  $$('[data-f]',root).forEach(inp=>inp.onchange=()=>{const f=inp.files[0];if(!f)return;S.files[inp.dataset.f]=f;if(inp.dataset.f==='q'&&!S.name)S.name=f.name.replace(/\.pdf$/i,'').replace(/[_-]+/g,' ');S.name=$('#cb2Name',root)?.value||S.name;view()});
  $$('.cb2-drop',root).forEach(d=>{d.ondragover=e=>{e.preventDefault();d.classList.add('over')};d.ondragleave=()=>d.classList.remove('over');d.ondrop=e=>{e.preventDefault();d.classList.remove('over');const f=e.dataTransfer.files[0];if(f){S.files[d.dataset.d]=f;if(d.dataset.d==='q'&&!S.name)S.name=f.name.replace(/\.pdf$/i,'').replace(/[_-]+/g,' ');view()}}});
  $('#cb2Preset',root).onchange=e=>{const p=PRESETS[e.target.value];$('#cb2Dur',root).value=p.dur};
  $('#cb2Build',root).onclick=startBuild;
  $$('[data-start]',root).forEach(b=>b.onclick=async()=>{const t=await store.get('tests',b.dataset.start);let att=null;try{att=JSON.parse(localStorage.getItem('cb2-att-'+t.id)||'null')}catch{}
    if(att&&att.endAt<Date.now()){att=null;localStorage.removeItem('cb2-att-'+t.id)}runTest(t,att)});
  $$('[data-del]',root).forEach(b=>b.onclick=async()=>{if(!confirm('Delete this test and its attempts?'))return;const atts2=(await store.all('attempts')).filter(a=>a.testId===b.dataset.del);for(const a of atts2)await store.del('attempts',a.id);await store.del('tests',b.dataset.del);view()});
  $$('[data-r]',root).forEach(b=>b.onclick=()=>{S.view='result';S.attId=b.dataset.r;view()});
}
async function startBuild(){
  const root=$('#cb2Root');if(S.busy)return;if(!(await gate('build')))return;
  S.busy=true;S.name=$('#cb2Name').value.trim()||'Untitled test';
  const pre=$('#cb2Preset').value,num=id=>+$('#'+id).value;
  S.cfg={exam:PRESETS[pre].exam,durationMin:clamp(num('cb2Dur')||180,5,400),single:[num('cb2S1'),num('cb2S2')],num:[num('cb2N1'),num('cb2N2')],multi:[num('cb2M1'),num('cb2M2'),num('cb2M3')],numLimit:num('cb2NL')||0,maxViolations:clamp(num('cb2MV')||3,1,20),strict:$('#cb2Strict').value==='1'};
  const prog=$('#cb2Prog');$('#cb2Build').disabled=true;
  const state={};const paint=()=>{prog.innerHTML=`<div class="cb2-steps">${STEPS.map(([k,l])=>{const p=state[k]||0;return`<div class="cb2-step ${p>=1?'done':p>0?'on':''}"><i></i>${l}</div>`}).join('')}</div><div class="cb2-bar"><i style="width:${Math.round(Object.values(state).reduce((a,b)=>a+b,0)/STEPS.length*100)}%"></i></div>`};
  paint();
  try{
    const prep=await buildTest(S.files.q,S.files.k,S.cfg,(k,p)=>{state[k]=Math.max(state[k]||0,p||0.01);paint()});
    S.prep=prep;S.view='prep';S.busy=false;view();
  }catch(e){S.busy=false;console.error(e);prog.innerHTML=`<div class="notice" style="border-color:#ff5c8a66;color:#ffb3c4">${h(errMsg(e))}</div>`;$('#cb2Build').disabled=false}
}
function prepView(root,hd){
  const p=S.prep;const bad=p.checks.some(c=>c.t==='bad'),flagged=p.questions.filter(q=>q.flag.length);
  const urls=p.questions.map(q=>q.img?URL.createObjectURL(q.img.blob):'');
  root.innerHTML=hd('Check &amp; save','Everything below was detected automatically. Fix anything highlighted, then save.',`<button class="btn" id="cb2Back">‹ Start over</button>`)+
  `<section class="panel"><div class="cb2-checks">${p.checks.map(c=>`<div class="cb2-chk ${c.t}"><span>${h(c.m)}</span></div>`).join('')}</div>
  <div class="modal-actions" style="justify-content:flex-start"><button class="btn primary" id="cb2Save">${bad?'Save anyway':'Save test'} ▸</button><button class="btn" id="cb2SaveGo">Save &amp; start now</button></div></section>
  <section class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>All questions</h2><p class="sub">${flagged.length?'Flagged ones first. ':''}Edit the key or type if anything is wrong. Click an image to enlarge.</p></div></div><div class="cb2-qgrid">${[...flagged,...p.questions.filter(q=>!q.flag.length)].map(q=>{const i=p.questions.indexOf(q);return`<div class="cb2-qc ${q.flag.length?'flag':''}" data-i="${i}"><div class="r"><span>${h(q.secName)} · Q${q.n}</span><span style="margin-left:auto;color:#ffb547">${h(q.flag[0]||'')}</span></div>${urls[i]?`<img src="${urls[i]}" alt="">`:''}
    <div class="r"><select data-t="${i}"><option value="single" ${q.type==='single'?'selected':''}>Single</option><option value="multi" ${q.type==='multi'?'selected':''}>Multi</option><option value="num" ${q.type==='num'?'selected':''}>Numerical</option></select><input data-k="${i}" placeholder="Answer" value="${h(q.bonus?'Bonus':q.key==null?'':q.type==='num'?q.key:q.key.map(x=>optLabel(x,p.scheme)).join(','))}"></div></div>`}).join('')}</div></section>`;
  $('#cb2Back',root).onclick=()=>{S.view='home';S.prep=null;urls.forEach(u=>u&&URL.revokeObjectURL(u));view()};
  $$('.cb2-qc img',root).forEach(im=>im.onclick=()=>{const m=document.createElement('div');m.className='cb2-modal';m.innerHTML=`<div style="max-width:96vw;max-height:92vh;overflow:auto;width:auto"><img src="${im.src}" style="max-width:100%"></div>`;m.onclick=()=>m.remove();document.body.append(m)});
  const apply=()=>{$$('[data-t]',root).forEach(s=>{p.questions[+s.dataset.t].type=s.value});
    $$('[data-k]',root).forEach(inp=>{const q=p.questions[+inp.dataset.k],v=inp.value.trim();if(!v){q.key=null;q.bonus=false;return}
      if(/^bonus$/i.test(v)){q.bonus=true;return}q.bonus=false;
      if(q.type==='num')q.key=v;else{const set=[...new Set(v.toUpperCase().split(/[\s,&]+/).filter(Boolean).map(x=>/^[A-D]$/.test(x)?x.charCodeAt(0)-64:/^[1-4]$/.test(x)?+x:null))].filter(Boolean).sort();q.key=set.length?set:null;if(set.length>1&&q.type==='single')q.type='multi'}})};
  const save=async go=>{apply();const miss=p.questions.filter(q=>!q.bonus&&q.key==null).length;if(miss&&!confirm(`${miss} question(s) have no answer key and will score 0 for everyone. Save anyway?`))return;
    const test={id:uid(),name:S.name,createdAt:Date.now(),cfg:S.cfg,scheme:p.scheme,sections:p.sections,questions:p.questions.map(({id,n,sec,secName,labels,type,key,bonus,img})=>({id,n,sec,secName,labels,type,key,bonus,img}))};
    await store.put('tests',test);S.prep=null;S.files={q:null,k:null};S.name='';S.view='home';urls.forEach(u=>u&&URL.revokeObjectURL(u));toastMsg('Test saved');await view();if(go)runTest(test,null)};
  $('#cb2Save',root).onclick=()=>save(false);$('#cb2SaveGo',root).onclick=()=>save(true);
}
async function resultView(root,hd){
  const att=await store.get('attempts',S.attId);if(!att){S.view='home';return view()}
  const test=await store.get('tests',att.testId);if(!test){S.view='home';return view()}
  const ev=evaluate(test,att),urls=new Map(),u=q=>{if(!urls.has(q.id))urls.set(q.id,URL.createObjectURL(q.img.blob));return urls.get(q.id)};
  const cnt={ok:0,bad:0,skip:0};ev.rows.forEach(r=>{if(r.r.st==='ok'||r.r.st==='part'||r.r.st==='bonus')cnt.ok++;else if(r.r.st==='bad')cnt.bad++;else cnt.skip++});
  const viol=att.violations||[];let filter=S.rf||'all';
  const draw=()=>{
    const rows=ev.rows.filter(r=>filter==='all'||(filter==='bad'&&r.r.st==='bad')||(filter==='skip'&&r.r.st==='skip')||(filter==='ok'&&(r.r.st==='ok'||r.r.st==='part'||r.r.st==='bonus')));
    $('#cb2Rv').innerHTML=rows.map(r=>{const q=r.q,c=r.r.st==='ok'||r.r.st==='bonus'?'#1fa463':r.r.st==='part'?'#ffb547':r.r.st==='bad'?'#e5484d':'#6f7b94',i=test.questions.indexOf(q);
      return`<div class="cb2-rq" style="--c:${c}"><div class="m"><span>${h(q.secName)} · Q${i+1}</span><span>Yours: ${h(fmtAns(q,r.a,test))}</span><span style="color:#b6ff5c">Correct: ${h(fmtKey(q,test))}</span><span>${r.r.s>0?'+':''}${r.r.s}</span><span>${Math.round((r.a?.ms||0)/1000)}s</span></div><img src="${u(q)}" alt=""></div>`}).join('')||'<div class="empty">Nothing here.</div>';
    $$('[data-rf]',root).forEach(b=>b.classList.toggle('primary',b.dataset.rf===filter));
  };
  root.innerHTML=hd(h(test.name),`Submitted ${new Date(att.submittedAt).toLocaleString()} · ${att.terminated?'auto-submitted after violations':att.auto?'auto-submitted when time ended':'submitted by you'}`,`<button class="btn" id="cb2Home">‹ All tests</button><button class="btn" id="cb2Mist">Add wrong answers to Mistake Register</button><button class="btn primary" id="cb2Again">Retake</button>`)+
  `<div class="cb2-res"><div class="k"><b>${ev.total}<small style="font-size:14px;color:#8795b0"> / ${ev.max}</small></b><span>Score</span></div><div class="k"><b style="color:#b6ff5c">${cnt.ok}</b><span>Correct</span></div><div class="k"><b style="color:#ff5c8a">${cnt.bad}</b><span>Wrong</span></div><div class="k"><b>${cnt.skip}</b><span>Skipped</span></div></div>
  <section class="panel"><div class="panel-head"><div><h2>By section</h2></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Section</th><th>Score</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr></thead><tbody>${ev.per.map(s=>`<tr><td>${h(s.name)}</td><td><b>${s.score}</b> / ${s.max}</td><td>${s.ok}</td><td>${s.bad}</td><td>${s.skip}</td></tr>`).join('')}</tbody></table></div>
  ${viol.length?`<div class="notice" style="margin-top:14px">Proctor log: ${viol.map(v=>`${h(VIOL_TXT[v.type]||v.type)} at ${new Date(v.t).toLocaleTimeString()}`).join(' · ')}</div>`:'<div class="notice" style="margin-top:14px">No proctor violations recorded.</div>'}</section>
  <section class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>Review</h2><p class="sub">Every question with your answer, the key and the time spent.</p></div><div class="range-pills">${['all','bad','skip','ok'].map(f=>`<button class="btn" data-rf="${f}">${{all:'All',bad:'Wrong',skip:'Skipped',ok:'Correct'}[f]}</button>`).join('')}</div></div><div class="cb2-rv" id="cb2Rv"></div></section>`;
  draw();
  $$('[data-rf]',root).forEach(b=>b.onclick=()=>{filter=S.rf=b.dataset.rf;draw()});
  $('#cb2Home').onclick=()=>{S.view='home';urls.forEach(x=>URL.revokeObjectURL(x));view()};
  $('#cb2Mist').onclick=()=>addMistakes(test,att,ev);
  $('#cb2Again').onclick=()=>runTest(test,null);
}
function reviewView(root,hd){S.view='home';view()}
})();
