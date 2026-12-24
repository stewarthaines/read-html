# Changelog

Notable changes to READ.html, described from the reader's point of view. Implementation detail lives in the git history. This project follows [Semantic Versioning](https://semver.org).

## [0.17.0] — 2026-12-24

### Added

- In scrolled view with the contents pinned, a chapter's sections are listed beside the text on a wide enough screen; choosing one goes there, and Back returns.

### Changed

- Downloads and updates show a progress bar, and their buttons no longer change size as the download runs.
- Choosing a chapter in the contents drawer closes the drawer, and reading by keyboard or screen reader carries on from that chapter.
- The window title names the open book.

### Fixed

- Two books downloading from a catalog at once each show their own progress.
- While a book updates automatically, the Update button in its settings can no longer start a second download.
- After following a link in the book, reading by keyboard or screen reader carries on from where the link leads, and Back returns to the link.
- Arrow keys and Space on a book's audio or video player control the player instead of turning the page.

## [0.16.0] — 2026-12-19

### Added

- Installed as an app, the reader opens without a network where the site hosting it provides an offline worker, as readitinabook.com will.

## [0.15.1] — 2026-12-15

### Fixed

- On iPhone, a book in scrolled view scrolls again after you close the contents or settings by tapping outside them.

## [0.15.0] — 2026-12-12

### Added

- Share a book's link from Settings, even in the home-screen app, to send it by message or email.

## [0.14.1] — 2026-12-09

### Added

- Fixed-layout books turn the page with a swipe on a touch screen, while pages that draw or drag keep those gestures for themselves.

### Fixed

- Swiping near the top of a page no longer sets off the browser's pull to refresh.
- On a touch screen, the contents list no longer leaves a chapter you touched looking half-highlighted.

## [0.14.0] — 2026-12-08

### Added

- A catalog can update its books automatically: the book you have open switches to the new version as soon as it is published.
- Coming back to READ.html checks your catalogs for newer versions, even with a book open.
- Downloads and updates from a catalog show how far they have got, and an updating book says so while it downloads.
- The library and catalog bar stays at the top while you scroll.

### Fixed

- A book updated from the catalog list keeps your place and your choice about interactive features, instead of starting over and asking again.
- Going back from a book to the library or a catalog no longer sometimes leaves a blank screen until you touch it.

## [0.13.1] — 2026-12-07

### Changed

- A book or catalog link in the address bar shows its web address as written, so it is easier to read and copy.

## [0.13.0] — 2026-11-19

### Added

- With a mouse, click the blank margin either side of the book to turn the page.

### Fixed

- Games in a book with interactive features on, such as puzzles played with the arrow keys, now get those keys instead of the page turning.

## [0.12.0] — 2026-11-16

### Added

- Tap a picture to see it fullscreen, then pinch, scroll or use the buttons to zoom in and drag to look around.
- After following a link or choosing a chapter, a Back button returns you to the page you were reading, such as from a notes chapter. While you read a chapter that is not in the contents, no entry is marked as current.
- On a wide screen the contents now start pinned beside the book; close them once and they stay closed.
- While you browse a catalog, the address shows it, so you can copy it to share or reload it. Back from a book you opened there returns to the catalog.
- A book link can open at a chapter, section or picture: add `#chapter` or `#chapter/id` to a `?book=` link, and if the place is not in the book the reader says so.

## [0.11.0] — 2026-11-13

### Added

- Books from a catalog show a badge on their cover when the catalog has a newer version, and the reader's settings offer to update the book, reopening it about where you were.

## [0.10.1] — 2026-11-13

### Fixed

- In Scroll mode, scrolling past the end or start of a book no longer stops page turns and the contents from working.

## [0.10.0] — 2026-11-13

### Added

- The contents show the book's cover, title and author, and mark the chapter you are reading.
- On a wide screen the contents can be pinned beside the book, and stay pinned until you close them.
- Buttons beside the font size slider make the text larger or smaller one step at a time.

### Changed

- Downloading a book from a catalog no longer opens it; its button turns to Open, so you can download several first.
- Choosing a chapter leaves the contents open, so you can look through chapters before you start reading.

### Fixed

- A book updated from a catalog no longer keeps offering the same update.

## [0.9.0] — 2026-11-10

### Added

- Settings show which version of READ.html you are using.

### Fixed

- The arrow keys turn pages straight after closing settings or the contents, without clicking the book first.

## [0.8.0] — 2026-11-06

### Added

- A book opened from a link shows its download progress, then "Opening the book…", instead of an empty library.
- While a book is open, the address shows the link it came from, ready to copy and share; reloading reopens it.
- Opening a link to a book you already have opens your copy straight away, even offline.

## [0.7.0] — 2026-10-27

### Fixed

- Moving 3D drawings in fixed-layout books, such as SEED.html's building instructions, stay sharp when the page is enlarged to fit the screen.
- Interactive books you have trusted can load files their pages name for later use, so SEED.html's building-instruction pages draw in READ.html however it is opened.

## [0.6.0] — 2026-09-25

### Added

- Where the reader is hosted alongside a service worker that serves the book (as at readitinabook.com), an interactive book you have trusted can load its own media at runtime: a widget that builds a video player when clicked now plays. Copies opened from disk are unchanged.

## [0.5.0] — 2026-07-20

### Added

- A book downloaded from a link or a catalog offers **Edit in SEED.html** in the reader's settings, opening that book in the editor. The link stays with the book in your library.

### Changed

- The reader's **Download** moves from the toolbar into its settings, paired with **Edit in SEED.html** above Close.
- The reader's settings show a trust checkbox for the book you're reading; the full list of trusted books stays in the library's settings.
- Reading mode is now a pair of choices: **Pages** or **Scroll**, and under Pages, **Auto** or **Single** columns. Auto fits two pages side by side where there's room; Single keeps one at any width.

## [0.4.0] — 2026-07-18

### Added

- The reader has a **Download** button that saves the book you're reading, the same as downloading it from your library.
- Browsing a catalog now shows books that link to a details page (like Project Gutenberg's listings) with their covers, and prefers the EPUB when a book is offered in several formats; whether a book can then be downloaded depends on its server allowing cross-origin (CORS) access.
- A catalog entry for a book already in your library shows **Update available** when the catalog offers a newer version, and updating replaces your copy.

### Changed

- Books that a catalog only offers to buy, borrow, or as a non-EPUB format are shown but marked, rather than failing when you try to open them.
- Catalogs now open in a pane on the library screen; a browsed catalog fills the main area instead of taking over the screen.
- The library navigates like the reader: your collection is home (its bar reads **Library**), and browsing a catalog shows the catalog's title with the sources menu still at hand and a back button that returns to your collection.
- The sources pane highlights the catalog you're viewing and shows its trust and remove controls only for that one.
- Opening a catalog by link (`?catalog=`) now remembers it as a saved source.
- A catalog book you already have shows **Open** instead of **Download**, and opens your existing copy rather than fetching it again.

## [0.3.0] — 2026-07-18

### Added

- The reader can be installed as an app where the site hosting it provides a web app manifest; nothing changes for readers whose host doesn't.

### Fixed

- Books now open on older browsers such as iOS 16 (e.g. iPhone 8), which previously failed with "undefined is not a function" when opening any EPUB.

## [0.2.0] — 2026-07-17

### Added

- Download a book from your library, saved under its original filename and identical to the file you imported.

## [0.1.0] — 2026-07-17

First tracked release — a focused, in-browser EPUB reader.

### Added

- Open an EPUB from the file picker, by dragging it onto the page, or with a `?book=<url>` link.
- Library of imported books showing cover, title, author, and reading progress; open or delete each.
- Paginated and scrolled reading modes, remembered between visits.
- Adjustable font size for book text.
- Light, dark, and automatic themes for both the app and book content.
- Reading position saved per book and restored when you reopen it.
- Table of contents drawer with titles that wrap; close it by its button, a click outside, or Escape.
- Right-to-left books page in reading order, with direction-aware navigation.
- A one-time prompt before an interactive (scripted) book runs its scripts; trusted books are listed and revocable in Settings.
- OPDS catalogs: add one by URL, browse it, and download books to your library; open a catalog directly with a `?catalog=<url>` link.
- A single self-contained `READ.html` that works offline from disk in every major browser, and can carry a book embedded inside it.
- Keyboard navigation throughout, using native controls with visible focus.

### Notes

- No accounts, no server, no tracking — your library, settings, and reading positions stay in your browser.
- Safari clears in-browser storage after seven days without a visit; reopen the reader from time to time, or re-import books (re-importing the same file restores it in place).
