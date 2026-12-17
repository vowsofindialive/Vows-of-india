import {read,save} from './ui.js';
export const options=[
 ['What should it feel like?','Royal','Intimate','Tropical','Spiritual','Adventurous'],
 ['Where do you see yourselves?','Palace','Beach','Mountains','Desert','Lake','Backwaters','Heritage courtyard'],
 ['Who will be there?','Just us','Under 25','25–50','51–100','101–200','Over 200'],
 ['When would you celebrate?','December to February','March to May','June to August','September to November','Flexible'],
 ['Which day sounds like you?','An easy afternoon','An evening together','A full wedding weekend','Still exploring'],
 ['What matters most?','Photography','Culture','Luxury','Privacy','Guest comfort','Affordability','Accessibility']
];

let current=read('quiz',[]);
export function answers(){
 return Array.isArray(current)&&options.every((q,i)=>Number.isInteger(current[i])&&current[i]>=0&&current[i]+1<q.length)?current.slice(0,6):[];
}
export function commitQuiz(value){
 current=value.slice();save('quiz',current);
}
export function briefDetails({guests='',month=''}={},a=answers()){
 const [mood,land,group,season,format,priority]=a.map((n,i)=>options[i][n+1]);
 const size=guests||group||'';
 const when=month?new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z')):season;
 const description=[mood,land,format,priority&&'Priority · '+priority].filter(Boolean);
 return {when,size,description,group,season,format,priority,
 summary:[size&&(size==='Just us'?size:size+' guests'),when,...description].filter(Boolean).join(' · ')}
}
// A newly completed quiz supersedes conflicting older numbers and months.
// Later exact edits always take precedence until another quiz is completed.
export function reconcile(a,guests,month){
 const limits=[[2,2],[2,24],[25,50],[51,100],[101,200],[201,10000]];
 const [min,max]=limits[a[2]],season=Math.floor(Number(month.slice(5,7))%12/3);
 return {guests:guests&&(+guests<min||+guests>max)?'':guests,month:month&&a[3]!==4&&a[3]!==season?'':month};
}
