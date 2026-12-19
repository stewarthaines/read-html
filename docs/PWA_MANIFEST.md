# Host-provided web app manifest and worker

A published interface of the single-file build, like [PAYLOAD_SLOT.md](./PAYLOAD_SLOT.md): hosting sites depend on the guarantee below, so changes to it are breaking changes.

This document is the spec; per the working agreement, implementation lands as failing tests first (build assertions in both targets), then code.

## The problem it solves

READ.html should be installable as an app (PWA) where it is hosted — but the same single file is also served inside another site's scope (SEED.html's origin serves it at `/READ.html`, alongside the editor's own root-scope PWA), double-clicked from disk, and shipped as book-carrying payload copies. One hardcoded manifest cannot fit all four lives. So the file declares _where_ a manifest would be, and each host decides _what_ it says — or provides none.

## Contract

The built `READ.html` (both targets) carries exactly one manifest link in `<head>`:

```html
<link rel="manifest" href="READ.webmanifest" />
```

- The href is **relative**, so it resolves against wherever the file is served: `/READ.html` → `/READ.webmanifest`; a subdomain root → `/READ.webmanifest` on that origin.
- **The reader repo ships no manifest file.** The hosting site provides `READ.webmanifest` with whatever `start_url`/`scope`/icons suit its origin — or provides nothing, in which case the dangling link is a silent no-op (this is the normal state for `file://` double-clicks and book-carrying payload copies; verify no user-visible error in that state).
- The link must not interfere with the payload slot or any existing head content, and it survives both builds byte-for-byte (asserted alongside the existing `payload-check`).
- App behavior must not depend on being installed; the manifest adds installability, nothing else.

## Worker contract

Installable is not the same as usable offline: an installed reader with no service worker shows the browser's offline error when launched without a network. So the file also declares where a worker would be, on the same terms as the manifest.

- Over http(s), the reader registers `READ.sw.js`, relative, with its scope set to its own path: `navigator.serviceWorker.register('READ.sw.js', { scope: location.pathname })`. At `/READ.html` that is the script `/READ.sw.js` with scope `/READ.html`.
- The explicit scope is part of the contract. Without it the scope would default to the script's folder, which on a shared origin is the host's own root worker's (SEED.html's at readitinabook.com), and the two registrations would replace each other. With it, the reader's worker controls the reader's pages and the host's root worker everything else, since a browser uses the registration with the longest matching scope.
- **The reader repo ships no worker.** A host that provides none gets a rejected registration (a 404, or another page served in its place, which fails on its MIME type); the reader drops the rejection and runs as before. The only trace is a console line in some browsers. From `file://` nothing is registered.
- A host's worker should open the reader page offline (network first, falling back to a cached copy, for any query string) and serve the precached manifest and icons. If it also answers the served-book route at `<scope>/__book/`, the reader uses that route ([SERVED_BOOK.md](./SERVED_BOOK.md)); the reader uses the route only when the page's controller is this `READ.sw.js`.
- The dev server registers nothing; it serves no worker.
- The registration survives both builds and is asserted by `scripts/payload-check.mjs` (the script name appears exactly once in each target).

## What hosts will do with it (informative, not this repo's code)

- **SEED.html's origin** serves a manifest scoped to the reader's own page — `"start_url": "/READ.html"`, `"scope": "/READ.html"`, `"display": "standalone"`, name `READ.html` — nested inside the editor's root-scope PWA (Chromium supports nested scopes; `?book=`/`?catalog=` links stay in scope). It also serves `READ.sw.js`, a worker of its own for the reader, separate from the editor's: it precaches the reader page, manifest and icons, and carries the served-book route under `/READ.html/__book/`.
- **A dedicated origin** (e.g. read.readitinabook.com) serving `/READ.html` does the same; the scope and route follow the page's path, so the contract has one shape.

## Notes

- An installable manifest requires icons; per the no-branding rule (§3.8 of the bootstrap), the icon is a functional necessity, not a mark — hosts should keep it maximally plain (e.g. a monochrome open-book line glyph). This repo ships no icon.
- iOS ignores manifest scope and installs per-page from Safari's share sheet; that already works and needs nothing here. Do not add an `apple-touch-icon` link — it would dangle in every `file://` copy for marginal benefit.
- This changes the shipped file: version bump per the changelog-decides rule, and release-note the new interface.
