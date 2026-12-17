export async function saveCard({note,choices,names,photo,place,month}){
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=(choices?1208:1152)+(note?68:0);
  const ctx=canvas.getContext('2d');
  const image=new Image();
  image.src=photo;
  await Promise.all([image.decode(),document.fonts.load('italic 84px Cormorant'),document.fonts.load('24px DM')]);
  ctx.fillStyle='#f9f2e4';ctx.fillRect(0,0,1440,canvas.height);
  ctx.strokeStyle='#b38a51';ctx.lineWidth=2;ctx.strokeRect(28,28,1384,canvas.height-56);
  const scale=Math.max(1336/image.naturalWidth,666/image.naturalHeight);
  const width=1336/scale,height=666/scale;
  ctx.drawImage(image,(image.naturalWidth-width)/2,(image.naturalHeight-height)/2,width,height,52,52,1336,666);
  ctx.textAlign='center';ctx.fillStyle='#8d633e';ctx.font='23px DM';ctx.letterSpacing='5px';
  ctx.fillText('VOWS OF INDIA',720,794);ctx.letterSpacing='0px';
  ctx.fillStyle='#672338';
  let fontSize=113;
  do{ctx.font='italic '+fontSize+'px Cormorant, Georgia, serif';fontSize-=2;}
  while(ctx.measureText(names).width>1240&&fontSize>32);
  ctx.fillText(names,720,922,1240);
  ctx.fillStyle='#63473d';ctx.font='32px DM, sans-serif';
  ctx.fillText(place,720,996,1230);
  ctx.font='24px DM, sans-serif';ctx.fillStyle='#906a48';
  const caption=month?new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z')):'Our wedding inspiration';
  if(choices)ctx.fillText(choices,720,1056,1210);
  ctx.fillText(caption,720,choices?1113:1063);
  if(note){
   ctx.fillStyle='#6f2535';ctx.font='italic 39px Cormorant, Georgia, serif';
   ctx.fillText('“'+note+'”',720,canvas.height-88,1240);
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
  if(!blob)throw new Error('Image export failed');
  return URL.createObjectURL(blob);
}
