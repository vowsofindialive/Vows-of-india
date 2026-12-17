const form=document.querySelector('form'), currency=document.querySelector('select'), notice=document.querySelector('#message');
const fields=[...form.querySelectorAll('fieldset')];
function update(){
 const btn=document.querySelector("#example");btn.disabled=fields.some(p=>[...p.querySelectorAll("input")].some(i=>i.value!==i.defaultValue));const format=new Intl.NumberFormat(document.documentElement.lang,{style:'currency',currency:currency.value});
 for(const panel of fields){
  const inputs=[...panel.querySelectorAll('[type=number]')];
  const [people,fixed,meals,rooms,nights,rate,travel,other]=inputs.map(el=>Number(el.value));
  const total=fixed+people*(meals+travel)+rooms*nights*rate+other;
  const valid=inputs.every(el=>el.validity.valid);
  panel.querySelectorAll('output').forEach((out,i)=>out.textContent=valid?format.format(i?total/people:total):'—');
 }
}
form.addEventListener('input',update);
form.onsubmit=e=>e.preventDefault();
currency.onchange=update;
const demo=[[2,1200,55,1,3,120,500,110],[2,1000,75,1,4,145,480,180]];
document.querySelector('#example').onclick=()=>{
 if(fields.some(p=>[...p.querySelectorAll('input')].some(i=>i.value!==i.defaultValue)))return;
 fields.forEach((p,k)=>p.querySelectorAll('[type=number]').forEach((el,i)=>el.value=demo[k][i]));
 notice.hidden=false;update();
};
document.querySelector('#clear').onclick=()=>{form.reset();notice.hidden=true;update()};
document.querySelector('#print').onclick=()=>{if(form.reportValidity())window.print()};
update();
