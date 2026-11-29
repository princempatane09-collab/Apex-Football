# APEX FOOTBALL 3D — Next-Gen Browser Football & Monetization Edition

A playable 3D football simulation built with **Three.js** + **Vite**, upgraded from Stage 1 with PBR procedural stadium graphics, articulated animated 7v7 teams, Magnus-curve ball physics, Web Audio stadium atmosphere, and a ready-to-deploy monetization layer.

## Run Locally or in GitHub Codespaces

```bash
npm install
npm run dev
```

Verify the production build before deploying:

```bash
npm run build
```

## Controls

- **Move:** `WASD` or `Arrow Keys` (or on-screen D-pad on mobile)
- **Sprint:** Hold `Shift`
- **Pass / Tackle:** `Space` or `J`
- **Power Shot (with Curve):** Hold & release `K` or `Enter`
- **Lofted Pass / Cross:** `L`
- **Switch Player:** `Q` or `Tab`
- **Camera Mode (Broadcast TV / Pro Action / Free Orbit):** `C`
- **Mute Audio:** `M`

## Graphics & Realism Upgrades

- **Procedural PBR Turf & Markings (`src/textures.js`):** 2048px mowed turf with alternating blade roughness, penalty-box wear, bump texture, and regulation pitch chalk lines.
- **Dynamic Atmosphere & Lighting (`src/stadium.js`):** Preetham atmospheric `Sky`, 4 stadium presets (*Golden Hour Sunset*, *Crisp Daylight*, *Champions Floodlights*, *Rainy Floodlit Derby* with rain particles), volumetric floodlight cones, cantilevered roof trusses, live Jumbotron scoreboards, fluttering corner flags, and cloth-rippling goal nets.
- **Post-Processing (`src/main.js`):** `EffectComposer` + `UnrealBloomPass` + `OutputPass` with ACES Filmic tone mapping.
- **Articulated Footballers & Ball Physics (`src/players.js`, `src/physics.js`):** Animated limbs, GK dives, goal celebrations, Magnus spin curve, turf friction, and goalpost collisions.
- **Procedural Stadium Soundscape (`src/audio.js`):** Dynamic crowd roar, kick thumps, referee whistle, goalpost clang, and reward chimes.

## How to Monetize This Game

All monetization hooks live in [`src/monetization.js`](./src/monetization.js):

1. **Web Game Portals & Rewarded Ads (CrazyGames / Poki / Google AdSense H5 Games):**
   - `showRewardedAd()` automatically bridges to `window.CrazyGames.SDK.ad` or `window.PokiSDK.rewardedBreak` when their SDK script is added to `index.html`.
   - Placements already wired: **+250 Free Coins** in header/store, and **2x Match Coins** after Full Time.
2. **Real-Money IAP via Stripe Payment Links (`IAP_PACKS`):**
   - Create Payment Links in your Stripe Dashboard for `VIP Pro Season Pass ($4.99)`, `300 Champion Gems ($2.99)`, and `Club Tycoon Bundle ($9.99)`.
   - Paste each link into `stripeUrl` in `IAP_PACKS`, and set Stripe's success redirect URL to `https://yourdomain.com/?purchase_success=<sku>` (the app automatically grants the pack on return; for production scale, pair with a lightweight webhook/backend verification).
3. **Direct Pitch-Side LED Perimeter Sponsorships (`SPONSOR_SLOTS`):**
   - Edit `SPONSOR_SLOTS` in `src/monetization.js` to display paying sponsor brands and taglines on the animated 3D stadium LED boards around the pitch.
