export const moments=[
 {title:'Arrival',question:'How will you arrive?',options:[
  ['Hand in hand','Take one slow breath together. When you’re ready, walk in side by side.'],
  ['With family','Choose someone who helped you get here. Save that last stretch of the walk for them.'],
  ['With music','Let the first notes of a song you both know bring everyone to their feet.']
 ]},
 {title:'Ceremony',question:'What would mean the most?',options:[
  ['Private vows','Set aside a minute before the ceremony. Read each other words meant for two.'],
  ['Family blessing','Invite someone from each family to offer a blessing in the language they grew up speaking.'],
  ['Our own vows','Tell each other one thing you promise to do on an ordinary Tuesday, years from now.']
 ]},
 {title:'Celebration',question:'How would you end the day?',options:[
  ['A quiet toast','Slip away together and raise a glass before you go back to the people you love.'],
  ['Our first dance','Begin your song alone. Halfway through, bring everyone you love onto the floor.'],
  ['One long table','Seat friends from home beside new family. Leave room for a story between courses.']
 ]}
];
const key='vows.india.day.v1';
let saved;
try{saved=JSON.parse(localStorage.getItem(key));}catch{}
export const decisions=moments.map((m,i)=>Number.isInteger(saved?.[i])&&m.options[saved[i]]?saved[i]:-1);
export function choose(i,option){
 decisions[i]=decisions[i]===option?-1:option;
 try{localStorage.setItem(key,JSON.stringify(decisions));}catch{}
}
export function planLines(){
 return moments.map((m,i)=>m.options[decisions[i]]?.[0]||'');
}

