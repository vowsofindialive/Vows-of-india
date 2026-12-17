from pathlib import Path
import re
def refine(s):
 def replace(old,new):
  nonlocal s
  assert old in s,old
  s=s.replace(old,new)
 s=s[:s.index('<form id="brief-form"')]+Path('build/consultation.html').read_text()+s[s.index('<div class="form-submit">'):]
 replace('Tell us where you’re travelling from and when you’d like to meet. We’ll discuss your ideas, budget and guest travel on Google Meet.', 'Share your contact details and we’ll arrange a 30-minute Google Meet. Choose a time below or let us suggest one.')
 replace('Planning reference only. We’ll agree the details and inclusions on your call.', 'A rough guide for planning. We’ll discuss your budget and what’s included on Google Meet.')
 replace('</aside><figure class="personal-print">','''<details class="services"><summary>What can we plan together?</summary>
 <p>We’ll go through what you need and what you’d prefer to arrange yourself.</p>
 <ul><li>Venue, guest rooms and transport</li><li>Menus, dietary needs and catering</li><li>Flowers, décor, photography and music</li><li>Ceremonies and wedding-day coordination</li></ul>
 <p>These are discussion topics. Confirm services, exclusions, taxes and prices in a written proposal before paying a deposit.</p></details></aside><figure class="personal-print">''')
 replace('We’ll discuss your budget, what’s included and a tailored quote on Google Meet.', 'On Google Meet, we’ll discuss venue hire, accommodation, guest transfers, catering, décor, photography and coordination. The guide is not a package price. Confirm each inclusion in writing.')
 replace('<div class="stage-shade"></div>','<div class="stage-shade"></div><figure id="moment-preview" hidden aria-hidden="true"><div></div><figcaption></figcaption></figure>')
 replace('<div class="letter-actions">','<div id="venue-note" hidden></div><div class="letter-actions">')
 replace('<figcaption id="letter-place"></figcaption>', '<figcaption id="letter-place"></figcaption><div id="moment-strip" aria-hidden="true" hidden></div>')
 notice=re.search(r'<aside id="consent-note".*?</aside>',s)[0]
 replace(notice,'')
 replace('<section class="atlas section-pad" id="atlas" aria-labelledby="atlas-title">','<section class="atlas section-pad" id="atlas" aria-labelledby="atlas-title">'+notice)
 return s
