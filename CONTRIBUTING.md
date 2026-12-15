# Contributing to PromoBase

Thanks for helping. PromoBase is small on purpose, so a few rules keep it that way.

## Workflow

- One pull request per change. `main` only changes by merging a reviewed pull request, and CI must be green.
- Run `npm run check` before every commit (lint, type check, format, unit tests, build). Changes to `tools/` also need `npm run test:tools`.
- A change to what the popup or library does comes with a browser check in `tests/browser` (see its README). Add the `browser-checks` label to the pull request to run them before merging; they also run on every push to `main`.
- Requirements (PB-xxx) and decisions (D-xxx) are in [`docs/`](docs/README.md). Mention the IDs a change implements in its commits, pull request and test names.
- Never commit secrets, signing keys or real promo codes. Test data is made up, and example sites use reserved names such as `example.org` or `shop.example`.

## Code layout

- Logic lives in pure modules under `src/domain`: no `chrome.*`, and the current time is passed in.
- Chrome is only called from `src/platform`, behind small interfaces that tests can replace.
- Every logic module has its unit tests next to it (`name.test.ts`). `tests/` holds checks that belong to no single module: the manifest, the service worker's imports, the store listing and images, and stored data compatibility.
- A new production dependency needs a licence file: the build writes `THIRD_PARTY_NOTICES.txt` into `dist/` from every bundled package and fails without one.
- Permissions: the narrowest that work, added only in the change that first uses them, with a matching change to `tests/manifest.test.ts`.

## Changing stored data

People keep their codes across updates, and an update can never ask them to start over. Anything that changes the shape of what PromoBase saves in `chrome.storage.local` (a field added, removed, renamed or given a new meaning, or a new top-level key) follows this checklist in the same pull request:

1. Increase `SCHEMA_VERSION` in `src/domain/stored-state.ts`.
2. Add a migration from the previous version in `parseStoredState`, with unit tests. A migration only reshapes data; it never drops a code.
3. Add the frozen files for the new layout: `tests/fixtures/stored-state-vN.json` and `tests/fixtures/export-vN.json`, using every field, and pin their SHA-256 in `tests/stored-data-compatibility.test.ts`. Update the pinned field list there.
4. Never edit an older frozen file. Each one is a promise that data saved by that version still loads.
5. Decide what an older build does with the new data, and note it in the pull request. Today an older build shows its "cannot read" notice and leaves the data untouched (D-042), so a rollback hides the codes until the fixed version ships, but loses nothing.

`tests/stored-data-compatibility.test.ts` enforces steps 1, 3 and 4: changing the record type without them fails the type check or the tests.

Data kept only for the browser session (`chrome.storage.session`: the popup draft and visit state) is cleared when PromoBase updates, so it needs no migration; it must still never break when it cannot be read.

## Icons and store images

Icons and the store tile are drawn by `tools/draw-icons.py`, so they carry no third-party art and no metadata. Every PNG in the repository is checked for metadata by `tests/store-listing.test.ts`.

## Dependency updates

Dependabot (`.github/dependabot.yml`) proposes version updates once a month: one pull request per ecosystem (npm, GitHub Actions, the Python tools) for minor and patch releases, and one per package for a major release. A version has to be a week old before it is proposed. Security updates come as soon as an advisory is published. When reviewing one:

- npm pull requests carry the `browser-checks` label, so the browser checks run on them; read the release notes of anything the extension bundles (React, tldts).
- The week's wait covers only the versions a pull request names, and security updates skip it altogether. Packages that come with them are resolved afresh and can be hours old: #31 named tldts 7.5.5, which brought tldts-core 7.6.4, published 27 hours before the pull request. So for what the extension bundles, compare the package lines of `dist/THIRD_PARTY_NOTICES.txt` (for example `tldts-core 7.6.4 (MIT)`) between main and the branch after `npm run build`, check how old a new version is with `npm view <package> time`, and read what changed in it.
- A tldts update brings a newer Public Suffix List. It changes the site derived for codes saved from then on, never a saved one (D-070).
- TypeScript is held at 6.0.x (D-040); Dependabot ignores 6.1 and later until the pin is lifted.
- For the Python tools Dependabot leaves `tools/requirements.txt` alone while it allows the new release (`increase-if-necessary`), so minor and patch updates never raise the lower limit. A new Pillow major is outside `<14`, and its pull request may raise the lower limit as well: check what Python that version needs against where the tools run (D-131).
- Chrome for Testing and the tool that installs it are pinned in `.github/workflows/browser.yml` and moved by hand.
