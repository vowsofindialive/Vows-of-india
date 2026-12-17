# Vows of India

Version 4 backup is Git commit a7bcb6ea1fb5a9c6e3817190df8126d24a0a6bf1. Retain the current D1 database when rolling back. The pre-launch static build does not collect on-site enquiries.

Edit build/home.html, build/additions.html or build/dialogs.html for markup. Modify the ESM and CSS files in dist/client directly. Edit server/index.js for backend behaviour. Run the following from the source root with Python 3 and Node 24.

    python3 build/integrate.py
    node build/pages.mjs
    node build/package.mjs
    node build/test.mjs

The private project variable VOWS_OWNER_EMAIL is the site owner's email. The owner dashboard at /owner/ requires ChatGPT sign-in with that email. Use it to view on-site reply requests, record call status manually, export CSV or delete an enquiry. WhatsApp opens in a separate application. An outbound click does not confirm delivery.

Use /owner/ to set the optional public email, Google Calendar appointment schedule with Meet enabled, Instagram profile and public tracking IDs. Search Console uses the URL prefix method and the HTML meta tag content value. Verify the deployed site after saving and submit /sitemap.xml. Avoid private credentials in these public settings. Check opt-in events with campaign parameters in the owner report and each connected provider before launching ads. The private partner route skips third-party tags.

A per-guest figure of approximately US$1,000 is illustrative. Discuss final costs on Google Meet. The enquiry holds no budget or price total. A requested time is a preference. Use the Calendar draft action for timed enquiries, check availability and add video conferencing before sending. Flexible requests need a reply first.

Enquiries expire after 180 days and cleanup runs on subsequent writes or owner reads. Links expire after 1, 7 or 30 days and creator deletion relies on local browser storage. Individuals with an invitation link can see its included details. No emails, ad spend, or third-party tracking are enabled automatically.

## Consultation availability
Use Google Meet availability in /owner/ to offer individual 30-minute starts in India time. Check your own calendar and keep these times free. The site stores slots in UTC and displays them in the visitor’s selected time zone. Only an available start reserved by sending the form is scheduled. Otherwise the time is a preference. Invitations are manual. Use the Calendar action on the enquiry to add conferencing and send it. External booking pages are independent of the site reservation list. Avoid offering the same time in both systems. Withdrawing an open slot does not cancel a reservation.

The six quiz answers and optional exact guest count and wedding month remain in this browser. Completing a new quiz replaces conflicting prior values. Public hotel event references are maintained in dist/client/venues.js.
