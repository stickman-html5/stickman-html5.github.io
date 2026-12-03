import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAmazonUrl } from '../src/affiliate.mjs';

test('buildAmazonUrl supports ASIN, search fallback, and tag injection', () => {
  assert.equal(
    buildAmazonUrl({ asin: 'B07W4DHQJ9' }, ''),
    'https://www.amazon.com/dp/B07W4DHQJ9'
  );
  assert.equal(
    buildAmazonUrl({ asin: 'B07W4DHQJ9' }, 'example-tag-20'),
    'https://www.amazon.com/dp/B07W4DHQJ9?tag=example-tag-20'
  );
  assert.equal(
    buildAmazonUrl({ searchQuery: 'Large Print Backlit Keyboard Seniors' }, 'example-tag-20'),
    'https://www.amazon.com/s?k=Large%20Print%20Backlit%20Keyboard%20Seniors&tag=example-tag-20'
  );
});
