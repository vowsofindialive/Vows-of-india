// Public references only. Review the hotel's own event listing before refreshing these details.
const examples={
 'Lucknow':['Taj Mahal, Lucknow','taj-mahal-lucknow','The hotel lists Mehfil for receptions of up to 80. Ask about a terrace alternative and lift access.'],
 'South Goa':['Taj Exotica Resort & Spa, Goa','taj-exotica-goa','Compare the Beach Lawns with Sala Grande indoors. Ask how far rooms are from the ceremony and what happens if it rains.'],
 'Jodhpur':['Umaid Bhawan Palace, Jodhpur','umaid-bhawan-palace-jodhpur','The palace lists Marwar Hall for receptions of up to 150. Confirm the layout and step-free route for your group.'],
 'Udaipur':['Taj Lake Palace, Udaipur','taj-lake-palace-udaipur','Explore Mewar Mahal and check how transfers would work for the first and last guests.']
};
export function venueReference(city){
 const v=examples[city];
 return v?{name:v[0],url:'https://www.tajhotels.com/en-in/hotels/'+v[1]+'/meetings-and-event-venues',note:v[2]}:null
}
export function venueDetails(story){
 const info=venueReference(story.city),box=document.getElementById('venue-note');
 if(box.dataset.city===story.city)return;
 box.dataset.city=story.city;box.hidden=false;
 const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p');
 s.textContent=info?'Explore a real venue in '+story.city:'Questions for a venue in '+story.city;
 d.append(s);
 if(info){
  const a=document.createElement('a');a.textContent=info.name+' ↗';a.href=info.url;a.target='_blank';a.rel='noopener noreferrer';
  const small=document.createElement('small');small.textContent='Independent reference from the hotel. Our scene is illustrative. No partnership or availability is implied.';
  p.textContent=info.note;d.append(a,p,small)
 }else{
  p.textContent='Which spaces fit our guests? Can we see recent photographs, a wet-weather option and a step-free route? Ask for a written quote and confirmation of your date.';
  d.append(p)
 }
 box.replaceChildren(d)
}
