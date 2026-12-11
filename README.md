# Readstile

Readstile is a local reading-order editor for PDFs. Check a suggested sequence against the rendered page, then refine region order, roles, bounds, and text. The resulting JSON can be imported for another review or passed to a downstream document pipeline.

![Two-column PDF with the edited figure caption in the region list](docs/screenshots/desktop.png)

[Narrow editor](docs/screenshots/narrow.png)

## Run

Use Node.js 24 or newer and a modern Chromium browser.

```sh
npm ci --omit=optional --ignore-scripts
npm start
```

Open [Readstile on localhost](http://127.0.0.1:8087). Set `PORT` for another local port.

## Review a PDF

1. Open a PDF or choose **Open sample** to load the two-page *Pier Watch* handoff notes.
2. Select regions from the page overlay or the reading-order list. Choose a heading, paragraph, caption, sidebar, or footnote role and edit its text or bounds. Apply explicitly or let the editor validate and save the draft when you move, navigate or export.
3. Use **Move earlier** and **Move later** to set the sequence. Select **Draw region** and drag a box over a missing block, or use **Add region** and enter the bounds with the keyboard.
4. Export the order. To continue later, open the same PDF followed by the exported review.

The JSON contains the document SHA-256 and pages in PDF order. Each page contains its ordered sequence of regions with a stable ID, role, text, source, and normalized top-left bounds. Reopening checks the hash, page count, region data and bounds before replacing the current review.

## Scope

Files stay in the local browser. Readstile accepts PDFs with a standard header, up to 10 MB and 32 pages. The editor shows one capped canvas at a time. Document preparation has a 25-second budget and individual rendering operations have a 14-second budget. Draft extraction is heuristic and can miss text rotated on the page, scanned images, and unusual encodings. Draw and transcribe regions when a page has no usable text layer or exceeds the automatic extraction limits. Exports carry the review data, while PDF tags and the source document remain intact.

See the [design](docs/design.md) and [security boundary](SECURITY.md). The included [sample PDF](examples/pier-watch.pdf) and its [generator](examples/make_sample.py) are original.

## Verify

```sh
npm test
npx playwright install chromium
npm run test:browser
```

The browser checks exercise actual PDF paint, import, editing, ordering, pointer geometry, round-trip export and narrow-screen accessibility. The rendering engine is [PDF.js](https://github.com/mozilla/pdf.js) under Apache-2.0. The npm-installed engine and its fonts retain their upstream notices. The app and original fixture use [MIT](LICENSE).
