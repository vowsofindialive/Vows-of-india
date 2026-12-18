import {priority} from './priority.js';
import {tools,schedule} from './tools.js';
import {api,btn,el,field,link,$} from '../ui.js';
const data=[],status=$('status'),list=$('list'),phases=['New','Contacted','Interested','Consultation Scheduled','Proposal Sent','Confirmed','Closed'];
const date=t=>new Date(t).toLocaleDateString('en-GB');
function exportCSV(){
 const keys=['created','name','method','contact','country','origin','destination','guests','slot','campaign','status','notes','followup','message'];
 const cell=v=>'"'+String(v??'').replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
 const csv=[keys,...data.map(d=>keys.map(k=>k==='created'?new Date(d.created).toISOString():k==='campaign'?JSON.stringify(d[k]):d[k]))].map(r=>r.map(cell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'})),a=link('',url);a.download='Vows-enquiries.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function totals(){
 status.textContent=data.length+' received · '+data.filter(d=>d.status==='New').length+' new · '+data.filter(d=>d.slot).length+' preferred call times · '+data.filter(d=>d.status==='Consultation Scheduled').length+' scheduled';
 $('groups').replaceChildren();
 for(const [title,key] of [['Country','country'],['Setting','destination'],['Source','campaign']]){
 const box=el('div');box.append(el('h4',title));const map=new Map();
 data.forEach(d=>{const v=(key==='campaign'?d.campaign.source:d[key])||'Unspecified';map.set(v,(map.get(v)||0)+1)});
 for(const [v,count] of map)box.append(el('p',v+' · '+count));$('groups').append(box)
 }
}
function render(){
 totals();list.replaceChildren();
 const queue=data.filter(d=>priority(d));
 status.textContent+=' · '+queue.length+' need attention';
 for(const d of [...queue,...data.filter(d=>!priority(d))]){
 const details=el('details'),summary=el('summary'),grid=el('div','','vfields');
 const label=()=>summary.textContent=[priority(d),date(d.created),d.name,d.destination,d.status,d.followup].filter(Boolean).join(' · ');label();
 const [sl,s]=field('Status',phases,d.status),[fl,f]=field('Follow up',null,d.followup,'date'),note=el('textarea'),nl=el('label','Private notes'),output=el('small');
 nl.append(note);note.value=d.notes;note.maxLength=2000;note.rows=3;grid.append(sl,fl,nl);
 details.append(summary,el('p',[d.method,d.contact,d.country||d.origin,...Object.values(d.campaign)].filter(Boolean).join(' · ')),el('pre',d.message),schedule(d),grid,btn('Save changes',async()=>{
 const change={id:d.id,status:s.value,notes:note.value,followup:f.value};
 try{await api('owner',change,'PATCH');Object.assign(d,change);label();totals();status.textContent+=' · '+data.filter(d=>priority(d)).length+' need attention';output.textContent=' Saved. '}catch{output.textContent=' Could not save. Check your sign-in. '}
 },'button wine'),output,btn('Delete enquiry',async()=>{if(confirm('Delete this enquiry permanently?'))try{await api('owner',{id:d.id},'DELETE');data.splice(data.indexOf(d),1);render()}catch{output.textContent=' Delete failed. '}}));list.append(details)
 }
}
try{
 while(true){const {leads}=await api('owner?offset='+data.length);data.push(...leads);if(leads.length<100)break}
 render();tools();$('actions').append(btn('Export CSV',exportCSV,'button wine'),link('Sign out','/cdn-cgi/access/logout'))
}catch(e){status.textContent=e.message==='403'?'Sign in with the authorized owner account.':'Unable to load enquiries. Try again later.';const a=link('Sign in','/owner/');a.target='_top';$('actions').append(a)}

// Owner-only, opt-in Android Chrome Web Push. Never prompts before an explicit click.
const pushStatus=$('push-status'),pushEnable=$('push-enable'),pushDisable=$('push-disable'),pushHealth=$('push-health');
const pushSupported=!!(window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window);
const fromB64=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4));return Uint8Array.from(b,c=>c.charCodeAt(0))};
const sha256=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
async function refreshPush(){
 if(!pushSupported){pushStatus.textContent='This browser does not support Web Push. Use Android Chrome over HTTPS.';return}
 try{
  const config=await api('owner/push');
  if(config.installed===false){pushStatus.textContent='Push notifications database migration is pending.';return}
  if(!config.configured){pushStatus.textContent='Push is not configured on the server yet.';return}
  const registration=await navigator.serviceWorker.register('/owner/push-sw.js',{scope:'/owner/'});
  const subscription=await registration.pushManager.getSubscription();
  const isActive=!!(subscription&&config.activeEndpointHash&&await sha256(subscription.endpoint)===config.activeEndpointHash);
  pushStatus.textContent=isActive?'Notifications enabled on this device.':subscription?(config.subscribed?'Another device is currently registered. Tap Enable to switch alerts to this device.':'This subscription was cleared or expired. Tap Enable to re-subscribe.'):(config.subscribed?'Notifications are off on this device (another device is registered).':'Notifications are off on this device.');
  pushEnable.hidden=isActive;pushDisable.hidden=!isActive;
  try{
   const h=await api('owner/notifications');
   if(h.installed){const pending=(h.counts?.queued||0)+(h.counts?.retry||0)+(h.counts?.sending||0);pushHealth.textContent=h.disabled?'Alerts are currently paused.':'Alert queue active · '+(h.counts?.accepted||0)+' accepted · '+pending+' pending · '+(h.counts?.failed||0)+' failed';}
  }catch{}
  pushEnable.onclick=async()=>{
   pushEnable.disabled=true;try{
    if(await Notification.requestPermission()!=='granted')throw Error('Permission denied. Enable notifications in Android Chrome settings.');
    const prev=await registration.pushManager.getSubscription();
    if(prev)await prev.unsubscribe();
    const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:fromB64(config.publicKey)});
    try{await api('owner/push',{subscription:sub.toJSON()},'POST')}catch(e){await sub.unsubscribe();throw e}
    await refreshPush();
   }catch(e){pushStatus.textContent=e.message||'Could not enable notifications.'}finally{pushEnable.disabled=false}
  };
  pushDisable.onclick=async()=>{
   pushDisable.disabled=true;try{const sub=await registration.pushManager.getSubscription();if(sub){await api('owner/push',{endpoint:sub.endpoint},'DELETE');await sub.unsubscribe()}await refreshPush()}catch{pushStatus.textContent='Could not disable notifications.'}finally{pushDisable.disabled=false}
  };
 }catch{pushStatus.textContent='Sign in to manage notifications.';pushEnable.hidden=true;pushDisable.hidden=true}
}
refreshPush();
