# Anime Character Studio

A 3D anime character studio that runs in iPhone Safari and installs like an app (PWA).

**What it does**
- 5 real 3D anime characters (3 female, 2 male) + a pose mannequin. Import your own **VRM / GLB** models.
- **AI chat**: type "Create an anime girl with long white hair, purple eyes, a black oversized hoodie, short red skirt and black thigh-high stockings", then follow up with "Change her hair to pink", "Give her a leather jacket", "Make her taller", "Give her a sitting pose".
- Real, swappable 3D clothing (tops, jackets, skirts, trousers, dresses, stockings, shoes), 15 hairstyles, 20 accessories, colours, skin and eye colour.
- Body customisation (height, build, head size, legs, chest, hips…), facial expressions, blush.
- Full skeleton posing including every finger, 25 poses, hand gestures.
- Animation timeline with keyframes, easing, loop, ready-made motions; export as animated GLB.
- Searchable library (characters, outfits, hair, poses), saved projects, project files, PNG and GLB export.

## 0. Unpack (the download comes in 3 ZIP files because of upload size limits)
Unzip all three files into the **same** folder, so you get one folder `anime-studio` that contains `public/models/` with 5 `.vrm` files:
`1-Anime-Studio-app.zip` (program), `2-models-part-A.zip` and `3-models-part-B.zip` (the characters). Say yes if asked to merge/replace folders.

## 1. Put it on the internet (you need this for the iPhone)
iPhone only installs web apps from a secure `https://` address, so the project has to be hosted once. Easiest free way, about 10 minutes:

1. Create a free account at **github.com** and a new *private* repository. Upload the contents of this folder to it (the "Add file → Upload files" button works; drag the whole folder content in).
2. Create a free account at **render.com**, click **New → Blueprint**, connect that repository. Render reads `render.yaml` and builds everything.
3. In Render, open the service → **Environment** and add:
   - `ANTHROPIC_API_KEY` = your key from https://console.anthropic.com (see below)
   - `ACCESS_CODE` = any password you invent (strongly recommended, otherwise anyone who finds your link can use up your AI credit)
4. Render shows your address, e.g. `https://anime-studio-xxxx.onrender.com`.

Any host that can run Node 18+ or Docker works the same way (Railway, Fly.io, a VPS…). A `Dockerfile` is included.

> Free Render services go to sleep when unused; the first open after a pause takes ~30–60 seconds.
> The characters are ~15 MB each, so the first load of each one needs a decent connection. After that they are cached on the phone.

## 2. Install on your iPhone
1. Open your address in **Safari** (not Chrome).
2. Tap **Share → Add to Home Screen**.
3. Open "Anime Studio" from the home screen. After the first load it also opens without internet (the AI chat needs internet).

## 3. The AI key (the one thing you must provide)
The AI chat uses Anthropic's Claude through **your own server**. The key lives only in the server settings and is **never sent to the phone**.
- Create a key at https://console.anthropic.com → API keys. This is a paid service; each chat message costs a small amount.
- Without a key the app still works: the chat falls back to an **offline mode** that understands common words ("pink hair", "leather jacket", "sit") but is much less flexible. The AI tab shows which mode is active.
- Built-in safety limits: 12 requests/minute and 200/day per visitor, optional `ACCESS_CODE`.

## Run on your own computer (optional)
```
node server/index.js        # needs Node 18 or newer, nothing to install
```
Open http://localhost:8787. For the AI, copy `.env.example` to `.env` and fill in `ANTHROPIC_API_KEY`.
`node tests/run.mjs` runs the automatic checks.

## Good to know (honest limitations)
- Clothing and hair are generated to fit each model's body. It is tested on the four VRoid/pixiv characters and should work on many imported VRM models, but fit on unusual bodies can vary. Models with clothes baked into the body (like Seed-san) can't change outfits; posing, face and body editing still work.
- Imported GLB files need a humanoid skeleton; bones are matched automatically by name (Mixamo, VRM, generic). If a model has no recognisable skeleton, it is refused with a message.
- Tested in desktop Chromium with an iPhone-sized screen, not on a physical iPhone. If something looks off on your phone, tell me the model of the iPhone and what you see.
- Exported GLB uses plain materials (the anime outline/toon shading is not part of the GLB format).

See `CREDITS.md` for model and library licences.
