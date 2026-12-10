# The Unfiltered Post

A news website with its own admin panel. English only.

**Public site:** front page with top story and breaking-news bar, sections, article pages, search, RSS, sitemap, share buttons, reader comments (with approval), newsletter sign-up.
**Admin panel (`/admin`):** write and schedule stories, sections, photo upload, YouTube/Vimeo embeds, comment moderation, newsletter list (CSV download), team accounts, site settings, WordPress import.

Only one dependency (`mongodb`). Photos are stored in the database by default, so nothing is lost when Render restarts. You can move them to a free photo host (Cloudinary) later, see "Free photo hosting" below.

## 1. Put it online (new GitHub repo + new Render service)

1. Create a **new** GitHub repository (for example `unfiltered-post`) and upload everything in this folder (Add file, Upload files).
2. In MongoDB Atlas, make a database user and copy the connection string. You can reuse your free cluster; this site uses its own database name (`unfiltered`), so it will not touch Chatme's data.
3. In Render: New, Web Service, pick the repo. Build command `npm install`, start command `npm start`, free plan.
4. Add these environment variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | your Atlas connection string |
| `SESSION_SECRET` | a long random text (40+ characters) |
| `ADMIN_EMAIL` | the email you will sign in with |
| `ADMIN_PASSWORD` | a strong password (8+ characters). Used once, to make the first admin |
| `SITE_URL` | `https://your-site.onrender.com` now, your real domain later (no trailing slash) |

5. Open `https://your-site.onrender.com/admin`, sign in, then in **Settings** set the site name, About, Contact and Privacy pages. Remove `ADMIN_PASSWORD` from Render afterwards if you like.

## 2. Move your WordPress stories

In WordPress: Tools, Export, Posts, download the XML. In the admin panel open **Import** and upload it. Stories keep their web address ending, and old links such as `/some-story/` redirect to `/article/some-story`. Photos stay linked from the old site, so do not delete WordPress until you have re-uploaded the important ones.

## 3. Switching your domain (do this last)

Your domain `theunfilteredpost.site` currently points to the WordPress site, with DNS managed at Ezyro. **Do not change nameservers until the new site is tested and filled.** When ready: in Render, Settings, Custom Domains, add the domain, and add the DNS records Render shows (at Ezyro, or wherever the DNS is managed). Then set `SITE_URL` to the domain. If Ezyro does not let you edit DNS records, tell me and we will pick another route.

## Free-tier notes

- Render's free plan allows 750 instance hours a month **across all your free services**. Chatme plus this site both awake all month would be about 1,500 hours, so one of them will be paused part of the month. A paid instance (about $7/month) removes this and the sleeping delay.
- Free services sleep after 15 minutes of no visits; the first visitor waits ~30 seconds. A free UptimeRobot monitor pinging the home page every 5 minutes keeps it awake.
- Photos are resized in the browser to 1600 px, so the 512 MB Atlas free database holds thousands.

## Running on your computer

`npm install`, then `STORE=memory ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=changeme123 node server.js` and open http://localhost:3000 (nothing is saved in memory mode).

## Free photo hosting (Cloudinary)

This keeps your database small. It is optional and can be turned on at any time.

1. Make a free account at cloudinary.com. On the dashboard, open **Settings, API Keys** (or the Dashboard's "API Environment variable") and copy the line that starts with `cloudinary://`. It contains your key, secret and cloud name.
2. In Render, open your service, **Environment**, and add `CLOUDINARY_URL` with that whole line as the value. Save. Render redeploys.
3. From now on, new photos go to Cloudinary. Your pages keep working with the same `/img/...` addresses.
4. To move the photos you already uploaded: admin panel, **Settings, Photo storage, Move photos to the photo host**. It moves them in small batches and tells you when it is done.

Keep the secret private. If you ever share it by mistake, make a new key in Cloudinary and update Render. If the photo host is down, new uploads show an error; the rest of the site keeps working. Check Cloudinary's pricing page for the current free limits.

## Newsletter

Sign-ups are stored in Admin, Newsletter. Download the CSV and import it into Brevo or Mailchimp to send the emails.

## Security notes

Passwords are hashed (scrypt), login cookies are signed and HttpOnly, writes only accept same-site JSON, comments and sign-ups are rate-limited with a honeypot, article text is escaped and only the safe markup is rendered, and a strict Content-Security-Policy is set.
