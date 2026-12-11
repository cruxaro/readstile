import { getDocument, PDFWorker, Util } from '/engine/pdf.mjs';
import { maxPages, maxRegionText, rectangle, suggestRegions } from './model.js';

export const maxPdfBytes = 10_000_000;
const timeoutMs = 14_000;
const openLimitMs = 25_000;
const maxFragments = 2400;
class DraftLimit extends Error {}

export async function openPdf(bytes) {
  if (bytes.byteLength > maxPdfBytes || bytes.byteLength < 8 ||
      new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error('Choose a PDF of up to 10 MB.');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const pdfSha256 = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  const thread = new Worker('/engine/pdf.worker.mjs', { type: 'module' });
  const worker = PDFWorker.create({ port: thread });
  const task = getDocument({
    worker, data: new Uint8Array(bytes), useWasm: false, isEvalSupported: false, enableXfa: false,
    maxImageSize: 5_000_000, canvasMaxAreaInBytes: 16_000_000, standardFontDataUrl: '/engine/fonts/',
    cMapUrl: '/engine/cmaps/', cMapPacked: true, stopAtErrors: true, useWorkerFetch: true,
    disableAutoFetch: true, disableStream: true, disableRange: true,
  });
  const deadline = performance.now() + openLimitMs;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    task.destroy().catch(() => {});
    worker.destroy();
    thread.terminate();
  };
  async function bounded(callback, budget = timeoutMs) {
    if (budget <= 0) { close(); throw new Error("PDF preparation exceeded its time limit."); }
    let timer;
    try {
      return await Promise.race([
        callback(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            close();
            reject(new Error('PDF processing exceeded its time limit. Reopen the document to continue.'));
          }, budget);
        }),
      ]);
    } finally { clearTimeout(timer); }
  }
  async function extract(page, viewport) {
    const reader = page.streamTextContent().getReader();
    const fragments = [];
    let processed = 0, chars = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (++processed > maxFragments) throw new DraftLimit('Page exceeds its text fragment limit.');
          if (!item.str?.trim()) continue;
          chars += item.str.length;
          if (chars > 44_000 || item.str.length > maxRegionText) throw new DraftLimit('Page exceeds its text limit.');
          const transform = Util.transform(viewport.transform, item.transform);
          const [, skew, , , x, y] = transform;
          if (Math.abs(skew) > .2) continue;
          const height = Math.max(4, Math.hypot(transform[2], transform[3]));
          try {
            fragments.push({ text: item.str.trim(), ...rectangle(x / viewport.width, (y - height) / viewport.height,
              (x + item.width) / viewport.width, (y + height * .15) / viewport.height) });
          } catch { /* Text outside the visible page is excluded. */ }
        }
      }
    } finally { reader.cancel().catch(() => {}); }
    try { return suggestRegions(fragments); }
    catch (error) { throw new DraftLimit(error.message); }
  }
  try {
    const pdf = await bounded(() => task.promise, Math.min(timeoutMs, deadline - performance.now()));
    if (pdf.numPages < 1 || pdf.numPages > maxPages) throw new Error('Use a PDF with 1–32 pages.');
    let totalText = 0;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      await bounded(async () => {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        if (![viewport.width, viewport.height].every(n => Number.isFinite(n) && n >= 20 && n <= 7000)) {
          throw new Error('A PDF page is outside the supported size range.');
        }
        try {
          if (totalText >= 420_000) throw new DraftLimit('The automatic draft reached its document text limit.');
          const regions = await extract(page, viewport);
          const chars = regions.reduce((size, region) => size + region.text.length, 0);
          if (totalText + chars > 420_000) throw new DraftLimit('The automatic draft reached its document text limit.');
          totalText += chars;
          pages.push({ regions, warning: regions.length ? '' : 'This page has no draft text. Draw regions and transcribe them.' });
        } catch (error) {
          if (!(error instanceof DraftLimit)) throw error;
          pages.push({ regions: [], warning: error.message + ' Add text regions manually.' });
        } finally { page.cleanup(); }
      }, Math.min(timeoutMs, deadline - performance.now()));
    }
    return {
      pages, pdfSha256, close,
      render(index, canvas) {
        return bounded(async () => {
          const page = await pdf.getPage(index + 1);
          const full = page.getViewport({ scale: 1 });
          const scale = Math.min(2, 1400 / full.width, 1800 / full.height);
          const viewport = page.getViewport({ scale });
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext('2d', { alpha: false });
          await page.render({ canvas, canvasContext: context, viewport, annotationMode: 0 }).promise;
          page.cleanup();
        });
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
