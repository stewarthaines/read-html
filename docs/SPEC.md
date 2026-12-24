# READ.html — feature spec

Living acceptance criteria, extracted from and subordinate to `docs/BOOTSTRAP.md` (the founding spec). Every feature lands as: (1) acceptance criteria here, (2) a failing e2e or unit test, (3) implementation to green.

## A chapter's sections beside the text (post-0.16)

A long chapter in scrolled view gives the reader no map of itself: a family history with a dozen sections to a chapter, say. With the contents pinned and room to spare, the chapter's sections are listed beside the text, and choosing one goes there. "Chapter" here is one file of the book's reading order: a contents entry whose text spans several files gets a list for each file.

Accepted when (e2e: `e2e/section-outline.spec.ts`; unit: `tests/outline.test.ts`):

- In scrolled view with the contents pinned, a chapter with two or more addressable h2/h3 headings shows them in a navigation landmark named Sections, at the inline end of the interface (opposite the contents), in document order, h3 entries indented. A heading is addressable when it has an id, or when it opens (is the first element of) a `<section>` with an id, as djot and pandoc write sections; it then goes by the section's id. h1, other levels and headings that are neither are not listed. It stays put while the text scrolls, and a long list scrolls within itself.
- An entry's label is the heading's text, whitespace collapsed, without footnote reference marks (`epub:type="noteref"`, `role="doc-noteref"`); a heading with no text uses its `aria-label`, and one with neither is left out. Labels take their direction from their own text.
- A heading the book's markup hides (`hidden`, or inside `aria-hidden="true"`) is left out. Where headings share an id, only the first is listed (the one the id reaches).
- Choosing an entry brings that heading to the top of the view, or as near as the chapter's end allows, and offers Back, which returns to where the reader was. Choosing the same entry twice adds one Back step.
- Moving to another chapter replaces the list with that chapter's sections, or removes it if the chapter has fewer than two.
- The list is not shown in paginated view, for fixed-layout books, or while the contents are not pinned; switching to scrolled view shows it without a reload. It is shown only where the text beside it keeps at least 600px (foliate's scrolled text is the book's width less a 7%-based gutter each side, up to 720px), so about a 1250px window at the default font size; resizing shows or hides it. The text may move sideways as it appears or goes.
- Every entry is reachable and operable by keyboard.
- Out of scope: marking the section being read while scrolling (wanted later); headings other than h2/h3; an outline in paginated view; a control to hide it other than unpinning the contents.

## Share a book's link (post-0.14)

Installed as a home-screen app, the reader has no address bar, so the `?book=` link of an open book could not be copied to send to someone.

Accepted when (e2e: `e2e/share.spec.ts`; unit: `tests/share.test.ts`):

- While a book opened from a URL (`?book=`, a catalog, or one stored with its source URL) is showing, the settings dialog offers Share link beside Download. A book with no source URL (opened from disk, an embedded payload) offers none.
- The link is this reader's own address with the book's `?book=` and nothing else: no reading place, no other query, no fragment. It opens the book at its start. The book URL is carried as typed, escaped as the address bar's (`queryValue`).
- Where the browser has a share sheet (`navigator.share`), Share link opens it with the link. Elsewhere it copies the link to the clipboard and says so. Dismissing the share sheet is not an error and says nothing; a copy that fails says the link could not be copied.
- Accessibility: the button has an accessible name (Share link) and the result is announced; the settings dialog's axe check still passes.

## Swiping fixed-layout pages (post-0.14)

On an iPad or a phone a reflowable book turns its page with a swipe, but a fixed-layout book did not: the only way on was the toolbar's small Previous and Next buttons. A picture book, comic or photo album should swipe like any other book. A fixed-layout page can also be the book's own interactive surface (a canvas to draw on, an instrument, a 3D model to turn), where a horizontal drag is the book's gesture, and the book keeps it, as it does in Apple Books and Lis-a.

Accepted when (e2e: `e2e/fxl-swipe.spec.ts`):

- In a fixed-layout book, a swipe on the page turns it: a swipe towards the left goes right and a swipe towards the right goes left, the same physical mapping as the arrow keys (§3.3), so a right-to-left book and a two-page spread turn the right way. The page turns once the finger lifts, with the same transition as the toolbar's Previous and Next; it does not follow the finger.
- A swipe is one finger, mostly horizontal, over a minimum distance, lifted within a short time. A second finger at any point (a pinch) cancels it; a vertical or short drag does nothing.
- A gesture the book claims is the book's: the reader does not turn the page on it. The book claims it by cancelling (`preventDefault`) the gesture's `touchstart` or `touchmove`, however late the book's script started listening. Apart from the native controls below, nothing else claims it, as in Apple Books: not cancelling a pointer event or a `touchend` (a drawing library cancels every `pointerup` on the page), and not a restrictive `touch-action` (a page sets `touch-action: none` to stop zoom and scrolling inside itself, and still turns on a swipe). With scripts off nothing in the book can cancel an event.
- A gesture that starts on something the browser drags itself is the book's too: a native control (a slider, a text field, a media player's controls, an editable area) or anything inside an area that scrolls sideways.
- While the browser itself is zoomed in on the reader, a swipe moves the zoomed view as the browser does and never turns the page.
- There are no tap regions for turning the page on a touch screen: a tap on a fixed-layout page belongs to the book (and to the picture viewer). The toolbar's Previous and Next, and the keys, still page.
- Swiping is a touch convenience beside the toolbar and keys, which remain the keyboard and screen-reader route; nothing changes for assistive technology.
- Reflowable books keep the engine's own swiping, unchanged.
- Out of scope: the page following the finger while dragging, edge taps on touch screens, and swipes that start in the letterbox beside the page (decided 2026-12-09 after device use: a swipe belongs to the page).

## The library bar stays put (post-0.13)

A long collection or catalog scrolled the library's bar (back, Sources, title, Settings) off the screen.

Accepted when (e2e: `e2e/library.spec.ts`):

- In the library and in a catalog, the bar stays at the top of the window while the content scrolls under it. The page itself scrolls, as before.

## Download progress everywhere (post-0.13)

A book downloading from a catalog, or updating, showed only a disabled button reading "Downloading…" or "Updating…", and an automatic update showed nothing until the new version appeared. On a slow connection a large book looked stuck.

Accepted when (e2e: `e2e/catalog.spec.ts`; unit: `tests/fetch-progress.test.ts`):

- Progress is a native bar beside a short text saying what is happening. When the server says how large the book is, the bar fills and there is no number. Otherwise the bar moves without filling, with the megabytes read so far beside it, so a slow download can be told from a stuck one. (The same pattern as SEED.html's, whose `src/styles/design-language.md` holds the reasoning.)
- A button says what is happening ("Downloading…", "Updating…") and is disabled meanwhile. It never shows an amount: a label rewritten at every step resizes the button.
- A catalog entry shows its bar in place of its summary, and the summary's space is kept. Several entries can download at once, each with its own bar.
- While the open book is updating, by its Update button or automatically, the reader shows a status line "Updating the book…" with the bar. The settings dialog's Update button is disabled and the bar is under it, on a plain ground rather than the notice colour, which means an update is waiting. The line goes when the new version opens or the update fails.
- The status text is announced once. The bar and the amount are hidden from assistive technology, so their steps are not announced.
- `?book=` links show the same bar in their status line.

## Books that follow a catalog's builds (post-0.13)

An author testing a book on a device sends a new build to their catalog from the editor, picks up the phone, and wants the new build in front of them. Going back to the library to trigger the update check, opening the book, and pressing Update in its settings is three steps every round. A reader of someone else's book still wants to be asked first.

Accepted when (e2e: `e2e/catalog.spec.ts`; unit: `tests/saved-catalogs.test.ts`):

- Each saved catalog has a second toggle beside "Trust books from this catalog": "Update books from this catalog automatically", off by default, shown only on the active catalog as trust is, and persisted with the saved catalog.
- The update check (see "Updates from catalogs") also runs whenever the page becomes visible again, including while a book is open.
- When the open book has an update offered by a catalog with automatic updates on, the reader takes it without asking, exactly as its Update button does: the new version replaces the held copy and reopens at the same fraction, and consent given to the old copy carries over. This happens when the check finds the offer while the book is open, and when a book with such an offer is opened, once its first page is showing.
- An automatic update of a given version is tried once. If it fails, the settings button keeps its mark and the settings dialog's Update stays available.
- Books that are not open are not downloaded automatically; their library covers carry the update badge as before. Updates offered by catalogs without the toggle behave as before.

## Page edges for the mouse, and keys a book keeps (post-0.12)

On a desktop the toolbar's Previous and Next buttons are small and far from the text. The blank margin either side of the book is a large, easy target for turning the page. And a book that runs a game or other interactive page (a PuzzleScript puzzle) needs the arrow keys for itself.

Accepted when (e2e: `e2e/page-edges.spec.ts`, `e2e/scripts.spec.ts`):

- Where the pointer can hover and is precise (`(hover: hover) and (pointer: fine)`), the blank band either side of the book turns the page when clicked: the left band goes left and the right band goes right, the same physical mapping as the arrow keys (§3.3). At rest the bands show nothing; under the pointer a band is tinted, shows a chevron, and the cursor becomes a pointer.
- A band covers only space the book leaves blank, so a click on the book's content never turns the page. For a paginated book the band runs from the edge of the reading area to where the text column starts (the paginator's outer margin and the section's own side padding); for a fixed-layout book it is the letterbox beside the page or spread. Bands are measured again on every page turn and resize.
- A band narrower than 2rem is not shown (a fixed-layout page that fills the window's width, a very narrow window); the toolbar buttons and keys still page. No bands in scrolled flow, or on touch-only screens, where a fixed-layout book turns its page with a swipe instead (see "Swiping fixed-layout pages").
- The bands are a mouse convenience that duplicates the toolbar's Previous and Next buttons, which remain the keyboard and screen-reader route: the bands are hidden from assistive technology and out of the tab order, and clicking one leaves focus where it was.
- A key the book's own script handles (cancels with `preventDefault`) is the book's: the reader does not page on it, however late the book's script started listening. Keys the book leaves alone page as before. With scripts off nothing in the book can cancel a key.

## A picture fullscreen, with zoom and pan (post-0.11)

A photograph or scan in a book (a certificate, a map, a family photo) is often too small on the page to read. Tapping it shows it alone, as large as the screen allows, to zoom into and move around.

Accepted when (e2e: `e2e/picture.spec.ts`):

- Tapping or clicking a picture in the book (`<img>`, or `<image>` in SVG) opens it fullscreen over the reader, one picture at a time, fitted to the screen. Not opened: a picture inside something the book makes tappable — a link (followed as before), a button, a label, an element with `role="button"` or an `onclick` attribute, or a §8 audio clip span (`span.clip`) — a picture whose tap the book's own script cancels (`preventDefault`), and a picture shown smaller than 64 CSS pixels on both sides (an icon or ornament). A scripted book's other pictures open like any book's, scripts on or off.
- Zoom: pinch on a touch screen; the wheel or a trackpad pinch around the pointer; Zoom in and Zoom out buttons, and the `+` and `-` keys. Double-tap or double-click switches between fitted and zoomed in. Zoom runs from fitted up to four times fitted or twice the picture's own pixel size, whichever is larger.
- Pan: when zoomed, drag with one finger or the mouse, or use the arrow keys. The picture cannot be moved off the screen.
- Closing is explicit: the Close button or Escape. A tap beside the picture does nothing. Closing returns to the same page, with focus back on the reader.
- The view is a modal dialog named by the picture's alt text (or "Picture"); its buttons have accessible names, focus starts on Close, and the reader behind it is inert. It covers the reader's own area rather than the browser's top layer, since Chrome on iPad places top-layer dialogs under its toolbar.
- Out of scope: moving to the next or previous picture, captions, and saving the picture.

## Back to where you were, and non-linear chapters (post-0.11)

A link in the text can lead into a chapter outside the reading order (a notes or research chapter, `linear="no"`), which usually has no contents entry and no link back. The reader needs one plain way back, and the contents should not claim the reader is in a chapter they are not.

Accepted when (e2e: `e2e/back.spec.ts`):

- Following a link in the book, or choosing a contents entry, offers a Back button in the toolbar. Back returns to the page the reader was on before that move (paging since then does not add steps), and each further Back undoes one earlier move. With nothing to go back to, the button is not shown. Opening a book, paging and a place link's own opening position add no step.
- Following a link in the book moves focus to where it leads: the element the link's fragment names (made focusable with `tabindex="-1"` if it is not already), or the chapter's body for a link to a whole chapter, so a keyboard or screen-reader user carries on from there rather than from the link left behind.
- Back from a followed link returns focus to that link as well as to its page, so a reader goes on from the note marker they left. Back over a contents jump or other move restores the page only.
- While a non-linear chapter that has no contents entry of its own is shown, no contents entry is marked current. A non-linear chapter with its own entry marks that entry as usual, and linear chapters are unchanged.
- Out of scope: a Forward button, and tying these steps to the browser's own Back, which belongs to the catalog (see "A catalog keeps its address").

## Contents pinned by default on a wide screen (post-0.11)

A first-time reader on a wide screen sees the book's contents beside it, without finding the pin. Pinning stays a reading mode the reader can turn off, kept across books.

Accepted when (e2e: `e2e/toc.spec.ts`; unit: `tests/settings.test.ts`):

- The pin choice has three states: pinned, unpinned, or not chosen. Not chosen counts as pinned. It is stored as `tocPin` (`'pinned'` or `'unpinned'`; absent means not chosen) in the settings record.
- A reader who has not chosen sees the contents pinned beside the book whenever the window is wide enough to pin (unchanged: at least 50rem), and the drawer on a narrower window, as before.
- Pinning from the drawer stores pinned; closing the pinned column stores unpinned. Either survives reloads and other books.
- Settings saved before this carry `tocPinned`: `true` reads as pinned; anything else reads as not chosen, since a saved `false` cannot be told apart from never having chosen. The old field is dropped on the next save.

## A catalog keeps its address, and Back returns to it (post-0.11)

Supersedes the deep-link rule that `?catalog=` is cleared from the URL: a catalog being browsed is as shareable as an open book.

Accepted when (e2e: `e2e/catalog-address.spec.ts`):

- While a catalog is browsed, the address carries `?catalog=<its root URL>`, encoded exactly once, however it was opened (a `?catalog=` link or the sources pane). Moving within the catalog's own feeds keeps the root. Reloading reopens it. Returning to the library returns the bare address. These changes use `history.replaceState`.
- Opening a book from a browsed catalog adds a history entry (`history.pushState`) whose address is the book's (`?book=…` where it has a source URL). Back closes the reader, saving the position as on any close, and shows that catalog again with its address. The reader's own Library button does the same as Back for such a book. Forward from the catalog reopens the book.
- A book opened any other way (library, picker, `?book=` link, embedded payload) adds no history entry, as before, and its Library button returns to the library.

## Links to a place in a book (post-0.11)

A `?book=` link can carry a fragment naming a place in the book, so a link written in an email opens at a chapter, a section or a figure. Links are written by hand for now; no control in READ.html or SEED.html creates them (a later feature).

Why this shape: a link names the book's own ids, not a reading position, because books shared as living copies are updated and a position stops matching when the text shifts. The short form is EPUB's own internal href (`wells_research.xhtml#letter`) shortened and written without a second `#`, so it fits in a URL fragment and can be read and typed. EPUB CFI is the standard for an exact spot in one edition (bookmarks, highlights, the saved position); its chapter step is the spine position, and foliate only uses an id for that step when the spine entry has one, which SEED.html's do not, so a chapter inserted in a new edition sends every later CFI to the wrong chapter. A CFI is still accepted, since foliate parses it already. Other schemes considered: Readium Locators (href plus fragment, in JSON, not a URL), Text Fragments (quote-based, browsers apply them only to top-level pages), Web Annotation selectors (barely implemented as IRIs), Media Fragments (media and image regions, not document places).

Accepted when (e2e: `e2e/place-links.spec.ts`; unit: `tests/place-link.test.ts`):

- Three fragment forms are read from a `?book=` link: `#<chapter>` opens at the start of that chapter; `#<chapter>/<element-id>` opens at the element with that id in that chapter (a heading, a section, a figure, anything with an id); `#epubcfi(…)` opens at that CFI. Fragment parts are percent-decoded once.
- `<chapter>` is a spine item's file name without its extension, matched in whatever folder the file sits in. A name that matches no spine item, or more than one (same file name in different folders), is not found. An element id is looked up only within the named chapter.
- The link's place wins over the saved reading position on that open, including when the `?book=` URL matches a stored book (which opens with no download, as before). From there, the position is saved as usual.
- A place that is not found (unknown chapter, ambiguous name, unknown id, unresolvable CFI) opens the book where it would have opened without the fragment, and a short note says the linked place was not found. Nothing silently lands somewhere else.
- A new fragment while the same book is open (a pasted link differing only after `#`, a `hashchange`) moves to that place without reloading the book.
- Once used, the fragment is dropped from the address, leaving `?book=<source URL>` as before (`history.replaceState`), so a reload reopens at the reader's current position rather than back at the link.
- A fragment on a link that fails to open the book changes nothing about the existing failure (bare address, error shown).
- Out of scope: fragments without `?book=` (library opens, picker, embedded payload), and any interface for copying a link.

## Deep links keep their address, with progress (post-0.7)

Accepted when (e2e: `e2e/catalog.spec.ts`; unit: `tests/fetch-progress.test.ts`):

- While a `?book=` link downloads, a status line above the library shows progress: a bar that fills when the response carries a `Content-Length`, a moving bar and the running size otherwise. When the download ends it reads "Opening the book…" until the reader replaces the library. The line is a live region (`role="status"`), and an error replaces it.
- While a book is open, the address carries `?book=<its source URL>`, encoded exactly once, for any book whose source URL is known: a `?book=` link, a catalog download, or a library copy of either. A book with no source URL (picker, drag-drop, embedded payload) leaves the bare address. Closing the reader returns to the bare address. Address changes use `history.replaceState`, so the back button behaves as before.
- A `?book=` link whose URL matches a stored book's source URL opens that stored copy at its saved position, with no download (and so offline). Only a URL no stored book came from is fetched. Replacing a stored copy with a new version at the same URL means deleting it first.
- A `?book=` link that fails leaves the bare address and shows the error, as before.

## Download a book (post-0.1)

Accepted when (e2e: `e2e/download.spec.ts`; unit: `tests/download.test.ts`):

- Each library card has a download control that saves the book's stored bytes to disk — **byte-identical to what was imported** (bytes are content-hashed and never transformed).
- The saved filename is the original: `File.name` for picker/drag-drop imports, the decoded acquisition-URL basename for catalog/`?book=` downloads. Both flow through `importBook`, which now persists `fileName` on the record (and backfills it onto pre-0.1 records on re-import).
- Where no filename was captured (embedded-payload books, pre-0.1 records), the name falls back to a sanitized title with an `.epub` extension.
- Accessibility: the control has an accessible name (`Download <title>`); the library axe check still passes.

## Embedded-payload slot (post-M7)

The published contract lives in `docs/PAYLOAD_SLOT.md`. Accepted when (build: `npm run payload-check`; e2e: `e2e/payload.spec.ts`; unit: `tests/payload.test.ts`):

- Both build targets carry the slot marker byte-for-byte, exactly once, plus the `readhtml-version` meta fed from `package.json` (now a real version, starting 0.1.0).
- A payload-carrying page boots straight into the book (e2e injects base64 into the served HTML exactly as a publishing tool would); `?book=`/`?catalog=` are ignored; an undecodable payload shows the standard unreadable-book error.
- The embedded book's scripts run with no consent prompt, and no consent grant is recorded anywhere — a subsequent normal import of the same book still prompts.
- Reading position round-trips across reload via the dedicated `readhtml_payload_positions` key; the library gains no record.

## M7 — ship

Accepted when all of the following hold (e2e: `e2e/degraded.spec.ts`, `e2e/edge-books.spec.ts`; unit: additions to `tests/storage.test.ts`):

- **Size budget**: CI fails if `dist-single/READ.html` exceeds 1.5 MB (`npm run size-check` after `build:single`).
- **Feature 11, storage degradation**: a third `BookStorage` backend keeps everything in memory; detection order is OPFS → IndexedDB (probed by actually opening the DB) → memory. The metadata store falls back to an in-memory map when IndexedDB fails. When storage is memory-only the app shows a notice that books and positions will not survive the session; importing and reading still work. e2e proves it by disabling `indexedDB`/`navigator.storage`; `file://` boot is covered by smoke (Chromium). Verified manually and documented per browser in the README where e2e cannot reach.
- **Fixtures (§6 completion)**: `fixed-layout.epub` (minimal FXL; rendering without crashing is the only v1 claim — e2e asserts it) and `no-metadata.epub` (title falls back to the file name, no author, no cover; e2e asserts the library fallbacks).
- **About panel (§3.8)**: settings carries the app name and its release version, one plain sentence, the MIT license, and a link to the source repository — nothing else.
- **README**: mission, hosted + single-file usage (READ.html downloadable from the site), deep links, catalogs with the CORS requirement documented prominently (§3.7), the scripting consent model and threat-model pointer, storage caveats (Safari seven-day eviction; `file://` and private-mode degradation), development guide, non-goals, MIT.
- **Deploy pipeline**: ~~on push to `main`, CI publishes to Cloudflare Pages~~ — superseded. READ.html is bundled into the SEED.html deployment at `readitinabook.com/read/`; this repo's CI builds and validates only, and the SEED.html pipeline publishes the built artifact. No Cloudflare secrets, no deploy step here.

## M6 — catalog

Accepted when all of the following hold (e2e: `e2e/catalog.spec.ts`; unit: `tests/catalog.test.ts`, `tests/saved-catalogs.test.ts`):

- Catalog view: add a catalog by URL (saving it), browse publications and navigation sub-feeds, covers from the feed's image links, download-to-library. A download (or an update) does not open the book: the entry's button turns to Open, so several books can be fetched before choosing one. Saved catalogs (localStorage `readhtml_catalogs`, key in `storage/keys.ts`, try/catch-wrapped) list with open, remove, and a per-catalog "Trust books from this catalog" toggle.
- **URL-encoding correctness (§3.7)**: feed hrefs are used exactly as given, resolved with `new URL(href, base)`, never re-encoded. Unit tests pin `%20` staying `%20` (not `%2520`); e2e downloads `spaces in name.epub` through the fixture catalog end-to-end and reads it (internal `%20` hrefs included).
- **No proxy; CORS is the publisher's job**: a failed catalog or book fetch shows a friendly error naming CORS as the likely cause. e2e asserts it against a no-CORS endpoint on the fixture server.
- Deep links, read once at startup ~~then cleared from the URL~~ (superseded for `?book=`: see "Deep links keep their address"): `?book=<url>` fetches and opens an EPUB (imported to the library); `?catalog=<url>` opens the catalog browser pre-loaded ~~and is cleared from the URL~~ (superseded: see "A catalog keeps its address").
- Drag-drop import onto the library (per the M2 amendment), same pipeline as the picker.
- **Updates from catalogs**: a book acquired from a catalog records the feed it was listed in (`catalogUrl`) and the entry's version (`catalogVersion`). When the app starts, when the saved catalogs change and whenever the library is shown again, the saved catalogs and every recorded feed are fetched once each (sub-feeds are not followed) and held books are matched by `dc:identifier`. An entry offers an update when its version is newer than both the book's `dcterms:modified` and its `catalogVersion`. A feed that fails to load yields no mark and no error. A book with an update shows a badge on its library cover (and "Update available" in its accessible name); in the reader the settings button carries a dot and the label "Settings, update available", and the settings dialog leads with the offer and an Update button. Updating downloads the new version, replaces the held copy, and reopens it at the same fraction of the book (the old CFI may not survive the edits); consent given to the old copy carries over unless the download recorded its own. An update taken from the catalog view's "Update available" carries the same place and consent, and the book then opens at that fraction. Unit: `tests/updates.test.ts`.
- Trust-this-catalog (§3.4 step 4): books downloaded from a trusted catalog record `scriptingConsent: true` at import (never overriding an explicit revocation); e2e: the clips book via a trusted catalog opens with scripts running and no prompt.
- Fixtures (§6): `spaces in name.epub` (literal spaces in the zip names, `%20` in OPF/nav hrefs) and `catalog.xml` (OPDS 1.x Atom) whose acquisition hrefs carry `%20` and point at the real generated fixtures, plus a cover asset with a space in its name; served by the e2e fixture static server (CORS on, with a `/no-cors/` mirror).
- Accessibility: axe passes on the catalog view. Visual snapshot: catalog with the fixture feed loaded.

## M5 — scripts (consent gate, §3.4 end-to-end)

Accepted when all of the following hold (e2e: `e2e/scripts.spec.ts`; unit: `tests/consent.test.ts`, `tests/strip.test.ts`):

- **Threat model (stated per §3.4)**: consented book scripts run with the app origin's authority — the OPFS/IndexedDB library, localStorage, all of it. This is accepted by design for a trusted-publisher reader on a dedicated origin holding nothing but reading data; the consent gate exists so that authority is only ever granted explicitly, per book, by the reader.
  - **Amendment (post-M7, deployment change): the dedicated-origin premise no longer holds, and this is accepted.** READ.html ships at `readitinabook.com/read/`, sharing an origin with SEED.html — a path prefix is not an origin boundary, so a consented book's scripts run with authority over the **whole `readitinabook.com` origin's** script-writable storage, including SEED.html's, not just reading data. **Owner decision (accepted, 2026-07-17):** run on the shared origin as-is. Rationale: this is a first-party trusted-publisher tool; reader/editor scripts hold nothing sensitive in JS-readable same-origin storage on that origin (no auth tokens or private data a book script could meaningfully read, exfiltrate, or clobber), and catalog trust is not a concern here. The consent gate remains the boundary that matters — book scripts run only on explicit per-book consent (or trusted-catalog auto-consent), never by default. The subdomain option (full origin isolation) was judged over-engineering given nothing sensitive lives on the origin. If that ever changes — SEED.html starts holding auth tokens or sensitive client state on `readitinabook.com`, or trusted catalogs point at untrusted third parties — revisit and move READ.html to `read.readitinabook.com` (isolates origin-scoped storage at zero feature cost).
- Detection: a book is scripted when any OPF spine itemref **or** manifest item carries `properties~="scripted"` (§8's publisher contract says spine; the EPUB 3 spec puts it on manifest items; both are honored).
- Consent decision matrix (unit-tested): non-scripted → strip; scripted + recorded grant → run; scripted + recorded denial → strip; scripted + no record → render stripped and ask.
- The one-time prompt uses §3.4's wording ("This book has interactive features (audio, and similar). Enable them?"); Enable and Keep-off both persist to the book's metadata record; dismissing without answering re-asks next open. On grant the book re-renders with scripts at the same position.
- Where the reader's own worker (`READ.sw.js` beside the page, `docs/PWA_MANIFEST.md`) serves the book route under the reader's path, each section's frame navigates to its served URL instead of loading `srcdoc`, and the reader answers the worker for the open book, so a consented book's runtime-built references (a `<video>` created on click from `location.href`) load the book's own files; markup served that way is what the frame would have received, stripped unless consented. Contract and engine notes in `docs/SERVED_BOOK.md`; unit: `tests/book-server.test.ts`, `tests/reader-worker.test.ts`.
- Consented books skip script-stripping AND get the §8 `data-src` rewrite: each `data-src` (clip spans and any other element; widened from `span.clip` on 2026-10-27) holding one href without a URL scheme is resolved against its section and given a reader-created `blob:` URL for the same bytes, so the book's player passes it through untouched. The rewrite runs in the pre-blob markup transform (same hook as stripping), so it is complete before any book script can read `data-src`. A clip href that resolves to nothing in the book — the first real-book failure, caused by invalid chapter-relative hrefs — warns to the console naming the resolved path, degrades that span gracefully, and never breaks the section (fixture-covered). Non-consented books get no rewrite. Unit: `tests/data-src.test.ts`.
- Fixtures (§6): `scripted-clips.epub` implements the §8 contract exactly (clip spans, one static audio element with a generated WAV tone, visible clip styling, `properties="scripted"` on spine itemref and manifest item, the contract player script); `scripted-hostile.epub` attempts a `localStorage` write on load, inline and via an `on*` attribute.
- e2e: (1) default: clip spans render styled, tapping does nothing, the audio element never plays — graceful degradation is asserted, per the publisher contract; (2) after consent: tapping a clip seeks and plays the shared audio element, toggles `clip-playing`, and stops at `data-end` (asserted via the media element's `paused`/`currentTime`); (3) the hostile book's write never lands without consent; (4) consent persists across close/reopen; (5) revocation from the settings trusted-books list returns the book to stripped.
- Settings lists trusted (consented) books and can revoke each. The "trust books from this catalog" auto-consent option is deferred to M6 with catalogs themselves.

## M4 — direction

Accepted when all of the following hold (e2e: `e2e/rtl.spec.ts`; unit: `tests/i18n.test.ts`):

- `rtl-book.epub` fixture (§6): `page-progression-direction="rtl"`, `dir="rtl"` Arabic text, three chapters, nav TOC, cover; deterministic like the rest of the generator.
- Opening the RTL fixture pages right-to-left: "next" moves leftward. The toolbar Previous/Next controls are logical (`prev()`/`next()`), keep their logical labels, and swap their arrow glyphs to match the book's physical direction.
- Keyboard stays physical-to-logical: ArrowLeft is _next_ in an RTL book, ArrowRight _previous_ (foliate `goLeft`/`goRight`); PageDown/PageUp/Space remain logical. Asserted by e2e against the RTL fixture.
- TOC navigation works in the RTL book (labels render, entries navigate).
- UI is RTL-ready: the i18n store carries a reactive locale; switching to an RTL locale sets `dir="rtl"` and `lang` on the document element (unit-tested; English remains the only shipped catalog). App styles use logical properties throughout.
- Visual snapshot: RTL reader first page (column order and text alignment are the point).

## M3 — comfort

Accepted when all of the following hold (e2e: `e2e/settings.spec.ts`; unit: `tests/settings.test.ts`, `tests/theme.test.ts`):

- A reactive, localStorage-backed settings store (`readhtml_settings` key, defined only in `storage/keys.ts`) holds flow, font size, and theme; every read/write is try/catch-wrapped with defaults on failure, and corrupt or out-of-range stored values sanitize to defaults (unit-tested).
- Reading mode: paginated ↔ scrolled via foliate's `flow` attribute, switchable while reading without losing position; persisted and restored across reload.
- Font size: a native range control (70–150%), flanked by − and + buttons that step it by 10 and disable at either end, sets a root `font-size` percentage injected into every book section; publisher styles cascade under it; persisted.
- Theme: auto (default, follows `prefers-color-scheme`) / light / dark, applied to app chrome and book content by constraining `color-scheme` — system colors flip with it; no inversion filters. Manual override persists; book content styling is injected CSS via the renderer's `setStyles`.
- Settings live in a native `<dialog>` reachable from both the reader toolbar and the library; paging keys are inert while it is open, and keys targeted at form controls never page.
- Accessibility: axe passes with the settings dialog open. Visual snapshots: dark-theme reader and scrolled-flow reader.

## M2 — persist

Accepted when all of the following hold (e2e: `e2e/library.spec.ts`; unit: `tests/storage.test.ts`, `tests/metadata.test.ts`):

- Importing an EPUB via the file picker persists it and opens it. Book bytes go to OPFS when available — feature-detected, including `createWritable` support — otherwise to IndexedDB: one `BookStorage` interface, two implementations, both unit-tested (OPFS against an in-memory mock, IDB against fake-indexeddb).
- Book identity is the SHA-256 hex hash of the file bytes. Re-importing the same file creates no duplicate (the existing record's last-opened timestamp updates).
- Per-book metadata lives in a single IndexedDB object store: id, title, author (normalized display strings), cover thumbnail, reading position (EPUB CFI string), fraction (library progress display), scripting-consent flag (consumed at M5), last-opened and added timestamps. Storage keys and DB names are constants in `src/lib/storage/keys.ts`; no other module mentions them.
- Library view (the start screen): each imported book shows cover, title, author, and reading progress percentage, ordered by last opened; activating a book opens it at its saved position; a delete control (native `confirm()`) removes bytes and metadata. With no books, only the file picker shows.
- Reading position: relocate CFIs persist debounced while reading and flush on leaving the reader; reopening a book restores the exact position (e2e round-trips the fraction, including across a page reload).
- The reader toolbar gains a back-to-library control.
- CFI persistence round-trip is unit-tested (the stored string survives put/get verbatim).
- Accessibility: axe passes on the library with books present. Visual snapshot: library view with one imported book.

## Single-file build target (standalone step, post-M2)

Pulled forward from M7 to resolve §1's "two build targets from day one" against §5's original sequencing. Accepted when:

- `npm run build:single` produces a self-contained `dist-single/READ.html` (all assets inlined, the vendored engine's dynamic imports collapsed into the single chunk).
- `npm run smoke` boots both artifacts headlessly and fails loudly if either is missing: `dist/` over HTTP and `READ.html` from a `file://` URL (its offline-from-disk contract). CI builds and smokes both on every push.
- Remaining at M7: the 1.5 MB size-budget CI gate, README, deploy pipeline, and feature 11's full `file://` storage degradation (in-memory + notice) with its e2e.

## M1 — render

Accepted when all of the following hold (e2e: `e2e/reader.spec.ts`, `e2e/visual.spec.ts`; unit: `tests/strip.test.ts`):

- The start screen offers a native file picker (`<input type="file">`, `.epub`); picking `fixtures/build/basic-ltr.epub` opens the book in the reader view.
- The book renders paginated (foliate paginator, default flow); the first page of chapter one is visible after open.
- While a book is open the window title is its title followed by the app's (`Basic LTR — READ.html`), so assistive technology names the book when a reader switches windows or tabs; the app's title returns when the book closes.
- Next/previous work from toolbar buttons and keyboard (ArrowRight/ArrowLeft via foliate's direction-aware `goRight`/`goLeft`, plus PageDown/PageUp/Space); advancing moves the reading position forward, going back returns.
- Paging keys work whenever nothing focused needs them: focus left on a toolbar button (as after a dialog closes) still pages with the arrows, while Space stays with the button; text fields, selects, sliders and radios keep their keys, as do audio and video players with controls and ARIA widgets that move with arrows (slider, spinbutton, scrollbar, tab, radio, option, menuitem, treeitem, gridcell, combobox), and anything in a dialog. The same holds inside a book section.
- A TOC control opens a native `<dialog>` drawer listing the book's TOC; activating an entry navigates to that chapter, closes the drawer and moves focus into the book where the entry leads (the fragment's element, or the chapter's body), so keyboard and screen-reader reading carries on from there; the drawer also closes from its own close button, the backdrop or Escape. On a window at least 50rem wide the drawer also offers a pin: the contents then sit in a column beside the book, below the toolbar, whose Contents button goes while the column shows; the column's close button unpins and restores the full-width reader. Choosing an entry in the pinned column leaves the column, and focus, where they are, so a reader can skip between chapters. Pinning is a persisted reading mode (`tocPinned` in the settings store), kept across books and reloads; on a narrower window a pinned setting waits and the contents open as the drawer. The book re-lays out to the column's width as on any resize; position is kept only as well as a resize keeps it.
- The drawer is headed by the book's cover (when it has one), title and author. The entry for the chapter being read carries `aria-current="true"`, is set apart by weight as well as tint, and is scrolled into view when the drawer opens. Entries are full-width rows separated by rules, not underlined links. No page numbers.
- **Default scripting posture lands with first render (§3.4)**: every (X)HTML resource is script-stripped (`<script>` elements and `on*` attributes removed) via the Loader `data` hook before its blob URL is created. The consent flow that can lift this arrives at M5; until then stripping is unconditional. Unit-tested at the DOM level; e2e asserts a stripped book still renders.
- UI strings go through the i18n `t()` function (gettext-style: English source text as key); no hardcoded strings in markup.
- Accessibility: axe-core assertions pass on the start screen and reader view (run inside the Playwright suite).
- First visual snapshot: the reader showing chapter one, first page, committed as a Linux baseline generated via `npm run test:e2e:update` (Docker). Visual specs run only on Linux (CI and the Docker runners) — macOS font rendering differs by design.
- Fixtures: `fixtures/generate.mjs` (deterministic, zero-dep, STORED zip with `mimetype` first) builds `basic-ltr.epub` per §6; generated by npm `prepare`, gitignored.

## M0 — scaffold

Accepted when all of the following hold:

- `npm run validate` passes: svelte-check (`--fail-on-warnings`) + `tsc` for node-side scripts/configs, ESLint (`--max-warnings 0`), Prettier check, knip dead-code check, vitest unit tests, and `vendor-check`.
- The empty app shell renders: document title is `READ.html`, a `<main>` region fills the viewport, app chrome uses system fonts and system colors with `prefers-color-scheme` respected.
- Placeholder e2e (`e2e/shell.spec.ts`) passes on Chromium and WebKit; Firefox runs as a best-effort, non-blocking CI job.
- `vendor-check` (part of `validate`) verifies the two foliate-js integration points READ.html depends on: the section-iframe `sandbox` attribute in `paginator.js` and the `data` CustomEvent dispatch in `epub.js`'s `Loader.createURL`. Unit tests cover both the intact and the changed-upstream case.
- foliate-js is vendored at a pinned commit with `LICENSE` and `VENDORED.md` (commit hash, patch list, update procedure); only the EPUB path is vendored, excluded formats cannot appear in the bundle (their format branches are patched out of `view.js`).
- `npm run build` produces the hosted `dist/`, and `npm run smoke` boots it headlessly and asserts the shell renders.
- CI (`.woodpecker.yml`) runs validate, build + smoke, and the Playwright suite on every push.
