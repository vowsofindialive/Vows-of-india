import {usePhoto,frameFocus} from './images.js';

const $=id=>document.getElementById(id);
const storeKey='vows.india.favourites.v1';
const make=(tag,label)=>{const e=document.createElement(tag);e.textContent=label;return e;};

export function savedPlaces({places,getStory,regions,open,plan}){
 const dialog=$('favourites'),toggle=$('save-place'),launchers=[...document.querySelectorAll('[data-saved]')];
 const entries=new Map();
 for(const [slug,list] of places)for(const s of list)entries.set(slug+'/'+s.key,{...s,slug});
 let items=new Set(),current='';
 try{
  const keys=JSON.parse(localStorage.getItem(storeKey));
  if(Array.isArray(keys))items=new Set(keys.filter(key=>entries.has(key)));
 }catch{}
 function others(){return [...items].filter(key=>key!==current).map(key=>entries.get(key).setting);}
 function sync(slug,key){
  const code=slug+'/'+getStory(slug,key).key;
  if(code!==current)$('include-saved').checked=false;
  current=code;
  const active=items.has(current);
  toggle.setAttribute('aria-pressed',String(active));toggle.setAttribute('aria-label',active?'Remove from saved weddings':'Save this wedding');
  toggle.querySelector('span').textContent=active?'Saved':'Save';
  for(const launcher of launchers){
   launcher.hidden=!items.size;launcher.textContent='Saved ('+items.size+')';
  }
  const other=others();
  $('compare-box').hidden=!other.length;$('compare-list').textContent=other.join(' • ');
  if(!other.length)$('include-saved').checked=false;
 }
 function flip(code){
  if(items.has(code))items.delete(code);else items.add(code);
  try{localStorage.setItem(storeKey,JSON.stringify([...items]));}catch{}
  sync(...current.split('/'));
 }
 function render(){
  const list=$('saved-list');
  list.replaceChildren();
  for(const code of items){
   const entry=entries.get(code),row=make('article','');
   const view=make('button','');view.className='revisit';
   const photo=new Image();photo.alt='';photo.loading='lazy';usePhoto(photo,entry.photo,'180px');frameFocus(photo,entry.photo);
   const title=make('span','');title.append(make('small',regions.get(entry.slug).name),make('strong',entry.city),make('span',entry.kind));
   view.append(photo,title);
   view.onclick=()=>{dialog.close();open(entry.slug,entry.key);};
   const actions=make('div',''),cta=make('button','Plan here'),remove=make('button','Remove');
   cta.className='button wine';cta.onclick=()=>{dialog.close();plan(entry.slug,entry.key);};
   remove.onclick=()=>{flip(code);render();};
   actions.append(cta,remove);row.append(view,actions);list.append(row);
  }
  if(!items.size)list.append(make('p','Your saved list is empty.'));
 }
 for(const el of launchers)el.onclick=()=>{render();dialog.showModal();};
 $('more-settings').addEventListener('click',()=>dialog.close());
 toggle.onclick=()=>{
  flip(current);
  $('save-feedback').textContent=items.has(current)?'Saved on this device':'Removed from saved weddings';
  clearTimeout(toggle.dismiss);
  toggle.dismiss=setTimeout(()=>{$('save-feedback').textContent='';},2000);
 };
 return {sync,message:()=>$('include-saved').checked&&others().length?'We’d also like to compare · '+others().join(', '):null};
}
