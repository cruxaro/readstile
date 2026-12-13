import { maxRegionText, maxRegions, maxReviewBytes, moveRegions, readReview, rectangle, roles, saveReview } from './model.js';
import { maxPdfBytes, openPdf } from './pdf.js';

const $ = id => document.getElementById(id);
const state = { pdf: null, page: 0, selected: null, busy: false, drawing: false, point: null, dirty: false, pending: false, title: '' };
const list = () => state.pdf?.pages[state.page].regions ?? [];
const selected = () => list().find(region => region.id === state.selected);

function element(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}
function message(text, issue = false) {
  $('notice').hidden = !text;
  $('notice').textContent = text;
  $('notice').classList.toggle('issue', issue);
}
function busy(flag) {
  state.busy = flag;
  for (const id of ['sample', 'import']) $(id).disabled = flag;
  for (const id of ['restore', 'export', 'pages', 'draw', 'add']) $(id).disabled = flag || !state.pdf;
  $('prev').disabled = flag || !state.pdf || state.page === 0;
  $('next').disabled = flag || !state.pdf || state.page === state.pdf.pages.length - 1;
  $('details').inert = flag;
  $('regions').inert = flag;
}
function position(node, box) {
  for (const field of ['x', 'y', 'width', 'height']) {
    node.style[{ x: 'left', y: 'top' }[field] ?? field] = (box[field] * 100) + '%';
  }
}
function redraw() {
  const items = list(), buttons = [], marks = [];
  for (const [index, region] of items.entries()) {
    const concise = region.text.replace(/\s+/g, ' ').slice(0, 70) || 'Untitled region';
    const active = region.id === state.selected;
    buttons.push(element('li', {}, element('button', {
      type: 'button', 'data-id': region.id, 'aria-pressed': String(active),
    }, element('span', { class: 'index' }, String(index + 1)),
    element('span', {}, concise, element('small', {}, region.role + (region.origin === 'suggested' ? ' · suggested' : ''))))));
    const mark = element('button', {
      type: 'button', class: 'mark', 'data-id': region.id, 'aria-pressed': String(active),
      'aria-label': 'Select region ' + (index + 1) + ' on PDF',
      tabindex: '-1',
    }, element('span', { 'aria-hidden': 'true' }, String(index + 1)));
    position(mark, region.box);
    marks.push(mark);
  }
  $('regions').replaceChildren(...buttons);
  $('boxes').replaceChildren(...marks);
  const region = selected();
  $('details').hidden = !region;
  if (region) {
    $('detail-heading').textContent = 'Region ' + (items.indexOf(region) + 1);
    $('role').value = region.role;
    $('text').value = region.text;
    for (const [name, field] of Object.entries({ left: 'x', top: 'y', width: 'width', height: 'height' })) {
      $(name).value = (region.box[field] * 100).toFixed(4);
    }
    $('earlier').disabled = items[0] === region;
    $('later').disabled = items.at(-1) === region;
  }
  busy(state.busy);
}

function drawMode(on) {
  state.drawing = on;
  state.point = null;
  $('draw').setAttribute('aria-pressed', String(on));
  $('surface').classList.toggle('drawing', on);
  $('marquee').hidden = true;
}

function selectPage(index) {
  state.page = index;
  state.selected = list()[0]?.id ?? null;
  $('pages').value = String(index);
  drawMode(false);
}

function showRenderedPage() {
  $('surface').hidden = false;
  $('empty').hidden = true;
  message(state.pdf.pages[state.page].warning ?? '');
}

async function showPage(index) {
  if (!state.pdf || index < 0 || index >= state.pdf.pages.length) return;
  if (!applyDraft()) { $('pages').value = String(state.page); return; }
  selectPage(index);
  busy(true);
  $('surface').hidden = true;
  try {
    await state.pdf.render(index, $('page-image'));
    showRenderedPage();
  } catch (error) {
    $('empty').textContent = 'This PDF page could not be rendered.';
    $('empty').hidden = false;
    message(error.message, true);
  } finally {
    busy(false);
    redraw();
  }
}

async function loadPdf(name, bytesPromise) {
  if (state.busy || ((state.dirty || state.pending) && !confirm('Replace the open review? Export it first to keep your edits.'))) return;
  busy(true);
  message('Preparing PDF pages…');
  try {
    const pdf = await openPdf(await bytesPromise());
    const currentCanvas = $('page-image');
    const replacement = currentCanvas.cloneNode();
    try {
      await pdf.render(0, replacement);
    } catch {
      pdf.close();
      throw new Error('This PDF page could not be rendered.');
    }
    state.pdf?.close();
    Object.assign(state, { pdf, title: name, dirty: false, pending: false });
    $('title').textContent = name;
    $('pages').replaceChildren(...pdf.pages.map((_, i) => element('option', { value: i }, 'Page ' + (i + 1))));
    currentCanvas.replaceWith(replacement);
    selectPage(0);
    showRenderedPage();
    redraw();
  } catch (error) { message(error.message, true); }
  finally { busy(false); }
}

$('import').onclick = () => $('pdf-file').click();
$('restore').onclick = () => $('review-file').click();
$('sample').onclick = () => loadPdf('Pier Watch', async () => {
  const response = await fetch('/sample.pdf');
  if (!response.ok) throw new Error('The sample PDF could not be loaded.');
  return response.arrayBuffer();
});
$('pdf-file').onchange = event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (file && file.size <= maxPdfBytes) loadPdf(file.name, () => file.arrayBuffer());
  else if (file) message('Choose a PDF of up to 10 MB.', true);
};
$('review-file').onchange = async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file || !state.pdf || state.busy || (state.dirty || state.pending) && !confirm('Replace the edits in this review?')) return;
  busy(true);
  try {
    if (file.size > maxReviewBytes) throw new Error('Reviews can contain up to 4 MB.');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    state.pdf.pages = readReview(JSON.parse(text), state.pdf.pdfSha256, state.pdf.pages.length);
    state.selected = list()[0]?.id ?? null;
    state.dirty = false;
    state.pending = false;
    message('Review opened.');
    redraw();
  } catch (error) { message(error.message, true); }
  finally { busy(false); }
};
$('export').onclick = () => {
  if (!applyDraft()) return;
  redraw();
  const json = saveReview({ title: state.title, pages: state.pdf.pages, pdfSha256: state.pdf.pdfSha256 });
  if (new TextEncoder().encode(json).length > maxReviewBytes) { message('The review exceeds 4 MB. Shorten region text before exporting.', true); return; }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = element('a', { href: url, download: 'reading-order.json' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  state.dirty = false;
  message('Reading order exported.');
};
$('pages').onchange = () => showPage(Number($('pages').value));
$('prev').onclick = () => showPage(state.page - 1);
$('next').onclick = () => showPage(state.page + 1);
for (const id of ['regions', 'boxes']) $(id).onclick = event => {
  const button = event.target.closest('[data-id]');
  if (!button || state.busy || !applyDraft()) return;
  state.selected = button.dataset.id;
  redraw();
  (id === 'regions' ? $('regions').querySelector('[data-id="' + state.selected + '"]') : $('text'))?.focus({ preventScroll: true });
};
for (const [id, delta] of [['earlier', -1], ['later', 1]]) $(id).onclick = () => {
  if (!applyDraft()) return;
  state.pdf.pages[state.page].regions = moveRegions(list(), state.selected, delta);
  state.dirty = true;
  redraw();
  if ($(id).disabled) $('regions').querySelector('[data-id="' + state.selected + '"]')?.focus({ preventScroll: true });
};
$('role').append(...roles.map(role => element('option', { value: role }, role)));
for (const id of ['role', 'text', 'left', 'top', 'width', 'height']) {
  $(id).addEventListener('input', () => { state.pending = true; });
}
function applyDraft(showNotice = false) {
  if (!state.pending) return true;
  const region = selected();
  if (!region) return true;
  const [x, y, width, height] = ['left', 'top', 'width', 'height'].map(id => $(id).valueAsNumber / 100);
  try {
    if (![x, y, width, height].every(n => Number.isFinite(n) && n >= 0) || x + width > 1 + 1e-12 || y + height > 1 + 1e-12) {
      throw new Error('Region bounds must stay inside the page.');
    }
    region.box = rectangle(x, y, x + width, y + height);
    region.text = $('text').value.slice(0, maxRegionText);
    region.role = $('role').value;
    region.origin = 'manual';
    state.dirty = true;
    state.pending = false;
    if (showNotice) message('Region saved.');
    return true;
  } catch (error) { message(error.message, true); return false; }
}
$('apply').onclick = () => { if (applyDraft(true)) redraw(); };
$('remove').onclick = () => {
  const index = list().findIndex(region => region.id === state.selected);
  if (index < 0) return;
  state.pending = false;
  list().splice(index, 1);
  state.selected = list()[Math.min(index, list().length - 1)]?.id ?? null;
  state.dirty = true; redraw();
  $('add').focus();
};
function add(box) {
  if (!applyDraft()) return;
  if (list().length >= maxRegions) { message('This page already has 180 regions.', true); return; }
  const region = { id: crypto.randomUUID(), role: 'paragraph', text: '', box, origin: 'manual' };
  list().push(region);
  state.selected = region.id;
  state.dirty = true; redraw(); $('text').focus();
}
$('add').onclick = () => add({ x: .12, y: .15, width: .35, height: .1 });
$('draw').onclick = () => {
  if (!applyDraft()) return;
  drawMode(!state.drawing);
  message(state.drawing ? 'Drag across the PDF to mark a region.' : '');
};
function point(event) {
  const rect = $('surface').getBoundingClientRect();
  return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
}
$('surface').onpointerdown = event => {
  if (!state.drawing || state.busy) return;
  event.preventDefault();
  state.point = point(event);
  $('surface').setPointerCapture(event.pointerId);
};
$('surface').onpointermove = event => {
  if (!state.point) return;
  const now = point(event);
  try {
    position($('marquee'), rectangle(state.point.x, state.point.y, now.x, now.y));
    $('marquee').hidden = false;
  } catch { $('marquee').hidden = true; }
};
$('surface').onpointerup = event => {
  if (!state.point) return;
  const start = state.point, end = point(event);
  drawMode(false);
  try { add(rectangle(start.x, start.y, end.x, end.y)); message('Region added. Enter its text and role.'); }
  catch (error) { message(error.message, true); }
};
$('surface').onpointercancel = () => drawMode(false);
window.addEventListener('pagehide', () => state.pdf?.close());
