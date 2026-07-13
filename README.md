# Zoro — a desktop pet that keeps your writing sharp

A tiny pixel-art Zoro who lives in the corner of your screen. He naps, he wanders,
he draws his swords when you make a typo, and he'll fight the odd enemy when you
leave your PC alone. Think of him as a very grumpy, sword-obsessed spellchecker.

Built with Electron. Windows only for now.

![size](https://img.shields.io/badge/size-tiny-6cae3f) ![platform](https://img.shields.io/badge/platform-windows-2f7d34) ![license](https://img.shields.io/badge/license-MIT-blue)

## What he does

- **Sits quietly in the corner** at about 60×60px, blinking and breathing. Small enough to ignore, cute enough not to.
- **Checks your writing.** Open his little dojo (the pencil button), type or paste text, and he underlines spelling and grammar slips. Backed by a full ~274k-word dictionary with real suggestions, plus a curated list of common typos.
- **Nudges you with attitude.** Spot a typo and he draws his sword, points it at you, and tells you to fix it. Click him and he slices the mistake — the word gets corrected.
- **Naps on the taskbar** now and then, sitting slumped with his swords across his lap. Move your cursor near him to wake him.
- **Fights "King"** when your PC has been idle for 30 seconds. Nothing happened.
- **Reacts to what you open.** Jump into Figma and he mutters about designing again; open a terminal and he talks about coding. He only reads the *name* of the app in the foreground — nothing you type outside his own dojo.
- **Draggable, always on top, click-through everywhere else** so he never blocks the rest of your desktop.

## Install & run

You'll need [Node.js](https://nodejs.org) (18+).

```bash
git clone https://github.com/YOUR_USERNAME/zoro-desktop-pet.git
cd zoro-desktop-pet
npm install
npm start
```

He'll appear in the bottom-right corner.

## Build a standalone .exe

To get a double-clickable app you can keep around (no terminal needed):

```bash
npm run build
```

The packaged app lands in `dist/Zoro-win32-x64/`. Run `Zoro.exe` from there, or make a
shortcut to it. From the tray icon you can toggle **Start with Windows** so he shows up
on boot.

## Controls

| Action | How |
| --- | --- |
| Move him | Drag |
| Poke / react | Left click |
| Fix pending typos | Click him while his sword is drawn |
| Menu (fight, nap, hide, quit) | Right click, or the tray icon |
| Open the writing dojo | The ✎ button by his feet |
| Check text from anywhere | Copy it, then hit **Check clipboard** in the dojo |

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl` + `Alt` + `Q` | Quit |
| `Ctrl` + `Alt` + `Z` | Hide / show |
| `Ctrl` + `Alt` + `Home` | Snap him back to the corner |

## A note on privacy

Everything runs locally. The writing checker only looks at text you put in his dojo or
paste in yourself — it does **not** watch what you type in other apps. The app-awareness
feature reads only the process name of the window in front (via a small PowerShell helper),
so he can throw out a line about Figma or your editor. No keylogging, no network calls.

## Project layout

```
main.js            Electron main process — window, tray, click-through, idle timer
preload.js         Bridge + the dictionary/spellcheck engine
index.html         Zoro himself: the pixel sprite, animations, and all the behaviour
watch-active.ps1   Reports the foreground app's name back to the app
assets/            Tray and app icons
```

## License

MIT — do what you like with it. See [LICENSE](LICENSE).
