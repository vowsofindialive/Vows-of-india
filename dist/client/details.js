import {decisions,moments} from './decisions.js';
function photo(node,index,choice){
 node.className='moment-photo';
 node.style.backgroundPosition=(choice*50)+'% '+(index*50)+'%';
}
export function previewMoment(index){
 const box=document.getElementById('moment-preview'),n=decisions[index];
 box.hidden=n<0;
 if(n<0)return;
 photo(box.firstElementChild,index,n);
 box.lastElementChild.textContent=moments[index].options[n][0]
}
export function updateStrip(){
 const strip=document.getElementById('moment-strip'),key=decisions.join('.');
 if(strip.dataset.key===key)return;
 strip.dataset.key=key;
 strip.replaceChildren();strip.hidden=decisions.every(n=>n<0);
 decisions.forEach((n,index)=>{
  if(n<0)return;
  const tile=document.createElement('div');photo(tile,index,n);strip.append(tile)
 })
}
