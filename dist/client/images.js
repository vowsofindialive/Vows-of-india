import {sizes} from './sizes.js';
const anchor={
 'rajasthan-gallery':84,'rajasthan-desert':70,'places/7':73,'moments/goa':73,'moments/roses':71,
 'valley-temple':72,'jaipur-courtyard':51,'goa-coast':51,'maharashtra-antarpat':55,royal:65,dunes:72,
 boat:70,beach:74,lake:76,valley:71,wada:63,'moments/jaipur':52,'moments/srinagar':62,
 'moments/garhwal':44,'moments/thar':67,'places/5':79,'places/1':68,'places/2':84,'places/3':65,'places/4':40,'places/6':51,
 'places/14':58,'places/21':68,'places/26':49,'places/35':76,'places/36':54
};
export function frameFocus(img,name,x=.5,y=.5){
 const focal=anchor[name]??Math.round(x*100);
 img.style.setProperty('--portrait-focus',focal+'%');
 img.style.setProperty('--focus',focal+'% '+Math.round(y*100)+'%');
}
// With object-fit:cover a landscape source can extend beyond both edges of a portrait card.
const fitPhoto = typeof ResizeObserver === 'function' ? new ResizeObserver(entries=>{
 for(const {target:img,contentRect:box} of entries){
  const dim=sizes[img.dataset.photo];
  if(!dim||!box.width||!box.height)continue;
  const scale=img.classList.contains('ritual-img')?1.12:1.04;
  const width=Math.ceil(Math.max(box.width,box.height*dim[0]/dim[1])*scale);
  if(img.sizes!==width+'px')img.sizes=width+'px';
 }
}):null;
export function usePhoto(img,name,slot){
 if(img.dataset.photo===name)return;
 const [w,h,small]=sizes[name],file='photos/'+name+'.webp';
 img.dataset.photo=name;
 img.sizes=slot;
 img.srcset='/assets/compact/'+file+' '+small+'w, /assets/'+file+' '+w+'w, /assets/hires/'+file+' 3840w';
 img.src='/assets/'+file;
 if(!slot.startsWith('max('))fitPhoto?.observe(img);
}
export function useScenePhoto(img,name){
 const [w,h]=sizes[name];
 usePhoto(img,name,'max(110vw, '+Math.ceil(110*w/h)+'vh)');
}
