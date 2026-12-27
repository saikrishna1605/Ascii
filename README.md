# Living ASCII Portrait

Upload a photo and turn it into a living ASCII portrait — entirely in the browser. Neon 3D particles, mono or full-color ASCII, and cute framed PNG/JPG downloads. Includes a product landing page plus privacy, terms, SEO, cookies, and 404.

## Pages

| Route | Purpose |
|---|---|
| `/` | Landing page + contact form |
| `/app` | ASCII converter |
| `/privacy` | Privacy policy |
| `/terms` | Terms & conditions |
| `/404` | Custom not-found page |

## Local

```bash
npm run dev
```

Open http://localhost:3000

## Deploy (Vercel)

```bash
npx vercel login
npx vercel --prod
```

Vercel forces HTTPS. After you get a production URL, update absolute links in `sitemap.xml` and `robots.txt`.

### Optional config (no secrets in frontend)

In a small inline script before `site.js`, or in the browser console for testing:

```js
window.LAP_PLAUSIBLE_DOMAIN = 'your-domain.com'
window.LAP_FORM_ENDPOINT = 'https://formspree.io/f/your-id'
```

Analytics only load after cookie consent. Contact form validates + honeypot-protects even without an endpoint.

## Perfect-project checklist

1. Privacy policy — `/privacy`
2. Terms — `/terms`
3. Secrets off frontend — client-side converter; optional form endpoint only
4. Force HTTPS — Vercel + HSTS header
5. Cookie consent — banner in `js/site.js`
6. Meta titles + descriptions — all HTML pages
7. Social preview — `/assets/og-image.jpg` + Open Graph / Twitter tags
8. Favicon — `/favicon.svg`
9. Sitemap + robots — `/sitemap.xml`, `/robots.txt`
10. Alt text — hero / OG image
11. Compressed images — OG asset ~100KB
12. Page load — static HTML/CSS/JS, deferred scripts
13. Color contrast — light text on black (`#f5f5f5` / `#a3a3a3`)
14. Mobile friendly — responsive layout
15. Custom 404 — `404.html`
16. Broken links — internal nav audited to real routes
17. Form validation — contact form required fields + email check
18. Spam protection — honeypot field `company`
19. Analytics — Plausible hook after consent
20. One clear CTA — **Try it free** → `/app`
