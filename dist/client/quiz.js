import {panel,el,btn,field,close,$,read,save} from './ui.js';
import {getStory} from './places.js';
import {usePhoto,frameFocus} from './images.js';
import {track} from './metrics.js';
import {options,answers,commitQuiz,briefDetails,reconcile} from './answers.js';
// Landscape and atmosphere matches are weighted above softer logistical preferences.
// Seasons describe design ideas, never guaranteed conditions or live availability.
const ideas=[
 ['rajasthan','jodhpur',0,0,[1,2],0,2,2,'Ask about step-free access between courtyards and shaded guest seating.'],
 ['rajasthan','jaipur',0,6,[1,4,6],0,2,1,'Group transfers by hotel and keep a covered space for the welcome dinner.'],
 ['rajasthan','desert',4,3,[0,3],0,0,2,'Confirm vehicle access for the last stretch and a wind-safe indoor alternative.'],
 ['rajasthan','udaipur',1,4,[0,2],3,1,2,'Check whether any lake crossing is required and arrange a land transfer option.'],
 ['goa','classic',2,1,[0,4],0,1,1,'Check tides, beach permissions and the walk from rooms to the ceremony.'],
 ['goa','salcete',1,1,[3,5],3,0,0,'Keep guests close to the villa and ask for a covered reception space.'],
 ['kerala','classic',2,5,[1,3],0,0,1,'Check boarding access and passenger limits before planning a boat arrival.'],
 ['kerala','munnar',1,2,[0,3],1,0,1,'Allow time for hill transfers and ask for an indoor tea room if mist rolls in.'],
 ['himachal-pradesh','manali',4,2,[0,3],1,0,1,'Build a buffer into hill transfers and check the orchard paths for guests.'],
 ['uttarakhand','rishikesh',3,2,[1,5],3,1,0,'Ask about riverside access and arrange group transport for an early ceremony.'],
 ['uttar-pradesh','lucknow',0,6,[1,4,5],0,1,0,'Confirm lift access and a nearby pick-up point before choosing a rooftop.'],
 ['maharashtra','classic',1,6,[1,4,6],2,1,0,'Check covered circulation in the courtyard and rooms near the family gathering.'],
 ['karnataka','classic',0,0,[1,4],3,2,1,'Confirm guest coach access and a rain plan for the courtyard.'],
 ['andaman-and-nicobar-islands','classic',4,1,[0,3],0,0,2,'Leave a buffer between flights and ferries. Check boat schedules before deposits.'],
 ['uttar-pradesh','classic',3,4,[1,0],0,0,1,'This is a river setting. Check walking distances and stair access to the rooftop.'],
 ['jammu-and-kashmir','classic',1,4,[0,3],2,1,1,'Confirm the garden’s indoor backup and separate transfers for late arrivals.']
];
export function recommendations(a){
 return ideas.map(([slug,key,mood,land,prior,season,size,cost])=>{
 const reasons=[];let score=0;
 if(a[1]===land){score+=8;reasons.push(options[1][land+1].toLowerCase()+' scenery')}
 if(a[0]===mood){score+=5;reasons.push('a '+options[0][mood+1].toLowerCase()+' atmosphere')}
 if(prior.includes(a[5])){score+=3;reasons.push('a focus on '+options[5][a[5]+1].toLowerCase())}
 if(season===a[3]){score++;reasons.push('a '+options[3][season+1]+' idea')}
 if(Math.floor(a[2]/2)===size){score+=2;reasons.push('your group size in mind')}
 if(a[4]===cost)score++;
 return {score,slug,key,story:getStory(slug,key),why:reasons.join(' · '),travel:ideas.find(r=>r[0]===slug&&r[1]===key)[8]}
 }).sort((a,b)=>b.score-a.score).slice(0,3)
}
export function quiz({openWedding,select,moveTo,planner},edit=false){
 let a=answers();
 track('quiz_started');
 function step(i){
 const body=panel('Find your destination');
 const line=el('div','','progress'),fill=el('i');fill.style.width=((i+1)/6*100)+'%';line.append(fill);
 const grid=el('div','','vchoices');
 body.append(el('small','Question '+(i+1)+' of 6'),line,el('h3',options[i][0]),grid);
 options[i].slice(1).forEach((label,j)=>{
 const b=btn(label,()=>{a[i]=j;if(i<5)step(i+1);else{const fresh=reconcile(a,$('guests').value,$('month').value);
 $('guests').value=fresh.guests;$('month').value=fresh.month;
 commitQuiz(a);planner.update();track('quiz_completed');if(edit)close();else results()}},'');b.setAttribute('aria-pressed',String(a[i]===j));grid.append(b)
 });
 if(i)body.append(btn('Previous question',()=>step(i-1)));
 grid.firstChild.focus({preventScroll:true})
 }
 function results(compact=false){
 const body=panel('Your shortlist');body.append(el('h3',compact?'Compare your settings':'Three places for the two of you'),el('p','Scenery and atmosphere matter most in these suggestions. Capacity, weather, accessibility and prices need checking with each venue.'),btn(compact?'See full stories':'Compare side by side',()=>results(!compact)));
 body.append(el('p',briefDetails({guests:$('guests').value,month:$('month').value},a).summary,'quiz-recap'));
 const section=el('div','',compact?'comparison':'');body.append(section);
 for(const {story,slug,key,travel,why} of recommendations(a)){
 const block=el('article','','vmatch'),image=new Image();image.alt=story.setting+' concept';image.loading='lazy';image.className='vbanner';usePhoto(image,story.photo,'650px');frameFocus(image,story.photo);
 block.append(image);
 const bar=el('div','','vactions');
 bar.append(btn('Explore',()=>{close();openWedding(slug,key)},'button wine'),btn('Request a call',()=>{close();select(slug,key);moveTo($('brief'))}));
 block.append(el('h4',story.city),el('small',story.kind));
 if(compact)block.append(el('strong','Best fit'),el('p',why||story.kind),el('strong','Guest logistics'),el('p',travel));
 else block.append(el('p',story.chapters[1][1]),el('p',travel));
 block.append(bar);section.append(block)
 }
 body.append(btn('Change answers',()=>step(0)))
 }
 if(!edit&&a.length)results();else step(0)
}
