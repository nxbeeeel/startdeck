# Startdeck

A calm, private new-tab page for Chrome: a big clock, your own apps, and the widgets you actually use.

![Startdeck](assets/screenshot.jpg)

## What it does

- **Clock and wallpaper** – a large clock that can sit behind the hills in your wallpaper, with colours, size and position you choose.
- **3D wallpapers from your own photos** – an on-device depth model puts the clock behind the subject. Your photo never leaves your computer.
- **Your apps** – paste a link and Startdeck finds the name and icon. Drag to reorder.
- **One search box** – for your apps and the web (Google, Claude, ChatGPT, Perplexity and more). Start typing anywhere.
- **Modes** – for example Chill and Work, each with its own apps, wallpaper and clock.
- **Widgets** – to-do, notes, sticky note, Pomodoro, world clock, weather, calendar, events, app folders, Gmail accounts, GitHub, GitLab, Jira and Pinterest.
- **Keep watching** – pick up where you left off on Prime Video, Netflix and JioHotstar.

## Install

1. Download or clone this repository.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Open a new tab.

## Privacy

Startdeck has no server, no analytics and no ads. Your settings, notes, apps, wallpapers and watch progress stay in your browser.

It only goes online for the features you use: app icons, weather from Open-Meteo, the optional depth model from Hugging Face, and the widgets you connect yourself. Sign-in tokens you add stay in your browser and are left out of backups.

Startdeck installs with **no access to any website**. When a widget needs one, it asks for that site only, and you can turn it off again under Settings, Website access.

| Asked for | When |
| --- | --- |
| Gmail | You add the Gmail accounts widget |
| GitHub, GitLab, Jira, Pinterest or your calendar's site | You connect that widget |
| Prime Video, Netflix or JioHotstar | You turn it on under Keep watching |
| Any site | Only if you turn on Better app icons |

## Based on BetterTab

Startdeck is based on [BetterTab](https://github.com/rahul-codes-insta/better-tab) by [Rahul Codes](https://github.com/rahul-codes-insta) and its contributors, used under the MIT licence. Startdeck is a separate project and isn't run or endorsed by them.

## Credits

- Mountains wallpaper: photo by [Daniel Leone](https://unsplash.com/photos/v7daTKlZzaw) on Unsplash. Dusk, Glen and Mist come from BetterTab.
- Work wallpapers, all from Unsplash: Dark desk by [Dillon Shook](https://unsplash.com/photos/TJjTEJt0iHA), Quiet desk by [Suleman Serwar](https://unsplash.com/photos/dBMgANedFno), Concrete by [Mike Hindle](https://unsplash.com/photos/kw_6koaT6F8), City lights by [Leo Okuyama](https://unsplash.com/photos/b8f8Ptbmdu4).
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) and [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (Apache-2.0) power the 3D wallpapers.
- [Open-Meteo](https://open-meteo.com/) provides weather data.
- [Oswald](https://fonts.google.com/specimen/Oswald) and [Inter](https://rsms.me/inter/) fonts (SIL Open Font License).

## License

[MIT](LICENSE).
