// The focal point and movement are art-directed in the coordinate system of each photograph.
const treatments={
 'tide-line':['water',.66,.68,.34,.12,1.55],'tea-rows':['breeze',.77,.69,.36,.25,.9],'shutter-light':['slats',.7,.41,.26,.35,.34],
 'lagoon-caustics':['water',.72,.58,.35,.19,.68],'lotus-leaves':['breeze',.78,.72,.22,.16,.76],'mirror-flash':['glint',.66,.23,.26,.20,1.4],
 'mountain-shadow':['mist',.64,.29,.40,.18,.17],'stacked-ridges':['mist',.67,.39,.42,.21,.32],'cloud-window':['mist',.71,.27,.33,.19,.41],
 'canal-reflection':['water',.79,.68,.31,.18,.52],'paddy-lines':['rake',.72,.58,.29,.18,.48],'painted-fish':['trace',.19,.48,.20,.36,.44],
 'brick-shadow':['slats',.71,.54,.28,.29,.22],'sal-canopy':['dapple',.47,.25,.43,.35,.94],'salt-air':['water',.19,.57,.37,.09,.86],
 'arcade-lanterns':['glint',.48,.47,.4,.18,.83],'mustard-breeze':['breeze',.79,.56,.26,.15,1.25],'waterfall-spray':['spray',.71,.36,.12,.28,1.7],
 'jasmine-strands':['breeze',.27,.28,.22,.29,.61],'river-silhouettes':['water',.36,.78,.43,.22,.69],'rain-on-glass':['rain',.53,.30,.48,.4,1.46],
 'woven-bands':['trace',.28,.63,.26,.19,.68],'brass-lamplight':['glint',.17,.76,.25,.13,1.21],'dhol-beat':['dapple',.17,.51,.21,.36,1.65],
 'athangudi-tiles':['rake',.52,.81,.43,.15,.75],'pool-arches':['water',.72,.78,.36,.20,1.03],'palace-reflection':['water',.72,.69,.43,.16,.78],
 'ghat-lights':['glint',.69,.55,.4,.17,.57],'alpana-lines':['trace',.51,.85,.41,.12,.37],
 'cedar-light':['dapple',.23,.31,.34,.35,.56],'chinar-lake':['water',.74,.66,.28,.18,.69],'temple-bell':['glint',.47,.77,.15,.15,.75],
 'pink-arch':['rake',.33,.37,.25,.35,.57],'desert-wind':['spray',.77,.82,.38,.12,.34],'antarpat':['trace',.48,.53,.21,.25,.24]
};
export function makeAtmosphere(container,story){
 const cue=treatments[story.motif];if(!cue)return null;
 const [kind,cx,cy,wx,wy,speed]=cue,cv=document.createElement('canvas');cv.className='fallback-camera';cv.style.objectFit='fill';const ctx=cv.getContext('2d',{alpha:true});if(!ctx)return null;
 const image=container.querySelector('.landscape-frame');const seed=[...story.motif].reduce((a,c)=>(a*29+c.charCodeAt(0))>>>0,1);
 container.querySelector('.landscape-frame').after(cv);let last=-1,lastP=-1;
 return {draw(p,t,px,py){
  if(!image.naturalWidth||last>=0&&t-last<.037&&Math.abs(p-lastP)<.001)return;last=t;lastP=p;
  const dpr=Math.min(2,devicePixelRatio||1);const w=Math.round(Math.min(container.clientWidth*dpr,2304)),h=Math.round(w*container.clientHeight/Math.max(1,container.clientWidth));if(!w||!h)return;
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const dw=image.naturalWidth*scale,dh=image.naturalHeight*scale;
  const x=(w-dw)*.5,y=(h-dh)*.5;
  ctx.globalAlpha=1;ctx.clearRect(0,0,w,h);
  const ax=x+dw*cx,ay=y+dh*cy,rx=dw*wx,ry=dh*wy,clock=t*speed;
  if(ax+rx<0||ax-rx>w||ay+ry<0||ay-ry>h)return;
  ctx.save();ctx.beginPath();ctx.ellipse(ax,ay,rx,ry,0,0,Math.PI*2);ctx.clip();
  if(kind==='water'||kind==='breeze'){
   const step=Math.max(2,Math.round(h/160));const lo=Math.max(0,Math.floor(ay-ry)),hi=Math.min(h,ay+ry);
   for(let row=lo;row<hi;row+=step){
    const a=(row-ay)/ry,edge=Math.max(0,1-a*a),offset=Math.sin(row*(kind==='water'?.102:.024)+clock+Math.sin(row*.021+clock*.37))*edge*(kind==='water'?1.9:1.05);
    const sy=(row-y)/scale,sh=Math.min(step/scale,image.naturalHeight-sy);
    if(sy<0||sh<=0)continue;ctx.globalAlpha=Math.min(.94,edge*1.7);ctx.drawImage(image,0,sy,image.naturalWidth,sh,x+offset,row,dw,step+.6);
   }
  }else if(kind==='glint'||kind==='dapple'||kind==='mist'){
   const count=kind==='mist'?3:kind==='glint'?12:10;ctx.globalCompositeOperation='screen';
   for(let i=0;i<count;i++){const a=seed*.0001+i*2.4;const nx=ax+rx*.82*Math.sin(a+clock*(kind==='mist'?.10:.022));const ny=ay+ry*.68*Math.cos(i*3.1+seed*.005+clock*.08);
    const r=Math.max(1,kind==='mist'?rx*.55:kind==='dapple'?rx*.13:Math.min(7,rx*.018));const g=ctx.createRadialGradient(nx,ny,0,nx,ny,r);
    g.addColorStop(0,kind==='mist'?'rgba(203,208,211,.065)':kind==='dapple'?'rgba(255,227,155,.13)':'rgba(255,208,129,'+(.27+.22*Math.sin(clock*2.4+i))+')');
    g.addColorStop(1,'rgba(245,219,174,0)');ctx.fillStyle=g;ctx.fillRect(nx-r,ny-r,r*2,r*2);}
  }else if(kind==='spray'||kind==='rain'){
   ctx.strokeStyle=kind==='rain'?'rgba(225,239,242,.23)':'rgba(253,231,198,.22)';ctx.lineWidth=1;
   for(let i=0;i<30;i++){const a=(i*.618+seed*.00001)%1,b=(i*.384+clock*(kind==='rain'?.55:.14))%1;const nx=ax+(a-.5)*2*rx+Math.sin(b*6)*rx*.06,ny=ay+(b-.5)*2*ry;ctx.beginPath();ctx.moveTo(nx,ny);ctx.lineTo(nx+(kind==='rain'?-2:1),ny+(kind==='rain'?9:1.5));ctx.stroke();}
  }else{
   const nx=ax+(p-.5)*rx+Math.sin(clock*.22)*rx*.30;const g=ctx.createLinearGradient(nx-rx,ay,nx+rx,ay+ry*.4);
   for(const [at,opacity] of [[0,0],[.34,.012],[.5,.065],[.66,.012],[1,0]])g.addColorStop(at,'rgba(255,228,172,'+opacity+')');
   ctx.fillStyle=g;ctx.fillRect(ax-rx,ay-ry,rx*2,ry*2);
   if(kind==='slats'){ctx.globalAlpha=.16;ctx.fillStyle='#3f322d';for(let i=-2;i<3;i++)ctx.fillRect(nx+i*rx*.22,ay-ry,Math.max(1,rx*.026),ry*2);}
  }ctx.restore();
 },destroy(){cv.remove();}};
}
