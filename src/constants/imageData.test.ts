import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BACKGROUND_IMAGES } from './backgroundsData';
import { GALLERY_IMAGES } from './galleryData';

function assertValidSvgDataUri(src: string): void {
  assert.equal(src.startsWith('data:image/svg+xml;charset=utf-8,'), true);
  const commaIndex = src.indexOf(',');
  const encodedSvg = commaIndex >= 0 ? src.slice(commaIndex + 1) : '';
  assert.ok(encodedSvg);
  const svg = decodeURIComponent(encodedSvg);
  assert.match(svg, /<svg/);
  assert.match(svg, /<\/svg>/);
  assert.doesNotMatch(svg, /data:image\/webp/);
}

describe('embedded image data', () => {
  it('uses valid SVG data URLs for gallery before and after thumbnails', () => {
    assert.equal(GALLERY_IMAGES.length, 6);
    for (const image of GALLERY_IMAGES) {
      assertValidSvgDataUri(image.before);
      assertValidSvgDataUri(image.after);
    }
  });
  it('uses valid SVG data URLs for background library thumbnails', () => {
    assert.equal(BACKGROUND_IMAGES.length, 6);
    for (const image of BACKGROUND_IMAGES) assertValidSvgDataUri(image.src);
  });
});
