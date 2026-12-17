import {el,btn,field,link,panel,close,read,save,$,api} from './ui.js';
import {getStory,places} from './places.js';
import {decisions,planLines} from './decisions.js';
import {lookText,theme,ornament} from './design.js';
import {styles} from './settings.js';
import {track} from './metrics.js';
import {frameFocus,usePhoto} from './images.js';
const picture=story=>{const img=new Image();img.alt=story.setting+' wedding concept';img.className='vbanner';usePhoto(img,story.photo,'650px');frameFocus(img,story.photo);return img};
async function exportImage(story,w,h,names,subtitle,note,month,look={}){
 const canvas=el('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d'),img=new Image();img.src='/assets/hires/photos/'+story.photo+'.webp';
 await Promise.all([img.decode(),document.fonts.ready]);const scale=Math.max(w/img.width,h/img.height);
 const t=theme(look);ctx.filter=t.filter;
 ctx.drawImage(img,(w-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);
 ctx.filter='none';
 if(t.palette>=0){ctx.fillStyle=t.colours[1]+'35';ctx.fillRect(0,0,w,h)}
 const frame=el('canvas');ornament(frame,look);ctx.drawImage(frame,0,0,w,w*frame.height/frame.width);
 const g=ctx.createLinearGradient(0,h*.25,0,h);g.addColorStop(0,'rgba(23,5,9,0)');g.addColorStop(.68,'rgba(35,9,16,.72)');g.addColorStop(1,'#230910');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 ctx.strokeStyle='#edcd91';ctx.lineWidth=2;ctx.strokeRect(36,36,w-72,h-72);
 ctx.textAlign='center';const line=(s,y,size,font='DM',color='#fff5e5')=>{ctx.fillStyle=color;ctx.font=(font==='Cormorant'?'italic ':'')+size+'px '+font;ctx.fillText(s,w/2,h*y,w*.87)};
 line('V O W S   O F   I N D I A',.52,27,'DM','#eed1a5');line(names||'Our wedding in India',.64,116,'Cormorant');line(story.setting,.703,36);line([subtitle,month].filter(Boolean).join('   ·   '),.762,29);
 line(note||'Imagine us here.',.857,56,'Cormorant');line('Wedding inspiration  ·  Illustrative setting',.925,22,'DM','#eed1a5');
 const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.95));if(!blob)throw Error();
 const url=URL.createObjectURL(blob),a=link('',url);a.download='Vows-'+story.city+'-'+w+'x'+h+'.jpg';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);track('wedding_card_created');track('wedding_card_downloaded')
}
export function share({planner}){
 const slug=$('brief-region').value,key=$('brief-setting').value,story=getStory(slug,key),box=panel('Share with my partner');
 box.dataset.clarityMask='true';box.append(picture(story),el('h3',story.city+', together'),el('p','Choose what your partner can see. Your contact details and private planning notes stay out of the link.'));
 const [editLabel,editNames]=field('Names on the card',null,planner.names());editNames.maxLength=93;editNames.placeholder='Alex & Jamie';box.append(editLabel);
 const settings=el('div','','vfields'),result=el('div','','vmatch');box.append(settings);
 function tick(label,enabled=true){const l=el('label','','tick'),c=el('input');c.type='checkbox';c.checked=enabled;l.append(c,label);settings.append(l);return c}
 const names=tick('Include names',true),date=tick('Wedding month',false),prefs=tick('Style and moment choices'),[l,n]=field('A message for your partner (optional)',null,'');n.maxLength=90;n.placeholder='Imagine us here.';box.append(l);
 const [duration,days]=field('Anyone with this link can view it for',['1 day','7 days','30 days'],'7 days');box.append(duration);
 const payload=()=>({slug,key,names:names.checked?editNames.value.trim():'',month:date.checked?$('month').value:'',look:prefs.checked?read('look'):{},choices:prefs.checked?[...decisions]:[],note:n.value.trim(),days:parseInt(days.value)});
 const manage=el('div','','vmatch');
 const remember=()=>read('links',[]).filter(x=>x.until>Date.now());
 function render(){
 manage.replaceChildren();const items=remember();if(!items.length){manage.hidden=true;return}manage.hidden=false;
 manage.append(el('h4','Your active links'));
 for(const item of items)manage.append(btn('Revoke '+item.city+' · '+item.id.slice(0,6)+' · expires '+new Date(item.until).toLocaleDateString(),async e=>{
 try{await api('share/'+item.id,{token:item.token},'DELETE');save('links',remember().filter(i=>i.id!==item.id));result.replaceChildren(el('p','Link revoked.'));render()}catch{e.target.textContent='Could not revoke. Retry'}
 }))
 }
 function display(url){
 const input=el('input');input.readOnly=true;input.setAttribute('aria-label','Partner link');input.value=url;
 const row=el('div','','vactions'),status=el('small');result.replaceChildren(input,row,status);
 row.append(btn('Copy link',async()=>{try{await navigator.clipboard.writeText(url);status.textContent='Link copied.'}catch{input.select();status.textContent='Select Copy on your device.'}}));
 if(navigator.share)row.append(btn('Share',async()=>{try{await navigator.share({title:'Imagine us here',url});track('wedding_shared')}catch{status.textContent='You can copy the link instead.'}}));
 const wa=link('WhatsApp','https://wa.me/?text='+encodeURIComponent('Imagine us here. '+url));wa.onclick=()=>track('share_whatsapp');wa.target='_blank';wa.rel='noopener noreferrer';
 row.append(wa,link('Email','mailto:?subject=Imagine%20us%20here&body='+encodeURIComponent(url)),btn('Show QR code',async()=>{
 try{const QR=(await import('./qr.js')).default,q=new QR(0,1);q.addData(url);q.make();const count=q.getModuleCount(),c=el('canvas','','qrcode');c.width=c.height=(count+8)*7;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#37131b';for(let i=0;i<count;i++)for(let j=0;j<count;j++)if(q.isDark(i,j))ctx.fillRect((j+4)*7,(i+4)*7,7,7);result.querySelector('canvas')?.remove();result.append(c)}catch{status.textContent='Use the link above.'}
 }));
 }
 const create=btn('Create a partner link',async()=>{
 if(!save('links',remember())){result.textContent='Enable local storage to keep your revoke controls, or download a card below.';return}
 create.disabled=true;result.textContent='Preparing your link…';
 try{const item=await api('share',payload());save('links',[...remember(),{...item,city:story.city}]);track('partner_link_created');render();display(location.origin+'/together/#'+item.id)}
 catch{result.textContent='Link service unavailable. Download a personalised card or share this setting without your personal details.';result.append(link('Open public setting','/#places/'+slug+'/'+key))}
 finally{create.disabled=false}
 },'button wine');
 for(const x of [n,settings,days,editNames])x.addEventListener('input',()=>result.replaceChildren());
 box.append(create,result,el('h4','Download a card'),el('small','Use the options above to choose the details on your card. A downloaded copy can be kept after the link expires.'));
 const downloads=el('div','','vactions'),info=el('small');box.append(downloads,info,manage);render();
 for(const [title,w,h] of [['Story',1080,1920],['Portrait',1080,1350],['Landscape',1920,1080]])downloads.append(btn(title+' '+w+' × '+h,async e=>{
 const p=payload();e.target.disabled=true;info.textContent='Creating your image…';
 try{await exportImage(story,w,h,p.names,[p.look.Celebration,p.look.Palette,...(prefs.checked?planLines():[])].filter(Boolean).join(' · '),p.note,p.month,p.look);info.textContent='Card ready. Check your downloads.'}
 catch{info.textContent='Image unavailable. Please try again.'}finally{e.target.disabled=false}
 }))
}
export async function gift({select,planner,openWedding,moveTo}){
 const id=location.hash.slice(1);const box=panel('A note for you');box.textContent='Opening your invitation…';
 try{
 if(!/^[a-f0-9]{32}$/.test(id))throw Error();
 const data=await api('share/'+id),{slug,key,month,names,note,look,choices}=data;
 if(!places.get(slug)?.some(s=>s.key===key))throw Error();
 track("partner_experience_opened");const story=getStory(slug,key);
 const intro=()=>{decisions.splice(0,3,...(choices.length===3?choices:[-1,-1,-1]));select(slug,key);$('first').value=names.split(' & ')[0]||'';$('partner').value=names.split(' & ')[1]||'';if(month)$('month').value=month;
 save('look',look);$('look-summary').textContent=lookText(look)
 planner.update();window.dispatchEvent(new Event('vows:restyle'));close()};
 const row=el('div','','vactions');box.replaceChildren(picture(story),el('h3','Someone special imagined a wedding with you.'),el('p',[names,story.setting,month].filter(Boolean).join(' · ')),el('h4',note||'Imagine us here.'),el('small',lookText(look)),row);
 row.append(btn('Step into our wedding',()=>{intro();openWedding(slug,key)},'button wine'),btn('I love this setting · Save',()=>{intro();if($('save-place').getAttribute('aria-pressed')!=='true')$('save-place').click();moveTo($('our-day'))}),link('Explore another setting','/#atlas'),btn('Plan this together',()=>{intro();moveTo($('brief'))}));
 box.append(el('small','Your choices stay on this device. No reply is sent automatically.'));
 }catch{box.replaceChildren(el('h3','This invitation is unavailable.'),el('p','The link may have expired or been revoked. Ask for a fresh one, or explore the atlas.'),link('Explore India','/#atlas'))}
}
