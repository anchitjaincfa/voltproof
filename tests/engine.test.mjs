import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateVin, normalizeComp, priceGuidance, scanListing, offerLadder, formatUSD
} from '../engine.js';

test('VIN normalization and check digit', () => {
  assert.deepEqual(validateVin(' 1hgcm82633a004352 '), {
    valid: true, normalized: '1HGCM82633A004352', error: null
  });
  const unusual = validateVin('1HGCM82633A004353');
  assert.equal(unusual.valid, true);
  assert.match(unusual.warning, /check digit/i);
  assert.match(validateVin('1HGCM82633A00435I').error, /cannot contain/);
  assert.match(validateVin('short').error, /17 characters/);
  assert.equal(validateVin(null).valid, false);
});

test('comparable normalization rejects corrupt values', () => {
  assert.deepEqual(normalizeComp({
    askingPrice: '$21,500', miles: '32,100 mi', year: '2022',
    sourceUrl: ' https://example.com/car ', trim: '  Long Range '
  }), {
    price: 21500, mileage: 32100, year: 2022, trim: 'Long Range',
    sourceUrl: 'https://example.com/car'
  });
  assert.equal(normalizeComp({ price: '-200', mileage: 1000 }), null);
  assert.equal(normalizeComp({ price: 20000, mileage: 'unknown' }), null);
  assert.equal(normalizeComp({ price: Infinity, mileage: 1000 }), null);
  assert.equal(normalizeComp({ price: 0.4, mileage: 1000 }), null);
  assert.equal(normalizeComp({ price: 'TBD', askingPrice: 15000, mileage: 'n/a', miles: 20000 }).price, 15000);
  assert.equal(normalizeComp({ price: 15000, mileage: 20000, sourceUrl: 'javascript:alert(1)' }).sourceUrl, null);
});

test('guidance requires three valid comps and adjusts for mileage', () => {
  const comps = [
    { price: 20000, mileage: 30000 },
    { price: 22000, mileage: 40000 },
    { price: 24000, mileage: 50000 },
    { price: 'bad', mileage: 100 }
  ];
  assert.deepEqual(priceGuidance(comps, 40000), {
    eligible: true, median: 22000, low: 20700, high: 23300,
    count: 3, reason: null
  });
  const insufficient = priceGuidance(comps.slice(0, 2), 40000);
  assert.equal(insufficient.eligible, false);
  assert.equal(insufficient.count, 2);
  assert.equal(priceGuidance(comps, -1).eligible, false);
  assert.equal(priceGuidance(null, 40000).eligible, false);
});

test('listing scan returns evidence and avoids simple negated title claim', () => {
  const flags = scanListing(
    'No salvage title. Battery health below 70%. Sold as-is. Dealer fees apply.'
  );
  assert.deepEqual(flags.map(flag => flag.id), [
    'battery-degradation', 'as-is', 'extra-fees'
  ]);
  assert.ok(flags.every(flag => flag.snippet && flag.explanation));
  assert.deepEqual(scanListing(null), []);
  assert.ok(scanListing('No salvage title. Prior salvage title was repaired.')
    .some(flag => flag.id === 'salvage-title'));
  assert.deepEqual(scanListing('No salvage title.'), []);
});

test('offer ladder stays ordered and under asking price', () => {
  const guidance = priceGuidance([
    { price: 20000, mileage: 30000 },
    { price: 22000, mileage: 40000 },
    { price: 24000, mileage: 50000 }
  ], 40000);
  const ladder = offerLadder(guidance, 23000);
  assert.equal(ladder.eligible, true);
  assert.ok(ladder.open < ladder.target);
  assert.ok(ladder.target < ladder.walkAway);
  assert.ok(ladder.walkAway <= 23000);
  assert.ok(ladder.walkAway <= guidance.median);
  const cheap = offerLadder(guidance, 1000);
  assert.ok(cheap.open < cheap.target && cheap.target < cheap.walkAway);
  assert.ok(cheap.walkAway <= 1000);
  assert.equal(offerLadder(guidance, 0).eligible, false);
  assert.equal(offerLadder({ eligible: false }, 23000).eligible, false);
});

test('USD formatter handles invalid values', () => {
  assert.equal(formatUSD(21500), '$21,500');
  assert.equal(formatUSD(NaN), '—');
});
