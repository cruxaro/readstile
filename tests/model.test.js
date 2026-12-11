import assert from 'node:assert/strict';
import test from 'node:test';
import { moveRegions, readReview, rectangle, saveReview, suggestRegions } from '../public/model.js';

test('groups a simple two-column draft and round-trips corrected order', () => {
  const fragments = [
    { ...rectangle(.07,.12,.25,.14), text:'Left one' },
    { ...rectangle(.53,.12,.84,.14), text:'Right one' },
    { ...rectangle(.07,.22,.24,.24), text:'Left two' },
  ];
  let regions = suggestRegions(fragments);
  assert.deepEqual(regions.map(r => r.text), ['Left one','Left two','Right one']);
  regions = moveRegions(regions, regions[2].id, -1);
  regions[1].role = 'sidebar';
  regions[1].text = 'Reviewed right column';
  const pdfSha256 = '0'.repeat(64);
  const json = saveReview({ title:'Fixture', pdfSha256, pages: [{ regions }, { regions: [] }] });
  assert.deepEqual(readReview(JSON.parse(json), pdfSha256, 2), [{ regions }, { regions: [] }]);
  assert.throws(() => readReview(JSON.parse(json), '1'.repeat(64), 2), /matching PDF/);
});

test('rejects out-of-page bounds and duplicate regions in saved reviews', () => {
  const region = { id:'r1', role:'caption', origin:'manual', text:'Caption',
    box:{ x:.9, y:.2, width:.2, height:.1 } };
  const pdfSha256 = '1'.repeat(64);
  const review = { version:1, pdfSha256, pages:[{page:1, regions:[region]}] };
  assert.throws(() => readReview(review,pdfSha256,1), /outside/);
  region.box.x = .3;
  review.pages[0].regions.push(region);
  assert.throws(() => readReview(review,pdfSha256,1), /Invalid review region/);
});
