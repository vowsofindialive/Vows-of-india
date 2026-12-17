import {briefDetails} from './answers.js';
import {panel,el,btn,field,close,$,read,save} from './ui.js';
import {styles} from './settings.js';
import {getStory} from './places.js';
import {decisions,planLines} from './decisions.js';
import {frameFocus,usePhoto} from './images.js';
import {track} from './metrics.js';
export function lookText(data=read('look')){return Object.keys(styles).filter(k=>styles[k].includes(data[k])).map(k=>data[k]).join(' · ')}
const colours=[['#fff4d5','#b8842b','#dbb054'],['#eea2ac','#812539','#e85371'],['#b4c39b','#ece8d8','#789879'],['#ffb121','#ef644c','#ffa068']];
const lights=['brightness(1.11) saturate(.88)','sepia(.18) saturate(1.2)','brightness(.78) saturate(1.18)','brightness(.50) saturate(.85)'];
export function theme(v){
 const palette=styles.Palette.indexOf(v.Palette),light=styles.Light.indexOf(v.Light);
 return {palette,colours:colours[palette]||['#f7d9af','#bf5b71','#dfa460'],light,filter:lights[light]||'none'}
}
// Seeded botanical border, rendered once for each design. Keep faces and text in the centre clear.
export function ornament(c,v){
 const ctx=c.getContext('2d'),{light,colours:inks}=theme(v),flowers=styles.Flowers.indexOf(v.Flowers);
 c.width=1440;c.height=430;
 let seed=29;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 function leaf(x,y,r,a){
 ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(r*.4,-r*.42,r*.9,-r*.25,r,0);ctx.bezierCurveTo(r*.65,r*.25,r*.22,r*.36,0,0);
 let g=ctx.createLinearGradient(0,-r*.2,0,r*.25);g.addColorStop(0,'#a3a75d');g.addColorStop(.52,'#526438');g.addColorStop(.53,'#344529');g.addColorStop(1,'#71834a');ctx.fillStyle=g;ctx.fill();ctx.restore()
 }
 function bloom(x,y,r,col){
 ctx.save();ctx.translate(x,y);ctx.rotate(rand()*6.28);
 const n=flowers===2?7:flowers===1?14:9,rings=flowers===2?1:flowers===1?4:3;
 for(let j=0;j<rings;j++){
 const rr=r*(1-j*.2);
 for(let i=0;i<n;i++){
 ctx.rotate(6.28/n+rand()*.09);ctx.beginPath();
 ctx.ellipse(rr*.53,0,rr*(.45+rand()*.12),rr*(flowers===1?.23:.31),rand()*.16,0,Math.PI*2);
 const g=ctx.createLinearGradient(0,0,rr,0);
 g.addColorStop(0,'#702d24');g.addColorStop(.65,col);g.addColorStop(1,'#fff3cc');ctx.fillStyle=g;ctx.fill()
 }
 }
 ctx.fillStyle='#edb658';ctx.beginPath();ctx.arc(0,0,r*.15,0,Math.PI*2);ctx.fill();ctx.restore()
 }
 if(light>=2){
 for(let i=0;i<42;i++){
 const x=i*36,y=9+67*Math.abs(Math.sin(x/225)),size=20+rand()*38,g=ctx.createRadialGradient(x,y,0,x,y,size);
 g.addColorStop(0,'#fff9e9');g.addColorStop(.08,'#ffe3a9');g.addColorStop(.13,'#ffc46a88');g.addColorStop(1,'#fe942000');ctx.fillStyle=g;ctx.fillRect(x-size,y-size,size*2,size*2)
 }}
 if(flowers<0&&theme(v).palette<0)return;
 for(let side=0;side<2;side++){
 ctx.save();if(side){ctx.translate(c.width,0);ctx.scale(-1,1)}
 for(let i=0;i<130;i++){
 const t=rand(),x=32+440*t,y=68*(1-t)+rand()*40-38;
 leaf(x,y,25+rand()*60,rand()*3.2)
 }
 for(let i=0;i<7;i++){
 const x=16+i*43,length=(1-i/7)*(190+rand()*156);
 ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,length);ctx.lineWidth=1.4;ctx.strokeStyle='#ddb776';ctx.stroke();
 for(let h=32;h<length;h+=flowers===1?17:14){
 if(flowers===3)leaf(x,h,24+rand()*24,rand()*3.14);
 else if(flowers===2){leaf(x,h,22,rand()*3.14);if(rand()>.5)bloom(x,h,9+rand()*5,inks[i%3])}
 else bloom(x,h,flowers===1?12:6,flowers===1?(i%2?inks[0]:'#ed8c18'):h%75<20?inks[1]:'#fff7dd')
 }}
 if(flowers!==3)for(let i=0;i<64;i++){
 const t=rand();bloom(t*410,rand()*74*(1-t)-6,10+(1-t)*rand()*30,flowers===1&&i%3?'#f39029':inks[i%3])
 }
 ctx.restore()
 }
}
function paint(node,v){
 const t=theme(v);node.style.setProperty('--scene-filter',t.filter);
 node.style.setProperty('--scene-accent',t.colours[0]);node.style.setProperty('--scene-tint',t.palette>=0?t.colours[1]+'42':'transparent');
 node.dataset.light=String(t.light);
 const target=node.querySelector('.floral-layer');if(!target)return;
 const key=[v.Flowers,v.Light,v.Palette].join('|');if(target.dataset.draw===key)return;
 target.dataset.draw=key;target.replaceChildren();
 if(t.light>=2||t.palette>=0||styles.Flowers.includes(v.Flowers)){
 const c=el('canvas');ornament(c,v);target.append(c)
 }
}
export function applyLook(){
 const v=read('look');
 for(const id of ['scene-stage','places'])paint($(id),v);
 $('look-summary').textContent=lookText(v);
 $('sound').dataset.music=v.Music||'';
 $('sound').dispatchEvent(new Event('soundchange'));
 itinerary()
}
export function itinerary(){
 if(!$('itinerary')||!$('brief-region').value)return;
 const story=getStory($('brief-region').value,$('brief-setting').value),v=read('look'),extras=v['Extra moments']||'',picked=planLines();
 const rituals=[...document.querySelectorAll('[name="ritual"]:checked')].map(i=>i.parentElement.textContent.trim());
 const row=(a,b)=>{const line=el('div');line.append(el('strong',a),el('p',b));return line};
 const list=$('itinerary');list.replaceChildren(row('Welcome to '+story.city,story.chapters[0][1]));
 const {format,priority}=briefDetails(),weekend=format==='A full wedding weekend';
 if(weekend)list.prepend(row('Day 1 · Arrivals','Group arrivals by hotel and leave time for check-in before dinner.'));
 if(weekend||extras==='Welcome dinner')list.append(row('Welcome dinner','Keep the first evening informal so guests arriving at different times can join the table.'));
 if(weekend)list.append(row('Day 2 · Wedding day','Keep the morning free for family and allow time for transfers before the ceremony.'));
 else if(format&&format!=='Still exploring')list.append(row(format,format==='An evening together'?'Meet before dusk for portraits and stay together for supper.':'Gather over lunch and leave a quiet hour before the ceremony.'));
 if(rituals.length)list.append(row('Your traditions',rituals.join(' · ')));
 list.append(row(picked[0]||'Your entrance', ['Take the first few steps side by side.','Choose a loved one from each family to walk beside you.','Give the first notes of your entrance song to a musician you love.'][decisions[0]]||'Leave space to greet the people who travelled to be here.'));
 list.append(row([styles.Light.includes(v.Light)?v.Light:'',picked[1]||'The ceremony'].filter(Boolean).join(' · '),story.chapters[1][1]),row(picked[2]||'Your celebration',story.chapters[2][1]));
 if(weekend||/brunch/i.test(extras))list.append(row(weekend?'Day 3 · Farewell brunch':'Farewell brunch','Meet for one last meal before the first group leaves for home.'));
 if(priority)list.append(row(priority,{Photography:'Check the light at ceremony time and plan portraits before guests sit down.',Culture:'Choose a tradition your family can introduce to visiting friends.',Luxury:'Ask which private spaces and dedicated hosts can be reserved.',Privacy:'Confirm exclusive use and agree who can photograph your ceremony.','Guest comfort':'Confirm shade, seating, nearby rooms and a return transfer for early departures.',Affordability:'Ask for separate quotes for essential services and optional extras.',Accessibility:'Check the route from drop-off to seating, accessible rooms and toilets.'}[priority]));
 if(/honeymoon/i.test(extras))list.append(row('Just the two of you','Leave a quiet day after '+story.city+' before your onward trip.'));
}
export function customise({planner}){
 const box=panel('Personalise our day'),grid=el('div','','vfields'),fields={},old=read('look');
 const story=getStory($('brief-region').value,$('brief-setting').value),sample=el('figure','','design-preview'),photo=new Image(),shade=el('div','','floral-layer');
 photo.alt=story.setting+' concept';usePhoto(photo,story.photo,'710px');frameFocus(photo,story.photo);
 sample.append(photo,shade,el('figcaption',story.city));
 box.append(sample,el('p','Preview the floral frame, colour and lighting. Your other choices go into your wedding brief.'),grid);
 for(const [name,list] of Object.entries(styles)){
 const [l,n]=field(name,['Undecided',...list],list.includes(old[name])?old[name]:'Undecided');grid.append(l);fields[name]=n
 }
 const choices=()=>Object.fromEntries(Object.entries(fields).filter(([,n])=>n.selectedIndex>0).map(([k,n])=>[k,n.value]));
 grid.onchange=()=>paint(sample,choices());grid.onchange();
 const buttons=el('div','','vactions sticky-save');
 buttons.append(btn('Save our choices',()=>{save('look',choices());applyLook();planner.update();track('style_saved');close()},'button wine'),btn('Reset preview',()=>{for(const n of Object.values(fields))n.selectedIndex=0;grid.onchange()}));box.append(buttons)
}
