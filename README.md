# LocalBizOS

A reusable, mobile-first digital storefront for local businesses. Built to be easy to customize from a phone, fast to deploy, and simple for customers to use.

## V1 features

- Premium responsive landing/storefront UI
- English + Bengali language toggle
- Config-driven business name, phone, WhatsApp, address and hours
- Config-driven services and customer reviews
- WhatsApp click-to-chat CTA with pre-filled messages
- Lead form that hands the enquiry to WhatsApp
- Offer and trust sections
- Installable PWA shell with offline caching
- No framework and no build step

## Customize a client

Open `config.js` and edit `window.LOCALBIZ_CONFIG`.

Important: `whatsappNumber` must be the full international number using digits only. Example for India: `919876543210`.

Change:

- business name
- display phone
- WhatsApp number
- address
- opening hours
- service cards
- reviews

Most of the site rebrands without touching `index.html`.

## Run on a phone

You can open the files with any simple local web server. For example, from Termux with Python installed:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in the browser.

## Deploy

The project is plain static HTML/CSS/JS and can be hosted on GitHub Pages, Netlify, Cloudflare Pages, Vercel, or any static host.

## Product direction

V1 is deliberately focused on the client-facing sales funnel: discovery → trust → service selection → WhatsApp enquiry.

Planned modules for later versions:

- optional appointment/booking mode
- lightweight admin dashboard
- lead pipeline and follow-up status
- QR business card page
- multiple business templates/modes
- analytics
- SEO/structured-data helper

## Notes

The included café details and reviews are demo data. Replace them before using the site for a real client.

---

Built as a sellable starter product, not a mock screenshot.
