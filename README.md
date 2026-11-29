# Ryolli Studio Photobooth (installable app)

Run (camera needs localhost or https):
- VS Code: install "Live Server", right-click index.html -> Open with Live Server
- or in this folder: python -m http.server 8000  -> http://localhost:8000

Features: camera picker, front/back flip, quality, zoom (if the camera supports it), mirror toggle,
filters, PNG strip templates, auto-save to an on-device gallery, download, share/save to phone, installable (PWA).

On a phone: host the folder over https (Netlify, GitHub Pages, Vercel), open the link, then
"Add to Home Screen" / the Install button.
