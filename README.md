# Salama Pharmaceuticals — Web & CMS Platform

A modern, elegant, and professional web platform and Content Management System (CMS) with Role-Based Access Control (RBAC) designed for **Salama Pharmaceuticals Limited** (Tanzania).

Built with **React**, **Vite**, **Tailwind CSS**, and architected as an installable **Progressive Web App (PWA)** optimized for hosting on **Cloudflare Pages**.

---

## 🌟 Brand & Visual Identity
- **Primary Brand Colors**:
  - **Teal / Forest Green**: `#015852` (clinical excellence, trust)
  - **Vibrant Orange**: `#F47920` (vitality, warmth, accessibility)
- **Picture-based Logo**: Extracted from official high-resolution vector artwork (`/assets/brand/salama-logo.webp`).
- **Favicon Suite**: Multi-resolution crisp favicons (32x32, 180x180 Apple Touch, 192x192 & 512x512 PWA icons).

---

## 🚀 Key Features

### 1. Pages & Architecture
- **Home (`/`)**:
  - Dynamic Hero: *"Empowering Choices for Healthier Life"* with 40+ Years heritage badge.
  - National metrics (40+ Years, 100+ TMDA-Approved Molecules, 1,500+ Healthcare Facilities, 5 Zonal Centers).
  - Doctor Prescribing Freedom Manifesto: *"The era of Market-Controlled prescribing is over"*.
  - Featured Molecules carousel/grid from the official formulary.
  - 3 Core Engagement Pillars: Clinical Education, Patient Outreach, On-ground Partnerships.
  - Hospital Partners badge ticker (Muhimbili, KCMC, Bugando, Benjamin Mkapa, Aga Khan, Shree Hindu Mandal).
- **About Us & Company Profile (`/about`)**:
  - **Auto-hiding dropdown menu** with quick sub-navigation:
    - *Our Story & 40+ Years Legacy* (`/about`)
    - *Interactive Company Profile & Deck* (`/about/profile`) — Interactive 24-slide presentation viewer with PDF download.
    - *National Supply & 5 Zonal Centers* (`/about/zones`) — Good Distribution Practice (GDP) cold chain.
    - *Doctor Choice & STG Guidelines* (`/about/clinical-freedom`) — Prescribing autonomy.
    - *Quality Assurance & TMDA* (`/about/quality`) — WHO-GMP compliance & Certificates of Analysis (CoA).
- **Catalogy (`/catalog`)**:
  - Searchable by Brand, Generic Formula, TMDA Code, or Clinical Indication.
  - Filterable by Therapeutic Area & Dosage Form.
  - Clinical Monograph Modal with indications, packaging, mechanism, copy-to-clipboard buttons, and Schema.org Product data.
  - Deep-linkable product routes (e.g. `/catalog/alcef-sb-ceftriaxone-sulbactam`).
- **Contacts & Zonal Map (`/contacts`)**:
  - **Interactive Graphic Map of Tanzania** marking all 5 regional distribution depots (Dar es Salaam HQ, Arusha HQ, Mbeya HQ, Dodoma HQ, Mwanza HQ) with active supply lines.
  - Hospital & Institutional Procurement requisition form with validation and confirmation modals.
  - Dedicated 24/7 Pharmacovigilance & Drug Safety hotline (`+255 754 000 999`).
- **FAQs (`/faq`)**:
  - Expandable, searchable accordion covering TMDA licensing, cold-chain logistics, and hospital credit accounts.
- **Clean 404 Page (`/404`)**:
  - Branded recovery page with search bar and direct clinical navigation shortcuts.

### 2. Admin Portal & Role-Based Access Control (RBAC)
- **Mandatory Placement**: Admin portal login is placed **strictly on the footer** (`/admin`).
- **Password Visibility Toggle**: Eye / Eye-off icon on login inputs.
- **Server-checked sign-in**: Passwords are checked by Cloudflare Pages Functions (`functions/api/admin/`). No accounts or passwords are in this repository. Setup steps are under *Admin setup* below.
- **Roles**:
  - **Super Admin**: Everything, including staff accounts, deleting entries, cache purge and factory reset
  - **Content Editor**: Edit and publish content, but not delete entries
  - **Medical Reviewer**: View only
- **CMS Managed Content**:
  - Full CRUD on registered molecules and products.
  - Social network links (LinkedIn, Twitter/X, Facebook, Instagram, YouTube, WhatsApp).
  - Homepage banners and hero messaging.
  - Edits stay in a draft until **Publish** is pressed, then every visitor sees them.
  - Cloudflare Cache Purge tool (its token stays on the server).
  - One-click JSON backup export and restore.

### 3. Google SEO & Web Performance Checklist
- ✅ **Strict 1 `<h1>` per page**: Verified across all 12 page routes.
- ✅ **Sitemap.xml**: Valid XML at `/sitemap.xml`.
- ✅ **Robots.txt**: Clean file at `/robots.txt` disallowing `/admin`.
- ✅ **Schema.org Structured Data**: JSON-LD scripts for `PharmaceuticalOrganization`, `MedicalBusiness`, `WebSite`, `Product`, `FAQPage`.
- ✅ **Canonical URLs & Dynamic Meta Tags**: Automated via `SEOHead.jsx`.
- ✅ **Image Compression**: All 24 presentation slides and product boxes converted to lightweight WebP.
- ✅ **Force HTTPS**: Content-Security-Policy `upgrade-insecure-requests` enabled.
- ✅ **Google Search Console**: Verification meta tag support in CMS.
- ✅ **PWA Capabilities**: Web App Manifest (`manifest.webmanifest`) and Service Worker (`sw.js`).
- ✅ **Micro-Interactions**: Hover lift, smooth scroll-to-top, floating WhatsApp desk, sticky help widget, dark mode toggle, and accessible skip link.

---

## 📦 Cloudflare Deployment

### Deploy via Cloudflare Pages
1. Push this repository to GitHub or GitLab.
2. In your Cloudflare Dashboard, navigate to **Compute (Workers) > Pages > Create a project**.
3. Select your repository with these build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Deploy! The included `public/_redirects` ensures seamless client-side SPA routing (`/* /index.html 200`).

---

## ✉️ Contact & Newsletter Form Delivery

The forms post to Cloudflare Pages Functions (`functions/api/contact.js` and `functions/api/newsletter.js`), which email the entry through [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/). Visitors see a success message only once Cloudflare accepts the email. Until the setup below is done, the forms show an error with the phone number and email address to use instead.

**One-time setup in the Cloudflare dashboard**
1. **Compute > Email Service > Email Sending > Onboard Domain**: add the site's domain. It must use Cloudflare DNS.
2. **Compute > Email Service > Email Routing > Destination Addresses**: add each inbox below and click the link in the verification email. Sending to verified addresses is free on every plan.
3. Create an API token with only the **Email Sending: Edit** permission.
4. In the Pages project, under **Settings > Variables and Secrets**, add every value below with type **Secret**, then redeploy. (If the project has a `wrangler.toml`, plain variables are read from that file instead of the dashboard; secrets are not affected.)

| Name | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID |
| `EMAIL_API_TOKEN` | The API token from step 3 |
| `MAIL_FROM` | Sender on the onboarded domain, e.g. `website@salama.co.tz` |
| `CONTACT_INBOX` | Inbox for general messages and newsletter sign-ups |
| `SAFETY_INBOX` | Inbox for side-effect (adverse event) reports |
| `NEWSLETTER_INBOX` | Optional separate inbox for newsletter sign-ups |

**Local testing**: `npm run dev` does not run the functions. Put the variables in a `.dev.vars` file (git-ignored), then run `npm run build && npx wrangler pages dev dist`. `npm test` checks the endpoints without sending email.

---

## 🔐 Admin setup (once)

The site works without these steps, but shows its built-in content and nobody can sign in.

1. In the Cloudflare dashboard, open **Storage & databases > D1** and create a database, for example `salama-cms`.
2. Open the Pages project, then **Settings > Bindings**, and add a **D1 database** binding named exactly `DB` that points to it.
3. In **Settings > Variables and Secrets**, add a **Secret** named `ADMIN_SETUP_KEY` with a long random value (at least 20 characters).
4. Redeploy the project, because bindings and secrets only apply to new deployments.
5. Open `/admin`, enter the setup key and create the first Super Admin. This works only while no account exists. It also creates the database tables.
6. Delete the `ADMIN_SETUP_KEY` secret, then add other staff under **Staff Accounts**.

Preview deployments have their own bindings. Give them a separate database so tests don't change the live site.

If the only Super Admin password is lost, run `DELETE FROM admin_users;` in the D1 console and repeat steps 3 to 6. Published content is kept.

### Run it locally

```sh
npm run build
echo 'ADMIN_SETUP_KEY=local-setup-key-for-testing' > .dev.vars
npx wrangler pages dev dist --d1 DB --compatibility-date=2026-12-01
```

`npm run dev` still works for page design, but has no sign-in or published content. Run `npm test` for the backend tests.

---

## ⚡ Cloudflare Cache Purging
Published edits show without a purge. To use the purge buttons in the admin portal, add two secrets to the Pages project: `CF_ZONE_ID`, and `CF_PURGE_TOKEN` (an API token with only the Cache Purge permission).
