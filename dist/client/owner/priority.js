export function priority(lead,now=Date.now()){
 if(['Closed','Confirmed'].includes(lead.status))return '';
 const local=new Date(now);
 const today=new Date(now-local.getTimezoneOffset()*60000).toISOString().slice(0,10);
 if(lead.followup)return lead.followup<today?'Overdue':lead.followup===today?'Due today':'';
 if(lead.status==='New')return now-lead.created>=86400000?'Waiting over 24h':'First reply';
 return lead.status==='Consultation Scheduled'?'':'Set follow-up';
}
