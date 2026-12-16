# the; coffee explorer

A phone-first guide to how specialty coffee drinks are really made, built for the;kokubo in Kofu, Japan. Customers open it from a QR code at the table, pick a drink, and watch it being made on the café's own counter.

Plain HTML, CSS and JavaScript. No build step, no server, no paid services.

## Run it

```sh
python3 -m http.server 4173   # then open http://localhost:4173
npm test                      # checks the drink logic, both languages and every media file
```

- `?review` shows "Owner to confirm" beside every recipe and bean that still needs the owner's yes.
- `#cortado` opens on that drink, so any drink can have its own link or QR code.
- `?cafe=example` opens the made-up second café.

## Add a café

1. Copy `cafe.json` to `cafes/<name>.json`. Use lowercase letters, numbers and dashes in the name.
2. Change the name, logo, colours, links, languages, drinks and beans. Set `served` to `true` for what is on that café's menu.
3. Put its pictures in `media/` and list them in the file. Anything without a picture is drawn automatically, so a café can go live before its renders exist.
4. Run `npm test`. It names any missing translation, broken path or file that is too big.
5. Open `?cafe=<name>`.

No code changes are needed. To give a café its own site, make its file the `cafe.json` of a copy of this repo.

### What each drink can list under `media`

| Key | What it is |
|---|---|
| `still` | The finished drink, transparent background |
| `glass` | The drink's layers in a clear glass, or the brewer |
| `thumb` | Small picture for the tile |
| `clips` | Ordered list of `{ src, poster, caption }` for "Watch it made" |

Sizes, framing and how the renders are made are in `art/BRIEF.md`.

## Publish on GitHub Pages

1. Push the `remake` branch.
2. On GitHub: Settings, Pages, Deploy from a branch, choose `remake` and `/ (root)`, Save.
3. Wait a minute, then open the address GitHub shows, on a phone, over mobile data.

`main` still holds the old app, which is live on Railway. Publishing `remake` doesn't change it. The printed poster's QR code goes through the QR tracker on Railway, so keep that running until the poster is reprinted.

## Where things are

| Path | What |
|---|---|
| `cafe.json` | Everything about the café |
| `js/logic.js` | Which controls make which drink, amounts, brew taste. Tested, no page code |
| `js/stage.js` | Parallax background, drink swaps, clip playback |
| `js/app.js` | Draws the page |
| `js/strings.js` | Interface words in English and Japanese |
| `art/` | Visual brief and Blender scripts. `art/refs/` and `art/work/` stay off GitHub |
