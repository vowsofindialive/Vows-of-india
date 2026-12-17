import {$,api} from './ui.js';
export function setupSlots(planner,onsite){
 const select=$('slots'),zone=$('timezone'),date=$('meet-day'),time=$('meet-time'),panel=$('meet-panel');
 let times=[],loaded=false;
 const stamp=(iso,tz)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:tz}).formatToParts(new Date(iso)).map(p=>[p.type,p.value]));
 function choose(){
  if(select.value){
   const p=stamp(select.value,zone.value);
   date.value=[p.year,p.month,p.day].join('-');time.value=p.hour+':'+p.minute;
  }else{date.value='';time.value=''}
  $('custom-time').hidden=!!select.value;planner.update()
 }
 function render(){
  const prev=select.value;
  const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone.value,weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
  select.replaceChildren(new Option('Suggest another time',''),...times.map(t=>new Option(fmt.format(new Date(t)),t)));
  select.value=times.includes(prev)&&onsite()?prev:'';
  $('slots-label').hidden=!times.length||!onsite();
  if(prev)choose()
 }
 async function refresh(){
  try{times=(await api('times')).times;loaded=true}catch{times=[]}
  render()
 }
 select.onchange=choose;zone.addEventListener('input',render);zone.addEventListener('change',render);
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)refresh()});
 for(const k of ['route-toggle','method'])$(k).addEventListener(k==='method'?'change':'click',render);
 if(panel.open)refresh();
 return refresh
}
