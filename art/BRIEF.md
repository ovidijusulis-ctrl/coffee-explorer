# the; coffee explorer: visual brief and file contract

Shared by everyone working on the `remake` branch. The app code and the visuals meet only at the file contract below, so each side can work without waiting for the other.

## What this is

A phone-first web app for **the;kokubo**, a hand-roasting specialty café in Kofu, Japan. A customer scans a QR code at the table and, in under a minute, sees how each specialty drink is really made, in the café's own cups and room. It must feel finished enough that the café owner says yes on Sunday Dec 20, and it is also a portfolio piece. The visuals are the point of the project.

## Non-negotiables

- The café's real vessels, modelled faithfully from photos, not redesigned.
- The process is visible: shot and steamed milk into a clear glass so the layers show, then the finished drink in the real cup.
- Pre-rendered only. The site plays images and videos; no 3D in the browser.
- Every drink works with a still image first. Clips are added on top.
- True to specialty coffee: believable crema, microfoam, proportions and pour behaviour.
- No other brands' artwork or lettering on modelled objects (no pitcher stickers, AeroPress lettering, Slayer name). The café's own "the;" mark stays.
- Free tools only. No paid generation services, no paid assets. Do not push, deploy, or touch `main` or Railway.

## Reference photos: `art/refs/` (gitignored, never publish raw)

| File | Use |
|---|---|
| 35_STAGE_VIEW, 34 | The stage view: counter in front, back bar behind. Source for the background layers |
| 31, 32 | The target composition: how a vessel sits on the counter, framing, depth, blur, dark wall above |
| 33, 36 | Same spot, wider / angled. Spare width |
| 20, 27a, 27b | White "the;" cup: side, above, back |
| **37, 38, 39** | **The best references.** The real "the;" cup, filled, on its real saucer, on this counter. 39 also has the back bar behind it: match its light, shadow, blur and cup scale. 37 (layered heart) is the latte art to aim for; its crema colour, fine pores and thin milk lines are the texture target. 39 shows chocolate etching, which suits the mocha |
| 26, 24 | The grey tumbler. These are the SAME vessel; 24 only looks brown because it is backlit. Model one, in the grey of 26, white inside |
| 25a, 25b | Small white pitcher (secondary) |
| 30, 31, 32 | Green steel milk pitcher: model plain green, steel inside |
| 23a | Slayer single-group: polished group head, dark wooden actuator and portafilter handle. Also the real saucers, stacked on top |
| 17a, 17b | Black gooseneck kettle on a black scale |
| 19 | Brewers: glass V-shaped dripper with spiral ribs, glass servers, grey AeroPress |

## The stage

- Frame: **1080 x 1350 (4:5 portrait)**. Camera locked for every still and clip.
- View across the wooden counter to the softly blurred back bar, pitched slightly down as in 31/32, so the surface of the drink (crema, latte art) is readable.
- The upper quarter or so is calm dark wall: the app sets the drink name there in light type. Keep it quiet. The round lamp should stay in frame as the warm accent.
- The browser may crop up to 12% from the top on short phones. Never crop the vessel: keep it within the lower 70%.
- Same vessel scale relationship across all drinks: an espresso cup must look smaller than the latte cup.

## File contract

| File | Spec |
|---|---|
| `media/stage/back.webp` | wall, lamp, pictures, plants. Opaque |
| `media/stage/middle.webp` | back bar cutout, alpha |
| `media/stage/front.webp` | wooden counter cutout, alpha |
| `media/stage/plate.webp` | the three layers flattened at rest, 1080 x 1350 |
| `media/drinks/<id>/cup.webp` | finished drink in its cup. Alpha, 1080 x 1350, aligned to the frame, includes its own contact shadow/reflection |
| `media/drinks/<id>/glass.webp` | the drink's layers in the clear process glass. Same spec |
| `media/drinks/<id>/thumb.webp` | 240 x 240 alpha, the cup (or brewer) cropped for a tile. No shadow spill at the edges |
| `media/drinks/<id>/clip-N.mp4` | opaque, 864 x 1080, 30 fps, H.264 High yuv420p bt709 tagged, +faststart, no audio, 3 to 6 s, under about 900 KB |
| `media/drinks/<id>/clip-N.webp` | first frame of that clip |

- Layers are 1296 x 1620: the 1080 x 1350 frame plus 10% overscan per side. A centred crop equals the frame. Hidden areas behind nearer layers must be painted in so a shift of up to 40 px never shows a hole.
- Stills under about 180 KB, layers under about 250 KB.
- Clips are the same alpha render composited over `plate.webp`, so clip and still line up exactly and can cross-fade.
- `<id>`: espresso, doppio, americano, espresso-tonic, macchiato, cortado, flat-white, cappuccino, latte, mocha, pour-over, aeropress.

## What is in each drink (ml, all "owner to confirm")

| id | Contents, bottom to top as it should read | Finished in |
|---|---|---|
| espresso | 30 espresso with crema | small white cup and saucer |
| doppio | 60 espresso with crema | small white cup and saucer |
| americano | 180 hot water, 60 espresso, thin crema | white "the;" cup and saucer |
| espresso-tonic | ice, 120 tonic, 60 espresso floating on top, bubbles | tall clear glass |
| macchiato | 30 espresso, small spoon of foam (15) | small white cup and saucer |
| cortado | 30 espresso, 30 warm milk, barely any foam | small clear glass |
| flat-white | 60 espresso, 82 milk, 8 microfoam | white "the;" cup and saucer, latte art |
| cappuccino | 60 espresso, 60 milk, 60 foam, visibly domed | white "the;" cup and saucer |
| latte | 36 espresso, 180 milk, 24 foam | white "the;" cup and saucer, latte art |
| mocha | 48 chocolate, 36 espresso, 132 milk, 24 foam | white "the;" cup and saucer |
| pour-over | 240 black coffee, clear and reddish at the edge | white "the;" cup and saucer |
| aeropress | 200 black coffee | grey tumbler |

The small white cup is a smaller sibling of the "the;" cup: the café's real espresso cup was not photographed, so treat it as a placeholder the owner must confirm. For brewed drinks, `glass.webp` shows the brewer on a glass server with coffee in it.

In the process glass, steamed milk and espresso do not stay in hard stripes. Aim for what really happens: a soft gradient where they meet, a distinct foam cap, crema tint at the top.

## Clips, in priority order

1. latte: (1) espresso from the Slayer group into the glass, (2) steamed milk from the green pitcher, layers forming, (3) finished latte in the "the;" cup, with steam and a slow light change
2. pour-over: (1) bloom, (2) slow spiral pour, (3) drip into the server, (4) coffee in the cup
3. cortado, cappuccino, flat-white, then the rest, reusing the latte set
4. aeropress: fill and stir, press, cup
