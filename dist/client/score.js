// A quiet, original pentatonic motif. Start only on a visitor gesture.
export function createScore(button){
 let audio,bus,delay,timer,active=false,visible=false,place=0,section=0,beat=0;
 const patterns=[[0,7,14,12,9,7,2,4],[4,7,9,14,16,9,7,2],[7,12,16,19,14,12,9,7]];
 function play(){
  const time=audio.currentTime+.03;const music=button.dataset.music;
  const notes=patterns[section],root=[146.83,164.81,174.61,196,207.65][place%5];
  const pitch=root*2**(notes[(beat+place)%8]/12);
  function note(freq,volume,length,attack){
   const osc=audio.createOscillator(),env=audio.createGain();
   osc.type=music==='Acoustic strings'?'triangle':'sine';if(music==='Live percussion')length=Math.min(.38,length);osc.frequency.value=freq;env.gain.setValueAtTime(.00001,time);
   env.gain.exponentialRampToValueAtTime(volume,time+attack);
   env.gain.exponentialRampToValueAtTime(.00001,time+length);
   osc.connect(env).connect(bus);osc.start(time);osc.stop(time+length+.04);
   osc.onended=()=>{env.disconnect();osc.disconnect();};
  }
  if(music==='Live percussion')note(92,.15,.2,.006);if(beat%4===0){note(root/2,.12,9,.95);note(root*.75,.055,8,.8);}
  note(pitch,.071,4.9,.024);note(pitch*2.003,.014,2.35,.015);
  beat++;timer=setTimeout(play,(music==='Live percussion'?510:beat%4===0?2350:1020)+(place%4)*65);
 }
 function sync(){
  clearTimeout(timer);
  if(!audio)return;
  const run=active&&visible&&!document.hidden&&!(button.dataset.music==='Quiet ceremony'&&section===1);
  bus.gain.setTargetAtTime(run?.62:0,audio.currentTime,.18);
  if(run)play();
 }
 button.addEventListener('soundchange',sync);button.addEventListener('click',async()=>{
  try{
   if(!audio){
    audio=new AudioContext();bus=audio.createGain();bus.gain.value=0;bus.connect(audio.destination);
    delay=audio.createDelay();delay.delayTime.value=.386;
    const echo=audio.createGain();echo.gain.value=.19;bus.connect(delay).connect(echo).connect(audio.destination);
   }
   await audio.resume();active=!active;sync();
   button.setAttribute('aria-pressed',String(active));
   button.querySelector('span').textContent=active?'Sound on':'Sound off';
  }catch{button.querySelector('span').textContent='Audio unavailable';}
 });
 return {show(v){if(v!==visible){visible=v;sync();}},cue(id,n){section=n;if(button.dataset.music==='Quiet ceremony')sync();place=[...id].reduce((a,b)=>a+b.charCodeAt(0),0);}};
}
