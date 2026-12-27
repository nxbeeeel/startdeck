# Contributing to Startdeck

Ideas, bug reports and code are welcome.

## Report a bug or suggest something
Open an [issue](https://github.com/nxbeeeel/startdeck/issues). For a bug, say what you did, what you expected and what happened. A screenshot helps. Leave out private details such as email addresses and access tokens.

## Change the code
1. Fork this repository and make a branch.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and pick the folder. There is nothing to build.
3. Make your change and keep it to one thing.
4. Run `node tests/smoke.mjs` and `node tests/features.mjs`. They open a separate, clean Chrome and check the basics, the Bookmarks widget and automatic backups. For now it runs on a Mac with Google Chrome installed.
5. Open a pull request and say what changed and why.

## Please keep
- No tracking, ads or accounts.
- No website access at install. A feature asks only for the sites it needs.
- If something new is saved or sent, update [PRIVACY.md](PRIVACY.md) in the same pull request.
- Only pictures and fonts that are free to share, with the maker credited in the README.

Every change is reviewed before it is merged. By contributing you agree that your work is shared under the [MIT licence](LICENSE).
