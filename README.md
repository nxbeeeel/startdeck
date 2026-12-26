<p align="center"><img src="docs/hero.webp" width="100%" alt="Startdeck, a new tab page for Chrome. The Work page shows a large clock behind a monitor on a dark desk, a to-do list, a focus timer, a search box and a bar of app icons."></p>

A calm new tab page for Chrome. Your apps, widgets, notes and search are there each time you open a tab. It is free and open source, with no account, no ads and no tracking.

[Install](#install) &nbsp; [Privacy](PRIVACY.md) &nbsp; [Contribute](CONTRIBUTING.md) &nbsp; [Report a problem](https://github.com/nxbeeeel/startdeck/issues)

<br>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/modes-still.webp">
  <img src="docs/modes.webp" width="100%" alt="The Work page changing between four wallpapers: a quiet grey desk, city lights at night, a concrete building and a dark desk.">
</picture>

### One page for work, one for time off
Chill and Work each keep their own apps, widgets, wallpaper and clock. Pick from eight wallpapers or use your own photo.

<br>

<img src="docs/layers.webp" width="100%" alt="The clock sits inside the picture: the wallpaper, the time and the monitor shown as three separate layers.">

### Your photo, in three layers
The time sits between your wallpaper and whatever stands in front of it. Add your own photo and Startdeck can find the layers for you. The photo never leaves your computer.

<br>

<img src="docs/widgets.webp" width="100%" alt="Add only what you use: to-do list, focus timer, sticky note, calendar and world clock widgets.">

### Widgets that stay out of the way
To-do lists, notes, a focus timer, world clocks, weather, calendar and app folders. Connect Gmail, GitHub, GitLab, Jira or Pinterest if you use them.

### And also
- **Search:** find your own apps or search the web with the search engine you already use in Chrome. Start typing anywhere.
- **Keep watching:** pick up where you left off on Prime Video, Netflix and JioHotstar.
- **App icons:** paste a link and Startdeck finds the name and icon.
- **Backup:** save your apps, widgets, notes and settings to a file and bring them back on another computer. Your own photos, sign-ins and watch history stay behind.

## Install

Startdeck is not on the Chrome Web Store yet. Until then:

1. [Download the code](https://github.com/nxbeeeel/startdeck/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Press **Load unpacked** and choose the unzipped folder.
4. Open a new tab.

## Privacy

Startdeck installs with no access to any website. A feature asks only for the sites it needs. One optional extra, Better app icons, asks for all websites. You can turn access off again in Settings.

Your settings, notes and apps stay in your browser. It goes online only for things like app icons, weather and the widgets you connect. [Read the full policy](PRIVACY.md).

## Contributing

Ideas, bug reports and code are welcome. There is nothing to build: change a file, reload the extension and open a new tab. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Based on BetterTab

Startdeck is based on [BetterTab](https://github.com/rahul-codes-insta/better-tab) by [Rahul Codes](https://github.com/rahul-codes-insta) and its contributors, used under the MIT licence. Startdeck is a separate project and isn't run or endorsed by them.

## Credits

- Mountains wallpaper: photo by [Daniel Leone](https://unsplash.com/photos/v7daTKlZzaw) on Unsplash. Dusk, Glen and Mist come from BetterTab.
- Work wallpapers, all from Unsplash: Dark desk by [Dillon Shook](https://unsplash.com/photos/TJjTEJt0iHA), Quiet desk by [Suleman Serwar](https://unsplash.com/photos/dBMgANedFno), Concrete by [Mike Hindle](https://unsplash.com/photos/kw_6koaT6F8), City lights by [Leo Okuyama](https://unsplash.com/photos/b8f8Ptbmdu4).
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) and [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (Apache-2.0) power the 3D wallpapers.
- [Open-Meteo](https://open-meteo.com/) provides weather data.
- [Oswald](https://fonts.google.com/specimen/Oswald) and [Inter](https://rsms.me/inter/) fonts (SIL Open Font License).

## Licence

[MIT](LICENSE).
