import {$,api,el,btn,field,link} from '../ui.js';
export function schedule(d){
 const out=el('div','','vactions');if(d.hold)out.append(el('strong','Reserved · Send the Meet link separately'));
 const date=new Date(d.utc||'');
 if(Number.isFinite(date.getTime())){
 const fmt=t=>t.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
 const params=new URLSearchParams({action:'TEMPLATE',text:'Vows of India · Wedding consultation',dates:fmt(date)+'/'+fmt(new Date(+date+30*60000)),details:'Discuss wedding plans, guest travel and budget.',ctz:'Asia/Kolkata'});
 if(d.method==='Email')params.set('add',d.contact);
 const a=link('Prepare Google Calendar invite','https://calendar.google.com/calendar/render?'+params);a.target='_blank';a.rel='noopener noreferrer';
 out.append(a,el('small','30 minutes. Add Google Meet in Calendar and send the invitation. For WhatsApp contacts, share the link separately.'))
 }
 const url=d.method==='Email'?'mailto:'+encodeURIComponent(d.contact)+'?subject=Your%20wedding%20consultation':'https://wa.me/'+d.contact.replace(/\D/g,'');
 out.append(link('Reply by '+d.method,url));return out
}
export async function tools(){
 const parent=$('workspace'),config=el('details'),report=el('details'),settings=el('form'),table=el('div','','activity'),info=el('p');
 config.append(el('summary','Public contact, booking & tracking settings'),el('p','Use public details only. Connect a Google Calendar appointment schedule configured with Google Meet for direct scheduling. Leave optional fields blank to keep them off.'),settings);
 report.append(el('summary','Activity · Last 30 days'),el('p','Counts of consented actions, not unique visitors. Use the lead list to confirm enquiries and calls.'),table);parent.append(report,config);manageTimes(parent);
 try{
 const values=await api('settings'),grid=el('div','','vfields'),form={};
 const labels={email:'Business email',booking:'Google appointment booking URL',instagram:'Instagram profile URL',ga4:'GA4 measurement ID',meta:'Meta Pixel ID',pinterest:'Pinterest Tag ID',clarity:'Clarity project ID',searchConsole:'Search Console HTML tag verification code (content value only)'};
 for(const [k,name] of Object.entries(labels)){
 const [l,n]=field(name,null,values[k]||'',k==='email'?'email':['instagram','booking'].includes(k)?'url':'text');form[k]=n;grid.append(l)
 }
 const help=el('p','For Search Console, select URL prefix, verify the homepage after saving the code, then submit /sitemap.xml. Never enter a login or password here.');
 const save=el('button','Save settings','button wine');settings.append(grid,save,info,help);info.setAttribute('role','status');
 settings.onsubmit=async e=>{
 e.preventDefault();save.disabled=true;
 try{const res=await fetch('/api/owner/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(Object.entries(form).map(([k,n])=>[k,n.value.trim()])))});
 const x=await res.json();info.textContent=x.saved?'Settings saved. Reload the public page to see changes.':x.field?'Please check '+labels[x.field]+'.':'Unable to save.'}catch{info.textContent='Check your connection and retry.'}finally{save.disabled=false}
 }
 }catch{settings.textContent='Settings unavailable. Refresh to retry.'}
 try{
 const {rows}=await api('owner/report');
 if(!rows.length){table.textContent='No opted-in activity yet.';return}
 const t=el('table'),tr=el('tr');for(const k of ['Action','Page','Source','Campaign','Count'])tr.append(el('th',k));t.append(tr);
 for(const r of rows){const row=el('tr');for(const k of ['action','page','source','campaign','total'])row.append(el('td',r[k]||'—'));t.append(row)}
 table.append(t)
 }catch{table.textContent='Report unavailable. Refresh to retry.'}
}

export function manageTimes(parent){
 const section=el('details'),form=el('form','','vfields'),list=el('div'),msg=el('p');
 const [l,n]=field('Start time in India (IST)',null,'','datetime-local');
 n.required=true;n.step=1800;
 const submit=el('button','Offer 30 minutes','button wine');
 msg.setAttribute('role','status');
 form.append(l,submit);
 section.append(el('summary','Google Meet availability'),el('p','Offer a 30-minute call on the hour or half-hour, at least 30 minutes ahead and within 180 days. Check your calendar first. A reservation removes the time from this list. Send a Meet invitation from the enquiry below.'),form,msg,list);
 parent.append(section);
 const format=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
 async function load(){
  try{
   const {times}=await api('times');
   list.replaceChildren();
   if(!times.length)list.textContent='No open slots. Couples can still suggest a time.';
   for(const utc of times){
    const row=el('div','','vactions');
    row.append(el('span',format.format(new Date(utc))+' IST'),btn('Withdraw',async e=>{
     e.target.disabled=true;
     try{await api('owner/times',{utc},'DELETE');msg.textContent='Availability updated. Existing reservations stay saved.';await load()}catch{msg.textContent='Refresh and try again.';e.target.disabled=false}
    }));list.append(row)
   }
  }catch{list.textContent='Unable to read available times.'}
 }
 section.ontoggle=()=>{if(section.open)load()};
 form.onsubmit=async e=>{
  e.preventDefault();submit.disabled=true;
  try{await api('owner/times',{utc:new Date(n.value.slice(0,16)+':00+05:30').toISOString()});msg.textContent='Time published.';n.value='';await load()}
  catch{msg.textContent='Could not publish. Check the time, date and existing reservations.'}
  finally{submit.disabled=false}
 }
}
