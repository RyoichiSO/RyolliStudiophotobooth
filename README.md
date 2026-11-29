# Ryolli Studio Photobooth (installable app)

Run (camera needs localhost or https):
- VS Code: install "Live Server", right-click index.html -> Open with Live Server
- or in this folder: python -m http.server 8000  -> http://localhost:8000

Features: camera picker, front/back flip, quality, zoom (if the camera supports it), mirror toggle,
filters, PNG strip templates, auto-save to an on-device gallery, download, share/save to phone, installable (PWA).
Print the current strip as a 2 × 6 in image near the left edge of Letter photo paper (¼ in margin); choose Letter and Actual size (100%) in the print dialog.

On a phone: host the folder over https (Netlify, GitHub Pages, Vercel), open the link, then
"Add to Home Screen" / the Install button.
