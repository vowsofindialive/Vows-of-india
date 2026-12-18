export const $=id=>document.getElementById(id);
export function el(tag,text='',cls=''){
 const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n
}
export function btn(label,fn,cls='textlink'){const b=el('button',label,cls);b.type='button';b.onclick=fn;return b}
export function link(label,url,cls='textlink'){const a=el('a',label,cls);a.href=url;return a}
export function read(k,def={}){try{return JSON.parse(localStorage.getItem('vows.'+k))??def}catch{return def}}
export function save(k,v){try{localStorage.setItem('vows.'+k,JSON.stringify(v));return true}catch{return false}}
export function field(label,choices,value='',type='text'){
 const l=el('label',label),n=el(choices?'select':'input');
 if(choices)for(const c of choices)n.add(new Option(c,c));else n.type=type;
 if(value!==''||!choices)n.value=value;l.append(n);return [l,n]
}
export function panel(title){const box=$('studio');$('tool-name').textContent=title;const body=$('tool-body');body.replaceChildren();if(!box.open)box.showModal();box.scrollTop=0;return body}
export const close=()=>$('studio').close();
export async function api(path,data,method=data?'POST':'GET'){
 const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(14000)});
 const isJson=res.headers.get('content-type')?.includes('application/json');
 if(!res.ok||!isJson){const err=Error(String(res.status));if(isJson)try{err.data=await res.json()}catch{}throw err}
 return res.json()
}
