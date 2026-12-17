# Lalitha Diamond Collections — scroll-scrubbed luxury site

## Run
    npm install
    npm run dev        # development  (http://localhost:5173)
    npm run build      # production build -> dist/   (upload dist/ to any static host)

Videos must be served over http (dev/preview/hosting), not by double-clicking index.html.

## Edit content
All text, chapters, contact details: `src/content.js`
(replace the placeholder WhatsApp number / email / address in CONTACT).

## How scrubbing works
- `src/components/Experience.jsx` – ONE requestAnimationFrame loop: Lenis + scroll progress
  + delta-time easing of video.currentTime + chapter text states (refs only, no React state per frame).
- `src/hooks/useVideoSource.js` – full Blob preload with progress, fallback to normal URL.
- `public/videos/*.mp4` – all-keyframe (-g 1) encodes, Gemini mark cropped out; `-720.mp4` files load on phones.
