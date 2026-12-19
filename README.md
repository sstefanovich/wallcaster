# WallCaster

**Projection mapping for any projector.** Pin animated scenes, photos and video onto walls, boxes, doors and windows, and let the app warp everything to fit. WallCaster runs on your PC and sends the picture to the projector over HDMI as a second display, so it works with any projector that has an HDMI input. Android-based projectors (such as the Anker Nebula range) can also be remote-controlled over ADB.

![The WallCaster editor with the Christmas wall template](docs/screenshots/editor-christmas.png)

## Features

- **Corner-pin mapping:** add a surface for each flat face, then drag its four corners onto the real object. Each surface is warped with a true perspective (homography) transform in WebGL.
- **Masks** black out areas that must stay dark, such as windows or the background around a box. You can feather their edges or invert them.
- **Linked corners:** corners of different surfaces that touch move together, and a dragged corner snaps onto a nearby one. Mapping the faces of a box becomes quick.
- **Join surfaces:** spread one picture across several surfaces, for example two wall panels or the faces of a box.
- **Framing:** zoom, move and rotate the picture inside a surface without moving the surface.
- **A large editor:** zoom and pan the view, and grab corners even outside the projection.
- **Test patterns:** a focus star, an alignment grid, colour bars and per-surface ID patterns.
- **Over 60 animated scenes:** Christmas, Halloween, other holidays, nature, 3D illusions, art homages, self-playing arcade games, and make-your-own signs and messages. Most scenes have settings.
- **Templates** set up a whole display in one click, for example a Christmas wall, presents, a 3D box illusion or an art gallery.
- **Live info:** weather with a forecast, an info board (clock, date, weather and rotating messages), and text read from a file that updates when you edit the file.
- **Your own media:** images, videos, and photo slideshows from a folder.
- **Standalone mode (Android projectors):** record the mapped show as a video, copy it to the projector over ADB and play it there, with no PC needed.
- **Show playlists** cycle themes automatically.
- **Projector control (optional, Android projectors):** remote keys, power, volume, apps, battery, screenshots and a shell over Wi-Fi ADB.
- **Saving:** projects are plain JSON files, and your work is also autosaved.

## Screenshots

| | |
|---|---|
| ![3D box illusion](docs/screenshots/3d-box.png) **3D box illusion:** a light circles a real box and shades each face. | ![Art gallery](docs/screenshots/art-gallery.png) **Art gallery:** framed homages to public-domain painters. |
| ![Arcade](docs/screenshots/arcade.png) **Arcade:** original self-playing games on four surfaces. | ![Halloween](docs/screenshots/halloween.png) **Halloween wall:** see-through scenes layered over a night sky. |
| ![Show all](docs/screenshots/show-all.png) **Show all:** the editor zooms out to reach corners outside the projection. | ![Make your own](docs/screenshots/custom.png) **Make your own:** neon signs and scrolling messages with your own text and colours. |

## Requirements

- A PC running **Windows 10/11**. WallCaster is built with Electron, so macOS and Linux builds should work, but they haven't been tested.
- A projector connected over **HDMI**, set as an **extended** display (Win+P → Extend).
- Optional: **ADB control** needs an Android-based projector with USB debugging turned on. The app can download Google's platform-tools for you.

## Install

### Option 1: build an installer

```bash
git clone https://github.com/sstefanovich/wallcaster.git
cd wallcaster
npm install
npm run dist
```

This creates two files in `dist/`:

- `WallCaster Setup 0.1.0.exe`: an installer, with Start-menu and desktop shortcuts.
- `WallCaster 0.1.0.exe`: a portable app with no install needed.

The builds aren't code-signed, so Windows SmartScreen may warn on first run. Choose **More info → Run anyway**.

Other build scripts:

| Command | Output |
|---|---|
| `npm run dist` | Windows installer and portable exe |
| `npm run dist:portable` | Windows portable exe only |
| `npm run dist:mac` | macOS `.dmg` (must be run on a Mac) |
| `npm run dist:linux` | Linux AppImage |

### Option 2: run from source

```bash
npm install
npm start
```

Requires [Node.js](https://nodejs.org/) 18 or newer.

## Projector setup

1. **Connect over HDMI** and press **Win+P → Extend**. In Windows *Display settings*, set the projector display to its native resolution, or 1280×720, at **100 % scale**.
2. In WallCaster, pick the projector under **Projector display** and set **Resolution** to the same size. The app warns you if they don't match. When a second display is connected, the output window opens on it automatically.
3. **Turn off keystone and auto keystone** on the projector. WallCaster does all the warping, and the projector's own keystone correction only costs sharpness.
4. Use **Full-frame test → Focus star** to focus, then **Alignment grid** to check that the image fills the frame.

### Optional: ADB control for Android projectors

Many smart projectors run Android, including the Anker Nebula Capsule range, XGIMI and many others. With ADB you can control them from the app: remote keys, power, sleep/wake, volume, launching apps, battery level, screenshots and a shell.

1. Turn on developer options:
   - **Phone-style Android** (e.g. Nebula Capsule 1st gen, Android 7): Settings → About → tap **Build number** 7 times.
   - **Android TV / Google TV**: Settings → Device Preferences → About → tap **Build** 7 times.
2. In **Developer options**, turn on **USB debugging** (and **Network/ADB debugging** if it's listed).
3. Enter the projector's IP address and click **Connect**, or use **Find on network**. Accept the "Allow USB debugging?" prompt on the projector.

Older Android versions (7–9) often don't open ADB over Wi-Fi by themselves. Connect a USB *data* cable once, click **Enable Wi-Fi ADB over USB** in the help panel, and then connect by IP. You'll need to repeat this after the projector restarts.

Mapping doesn't need ADB. If your projector can't do it, untick **Projector controls** in the toolbar to hide the panel.

## Mapping workflow

1. **+ Surface** for every flat face (wall panel, box face, door). Drag its corners onto the physical corners while you watch the projection. Corner colours match the test pattern: 1 red top-left, 2 green top-right, 3 blue bottom-right, 4 yellow bottom-left.
2. **Editor view:** scroll to zoom, and drag empty space (or middle-drag) to pan. The buttons at the bottom right are −/+, **Fit** (Ctrl+0) and **Show all**, which zooms out to show corners outside the projection. A surface with corners outside the projection also gets a **Pull corners back inside** button in the Inspector.
3. **Fine-tune:** arrow keys nudge 1 px (Shift 10, Alt 0.25), Tab cycles corners, and Shift+drag moves at ¼ speed.
4. **Boxes and shared edges:** with **Link touching corners** on (Layers panel), drag a corner onto another surface's corner and it snaps there. From then on the two move together, shown by a dashed ring. Hold **Ctrl** while dragging to move one on its own. Dragging a whole surface moves only that surface.
5. **+ Mask** for areas that must stay dark. Double-click an edge to add a point, and right-click a point to remove it. **Invert** blacks out everything *outside* the mask.
6. **Join** surfaces (Inspector → Join → Group A, B…) to spread one picture across them. Changing the content of one joined surface changes all of them.
7. **Pick content** for each surface: test patterns, colours, scenes, or your own images, videos and photo folders.
8. **Frame the content:** Inspector → *Framing the content* has Zoom, Move and Rotate for the picture inside a surface. You can also **Alt+drag** inside a surface to slide its picture, and **Alt+scroll** to zoom it.
9. **Show time:** untick **Guides on projector** (or press **G**) to hide outlines, **lock** your surfaces, and **save** (Ctrl+S). Press **B** for a quick blackout.

Indoor tips: dim the room lights, because projectors are easily washed out. A matte white or light-coloured wall works best. Black areas give off no light, so the edge of the projector's image disappears. Light-coloured or white-wrapped boxes show colours best.

## Content

Pick scenes from **Content** in the Inspector. Most have settings (colours, text, speed, background…). Scenes with **Background → See-through** can be layered over a full-wall scene.

| Group | Scenes |
|---|---|
| Christmas | Snowfall, Garland, Window view, Christmas tree, Greeting banner, Santa's sleigh, Twinkling lights, Icicle lights, Gift wrap, Candy cane stripes, Wreath, Cozy window, Christmas show |
| Halloween | Jack-o'-lantern (classic/happy/scary), Spooky night, Floating ghosts, Eyes in the dark |
| Holidays | Fireworks, Floating hearts, Menorah (choose the night), Falling leaves |
| Nature | Waterfall, Aquarium, Fireplace, Northern lights |
| 3D illusions | Hollow room, Infinite tunnel, Neon edge trace, Moving light on a box, Build & crumble, Liquid fills the box, Pop-out blocks, Colour cascade, Floating spinning cube, Wall shatters, Neon mountains flyover, Vortex, Liquid wall, Flipping tiles, Warp speed, Hologram scan |
| Art | Homages in the style of public-domain painters: water lilies (after Monet), swirling starry night (after Van Gogh), great waves (after Hokusai), magic squares (after Klee), primary grid (after Mondrian), concentric circles (after Kandinsky), sketchbook (after da Vinci). Each can have a gold, black or wood picture frame. |
| Arcade | Original self-playing games: Brick breaker, Snake, Neon paddle rally, Pixel platform runner, Space shooter, plus an attract screen with your own title and high scores. Optional CRT scanlines. |
| Make your own | Scrolling message (LED / neon / ticker), Neon sign, Countdown / clock, Colour wash, Confetti & particles, Scrolling pattern, Animated title. Use `\|` in text for a new line. |
| Live info | Weather (now, or now plus the next days; °F or °C), Info board (clock, date, weather and rotating messages), Text from a file (one line at a time, a scrolling ticker, or every line at once) |
| Shows | Theme show playlists that cycle the scenes above automatically |

**Templates** (toolbar → *Add template*): Christmas wall, Christmas presents, Halloween wall, 3D box illusion, Art gallery wall, Hole in the wall, Waterfall over two panels. They are laid out on a 1280×720 frame and scaled to your resolution. Drag each surface onto your objects, and delete the ones you don't need.

**3D illusion tips**
- *Hollow room* and *Infinite tunnel* make a flat wall look like it opens up. Map them onto a rectangle and mask around it.
- For *Moving light on a box*, tell each face which way it points (top / front / left / right). A light then circles the box and shades each face, so a plain cardboard box looks lit. Try the **3D box illusion** template.
- *Neon edge trace*, *Colour cascade*, *Build & crumble* and *Liquid fills* coordinate across surfaces in layer-list order. Reorder the layers to change the sequence.

### Live info

- **Weather:** type a city in the Inspector, for example `Denver, CO` or `London`. Latitude and longitude such as `39.74, -104.99` also work. Forecasts come from [Open-Meteo](https://open-meteo.com/), which is free and needs no account. Only the place you type is sent, and the forecast refreshes every 15 minutes. If the internet drops, the last forecast stays on screen.
- **Text from a file:** choose a `.txt` file with one message per line. Lines starting with `#` are skipped. Edit and save the file in any editor, and the wall updates within a few seconds. You can even keep the file in a synced folder (OneDrive, Dropbox) and update it from your phone.
- **Info board:** a clock and date, today's weather (if you enter a city), and messages that rotate. Type the messages in the Inspector, separated by `|`, or read them from a file.

### Photo slideshows

Choose Content → **Photo slideshow (folder)…** and pick a folder. Every picture in it is used, including subfolders, up to 2,000. For a Google Photos album, use the album menu → *Download all*, then unzip it.

- **Layout:** one photo at a time, a grid of 4, or scattered polaroids.
- **Surfaces → Different photos on each:** every surface using the folder shows a different picture. **Use this slideshow on every surface** copies it to all of them.
- **Transition:** slow zoom & pan, crossfade or cut. **Order:** shuffle or by file name.
- **Reload** picks up newly added photos. Photos are shrunk on loading (longest side 1280 px), and phone-photo rotation is respected.

## Standalone show (no PC)

For Android projectors you can control over ADB. In the **Standalone show** panel (left side, with *Projector controls* on):

1. Map your surfaces and choose content as usual.
2. Pick a **Length** (30 seconds to 30 minutes) and a **Size**. Use your projector's native resolution, or 720p.
3. Click **Record & send**. WallCaster records the show in real time (keep the window open), copies it to the projector's `Movies/WallCaster` folder and opens it in the projector's video player. Click **Record & save…** to keep a copy on the PC instead.

Turn on **repeat** in the projector's video player to loop the show. Later you can start it from the projector's own gallery or file manager, with no PC at all. The video is VP8 WebM, which every Android version since 2.3 can play.

The recording is a snapshot. Live info (clock, weather, text files) stays as it was when recorded, and photo slideshows show only the photos that came up during the recording.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| Drag corner / inside a surface | Move a corner / the whole surface |
| Shift + drag | Fine movement (¼ speed) |
| Ctrl + drag corner | Move a corner without the corners linked to it |
| Arrows | Nudge 1 px (Shift 10 px, Alt 0.25 px) |
| Tab / Shift+Tab, 1–4 | Next / previous corner, corner N |
| Scroll · drag empty space | Zoom · pan the editor view |
| Ctrl+0 · Ctrl +/− | Fit view · zoom view |
| Alt + drag · Alt + scroll | Move · zoom the picture inside a surface |
| Double-click mask edge · right-click point | Add · remove a mask point |
| H · G · B | Hide layer · guides on projector · blackout |
| Esc · Del | Deselect · delete point or layer |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+D · Ctrl+S · Ctrl+O | Duplicate · save · open |

## Troubleshooting

- **The output opens on the wrong screen:** choose the projector under *Projector display*.
- **The picture is offset or cropped:** the app's *Resolution* doesn't match Windows' resolution for the projector, or Windows scaling isn't 100 %.
- **Fine lines look soft:** many small projectors have low-resolution panels (often 854×480) and scale the image down. That's the hardware, not the mapping.
- **ADB won't connect:** check that USB debugging is on and that the PC and projector are on the same network. On older Android, use *Enable Wi-Fi ADB over USB* after every projector restart.
- **Scenes stutter:** reduce the number of animated surfaces, or use a lower output resolution.

## Project structure

| Path | Purpose |
|---|---|
| `main.js` | Electron main process: windows, display handling, IPC, file dialogs |
| `preload.js` | The safe bridge (`window.api`) between the UI and the main process |
| `lib/adb.js` | ADB wrapper: connect, keys, info, apps, screencap, LAN scan, platform-tools download |
| `src/renderer.js` | WebGL mapper: per-surface homography warp, feathering, masks, framing, guides |
| `src/patterns.js` | Content registry, test patterns, colours and demo effects |
| `src/themes/*.js` | Themed scenes (`fx.js` has the shared drawing helpers, `shows.js` the playlists) |
| `src/slideshow.js` | Photo slideshows from a folder |
| `src/control.*` | Editor UI, inspector, templates |
| `src/output.*` | Full-screen projector output window |

### Adding your own scene

Scenes are plain Canvas 2D functions registered in `src/themes/`:

```js
def('my-scene', 'My scene', 'My group', (ctx, w, h, t, info) => {
  // draw one frame: t = seconds, info = { label, color, index, count, params }
  ctx.fillStyle = info.params.color;
  ctx.fillRect(0, 0, w, h * (0.5 + 0.5 * Math.sin(t)));
}, true /* animated */, {
  params: [{ key: 'color', label: 'Colour', type: 'color', default: '#ff3366' }],
});
```

Add the file as a `<script>` in both `src/control.html` and `src/output.html`. Parameter types are `select`, `number`, `text` and `color`.

## Notes

- The art scenes are original works *in the style of* public-domain painters. They are not reproductions.
- The arcade games are original designs and don't use any existing game's characters, art or levels.
- WallCaster is an independent project and isn't affiliated with Anker, Nebula or any projector maker. Product names are mentioned only to describe compatibility.

## License

[MIT](LICENSE)
