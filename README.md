# Ryolli Studio Photobooth (installable app)

Run (camera needs localhost or https):
- VS Code: install "Live Server", right-click index.html -> Open with Live Server
- or in this folder: python -m http.server 8000  -> http://localhost:8000

Features: camera picker, front/back flip, quality, zoom (if the camera supports it), mirror toggle,
filters, PNG strip templates, auto-save to an on-device gallery, download, share/save to phone, installable (PWA).
Print the current strip as a 2 × 6 in image near the left edge of Letter photo paper (¼ in margin); choose Letter and Actual size (100%) in the print dialog.

On a phone: host the folder over https (Netlify, GitHub Pages, Vercel), open the link, then
"Add to Home Screen" / the Install button.

## Email setup

Email delivery is provided by the Vercel serverless function in `api/send.js`.
Deploy the project on Vercel and configure these environment variables:

- `RESEND_API_KEY`: an API key from Resend
- `EMAIL_FROM`: a verified sender address, for example `Ryolli Studio <photos@example.com>`
- `UPSTASH_REDIS_REST_URL`: the REST URL for an Upstash Redis database
- `UPSTASH_REDIS_REST_TOKEN`: the Upstash REST token

The sender domain or address must be verified with Resend. Redeploy after changing environment variables.
Email does not work from `python -m http.server` or a local `file://` page because those environments
do not run the `/api/send` function.

The email includes an animated GIF in the message body and also attaches both the GIF and JPG strip.
You can use `onboarding@resend.dev` only as a temporary sender for Resend's sandbox; it may deliver
only to the email address registered on your Resend account. Verify a sender domain before delivering
to arbitrary guest addresses.

The endpoint only accepts same-origin requests, validates the GIF/JPEG data, and uses Upstash to
limit each IP to 10 emails per hour and each recipient to 3 emails per hour. It fails closed if the
rate-limiter settings are missing or unavailable. Keep all four values in Vercel's server-side
environment variables; never put API keys or Redis tokens in `script.js` or other browser files.
