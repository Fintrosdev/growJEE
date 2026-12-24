// Starfield + cursor spotlight + magnetic buttons + card tilt — ported from the web app's m3d.js
(function(){
  const cv=document.getElementById('bg'),ctx=cv.getContext('2d');let W,H,dpr;
  const M={mx:0,my:0,px:0,py:0,warp:1,base:1,boost:0};window.M3D=M;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const newStar=far=>({x:(Math.random()-.5)*2.4,y:(Math.random()-.5)*2.4,z:far?Math.random():1,c:Math.random()});
  const S=Array.from({length:260},()=>newStar(true));
  function size(){dpr=Math.min(2,devicePixelRatio||1);W=cv.width=innerWidth*dpr;H=cv.height=innerHeight*dpr}
  addEventListener('resize',size);size();
  addEventListener('mousemove',e=>{M.mx=e.clientX/innerWidth-.5;M.my=e.clientY/innerHeight-.5;
    const s=document.getElementById('spot').style;s.setProperty('--sx',e.clientX+'px');s.setProperty('--sy',e.clientY+'px')});
  let last=performance.now();
  function frame(t){
    const dt=Math.min(.05,(t-last)/1000);last=t;
    M.boost*=Math.pow(.18,dt);M.warp+=((M.base+M.boost)-M.warp)*Math.min(1,dt*4);
    ctx.clearRect(0,0,W,H);
    M.px+=(M.mx*-26*dpr-M.px)*Math.min(1,dt*3);M.py+=(M.my*-18*dpr-M.py)*Math.min(1,dt*3);
    const cx=W/2+M.px,cy=H*.46+M.py,f=Math.max(W,H)*.5,w=M.warp,dz=reduced?0:.028*w*dt;
    ctx.lineCap='round';
    for(const s of S){
      s.z-=dz;if(s.z<=.02){Object.assign(s,newStar(false));s.z=1}
      const z2=Math.min(1.3,s.z+dz*(1+w*1.6)),x1=cx+s.x/s.z*f*.5,y1=cy+s.y/s.z*f*.5,x2=cx+s.x/z2*f*.5,y2=cy+s.y/z2*f*.5;
      if(x1<-50||x1>W+50||y1<-50||y1>H+50){s.z=0;continue}
      const a=Math.pow(1-s.z,1.3)*.95,col=s.c<.72?'207,224,255':s.c<.93?'77,242,228':'255,207,112';
      ctx.strokeStyle=`rgba(${col},${a})`;ctx.lineWidth=(.5+(1-s.z)*1.7)*dpr;
      ctx.beginPath();ctx.moveTo(x2,y2);ctx.lineTo(x1+.01,y1+.01);ctx.stroke();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // magnetic buttons
  document.addEventListener('mousemove',e=>{
    const b=e.target.closest&&e.target.closest('.btn');if(!b)return;
    const r=b.getBoundingClientRect();b.style.setProperty('--bx',((e.clientX-r.left-r.width/2)*.12)+'px');b.style.setProperty('--by',((e.clientY-r.top-r.height/2)*.18)+'px')});
  document.addEventListener('mouseout',e=>{const b=e.target.closest&&e.target.closest('.btn');if(b){b.style.setProperty('--bx','0px');b.style.setProperty('--by','0px')}});
  // card tilt
  document.addEventListener('mousemove',e=>{
    const c=e.target.closest&&e.target.closest('.card:not(.deck)');
    document.querySelectorAll('.card.tilt').forEach(x=>{if(x!==c){x.classList.remove('tilt');x.style.transform=''}});
    if(!c)return;const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
    c.classList.add('tilt');c.style.transform=`perspective(900px) rotateY(${px*5}deg) rotateX(${-py*4}deg)`});
})();
