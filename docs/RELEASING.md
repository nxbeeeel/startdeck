# Releasing Startdeck

1. Change `version` in `manifest.json`.
2. Write `release-notes/v<version>.md`.
3. Merge to `main`.
4. Tag that commit `v<version>` and push the tag.

GitHub then runs every test, builds both zips and makes the GitHub release. The Chrome Web Store step waits for the owner to approve it in the Actions tab. After that it uploads the zip and submits it for review. Google still reviews every version.

It stops if a test fails, the tag and `manifest.json` disagree, the notes are missing, another version is still in review, or the store shows a policy warning. It never cancels a review. Running it again is safe.

**Do by hand on the developer page:** store text, pictures, and the privacy answers. If a version adds a permission, fill in its reason there before approving.

To check a branch without releasing, run the Release workflow on that branch. It only tests and builds.

## Settings
Repository variables: `CWS_PUBLISHER_ID`, `CWS_ITEM_ID`, `GCP_WORKLOAD_PROVIDER`, `GCP_SERVICE_ACCOUNT`. None is secret. There is no stored key: Google trusts only this repository's `chrome-web-store` environment, and gives it a token that lasts 15 minutes.
