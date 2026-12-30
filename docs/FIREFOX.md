# Firefox: trial note

**Not tried in a live Firefox** (there was none on the build machine). This is from reading the code. There is no Firefox build and none goes in a release.

To try it: copy the folder, and in the copy's `manifest.json` replace the `background` block with `"background": { "scripts": ["js/background.js"], "type": "module" }`, remove `favicon` from `permissions` and `minimum_chrome_version`, and add `"browser_specific_settings": { "gecko": { "id": "startdeck@local", "strict_min_version": "128.0" } }`. Then open `about:debugging`, This Firefox, Load Temporary Add-on.

**Expected to work:** the new tab, clock, wallpapers, apps, notes, to-do and most widgets.

**Will not work as it is**
- Icons that come from Chrome's own cache (`_favicon`): Firefox has no such address, so the Bookmarks widget and saved pages show no icons.
- Chrome's background "service worker": hence the manifest change above.

**Unsure until tried:** search with the browser's engine, the Gmail widget, Pinterest sign-in, Keep watching, automatic backups, the permission questions, and the new version notice.
