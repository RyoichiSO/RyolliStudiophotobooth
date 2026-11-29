# Ryolli Studio Photobooth (installable app)

Run (camera needs localhost or https):
- VS Code: install "Live Server", right-click index.html -> Open with Live Server
- or in this folder: python -m http.server 8000  -> http://localhost:8000

Features: camera picker, front/back flip, quality, zoom (if the camera supports it), mirror toggle,
filters, PNG strip templates, auto-save to an on-device gallery, download, share/save to phone, installable (PWA).
Print the current strip as a 2 × 6 in image near the left edge of Letter photo paper (¼ in margin); choose Letter and Actual size (100%) in the print dialog.

On a phone: host the folder over https (Netlify, GitHub Pages, Vercel), open the link, then
"Add to Home Screen" / the Install button.

## QR code sharing

When a session finishes, the booth page uploads the photo strip (JPG) and the GIF and shows a QR code.
Scanning it opens `/s/<id>` (`view.html`), a page where the guest can see and save both files.
Nothing is emailed and the booth no longer has a GIF download button.

Needs Vercel (the `api/` folder only runs there):

1. In your Vercel project go to Storage, create a **Blob** store and connect it to the project.
   That adds `BLOB_READ_WRITE_TOKEN` automatically.
2. Deploy (`package.json` installs `@vercel/blob`, `vercel.json` maps `/s/:id` to the viewer page).
3. Open the booth from the deployed https address, not localhost, or the QR will point at an address the guest's phone can't reach.

Notes:
- Files are kept for 7 days (`KEEP_DAYS` in `api/_lib.js`); old ones are deleted whenever a new session is uploaded.
- Optional: set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to cap uploads at 120 per IP per hour.
- `RESEND_API_KEY` and `EMAIL_FROM` are no longer used and can be removed from Vercel.
- Locally (`python -m http.server`) everything else still works; the QR step just shows an error.
