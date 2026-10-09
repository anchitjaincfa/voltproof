import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/vin.js';

const VIN = '5YJ3E1EAXJF000001';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function request(method, vin) {
  const res = response();
  await handler({ method, query: { vin } }, res);
  return res;
}

function json(body, ok = true) {
  return { ok, json: async () => body };
}

test('rejects non-GET methods and malformed VINs without calling NHTSA', async () => {
  const prior = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('fetch should not run'); };
  try {
    const method = await request('POST', VIN);
    assert.equal(method.statusCode, 405);
    assert.equal(method.headers.Allow, 'GET');
    assert.equal(method.body.ok, false);

    for (const vin of ['', 'ABC', '5YJ3E1EA7JF00000I']) {
      const invalid = await request('GET', vin);
      assert.equal(invalid.statusCode, 400);
      assert.equal(invalid.body.ok, false);
    }
  } finally {
    globalThis.fetch = prior;
  }
});

test('maps vPIC vehicle and model-year recall campaigns with explicit scope', async () => {
  const prior = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('DecodeVinValues')) {
      return json({ Results: [{
        ErrorCode: '0',
        ModelYear: '2018',
        Make: 'TESLA',
        Model: 'Model 3',
        Trim: 'Long Range',
        BodyClass: 'Sedan/Saloon',
        FuelTypePrimary: 'Electric',
        ElectrificationLevel: 'BEV (Battery Electric Vehicle)',
      }] });
    }
    return json({ results: [{
      NHTSACampaignNumber: '22V001000',
      Component: 'ELECTRICAL SYSTEM',
      Summary: 'Sample summary',
      Remedy: 'Sample remedy',
      Consequence: 'Sample consequence',
      Manufacturer: 'Tesla, Inc.',
      parkIt: true,
      parkOutSide: false,
      overTheAirUpdate: true,
      ReportReceivedDate: '27/01/2022',
    }] });
  };
  try {
    const res = await request('GET', VIN.toLowerCase());
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.vin, VIN);
    assert.deepEqual(res.body.vehicle, {
      year: 2018,
      make: 'TESLA',
      model: 'Model 3',
      trim: 'Long Range',
      bodyClass: 'Sedan/Saloon',
      fuelType: 'Electric',
      electrificationLevel: 'BEV (Battery Electric Vehicle)',
    });
    assert.equal(res.body.recalls.length, 1);
    assert.equal(res.body.recalls[0].reportDate, '2022-01-27');
    assert.equal(res.body.recalls[0].parkIt, true);
    assert.equal(res.body.source.recallsScope, 'model-year');
    assert.equal(res.body.source.recallsVinSpecific, false);
    assert.equal(res.body.source.recallsAvailable, true);
    assert.equal(res.body.source.recallsError, null);
    assert.deepEqual(res.body.source.recallsQuery, { modelYear: 2018, make: 'TESLA', model: 'Model 3' });
    assert.match(res.body.source.fetchedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(calls.length, 2);
    const decodeUrl = new URL(calls[0]);
    const recallUrl = new URL(calls[1]);
    assert.equal(decodeUrl.hostname, 'vpic.nhtsa.dot.gov');
    assert.match(decodeUrl.pathname, /5YJ3E1EAXJF000001/);
    assert.equal(recallUrl.hostname, 'api.nhtsa.gov');
    assert.equal(recallUrl.searchParams.get('modelYear'), '2018');
    assert.equal(recallUrl.searchParams.get('make'), 'TESLA');
    assert.equal(recallUrl.searchParams.get('model'), 'Model 3');
    assert.equal(recallUrl.href.includes(VIN), false);
    assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
  } finally {
    globalThis.fetch = prior;
  }
});

test('returns partial success when recalls are unavailable', async () => {
  const prior = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('DecodeVinValues')) {
      return json({ Results: [{ ErrorCode: '0', ModelYear: '2018', Make: 'TESLA', Model: 'Model 3' }] });
    }
    return json({ message: 'unavailable' }, false);
  };
  try {
    const res = await request('GET', VIN);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.vehicle.model, 'Model 3');
    assert.deepEqual(res.body.recalls, []);
    assert.equal(res.body.source.recallsAvailable, false);
    assert.equal(res.body.source.recallsError, 'unavailable');
    assert.deepEqual(res.body.source.recallsQuery, { modelYear: 2018, make: 'TESLA', model: 'Model 3' });
    assert.match(res.body.source.fetchedAt, /^\d{4}-\d{2}-\d{2}T/);
  } finally {
    globalThis.fetch = prior;
  }
});

test('rejects a VIN when vPIC reports a failed check digit', async () => {
  const prior = globalThis.fetch;
  globalThis.fetch = async () => json({ Results: [{
    ErrorCode: '1',
    ModelYear: '2018',
    Make: 'TESLA',
    Model: 'Model 3',
  }] });
  try {
    const res = await request('GET', VIN);
    assert.equal(res.statusCode, 422);
    assert.match(res.body.error, /check digit/i);
  } finally {
    globalThis.fetch = prior;
  }
});

test('empty model-year campaigns remain a successful, scoped result', async () => {
  const prior = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('DecodeVinValues')
    ? json({ Results: [{ ErrorCode: '0', ModelYear: '2018', Make: 'TESLA', Model: 'Model 3' }] })
    : json({ results: [] });
  try {
    const res = await request('GET', VIN);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.deepEqual(res.body.recalls, []);
    assert.equal(res.body.source.recallsScope, 'model-year');
    assert.equal(res.body.source.recallsVinSpecific, false);
    assert.equal(res.body.source.recallsAvailable, true);
    assert.equal(res.body.source.recallsError, null);
  } finally {
    globalThis.fetch = prior;
  }
});

test('returns JSON 502 if VIN decode fails or has an unusable shape', async () => {
  const prior = globalThis.fetch;
  try {
    for (const payload of [null, { Results: [] }]) {
      globalThis.fetch = async () => payload === null ? json({}, false) : json(payload);
      const res = await request('GET', VIN);
      assert.equal(res.statusCode, 502);
      assert.equal(res.body.ok, false);
      assert.match(res.body.error, /decode/i);
      assert.equal(res.headers['Cache-Control'], 'no-store');
    }
  } finally {
    globalThis.fetch = prior;
  }
});

test('a malformed recall payload also preserves the decoded vehicle', async () => {
  const prior = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('DecodeVinValues')
    ? json({ Results: [{ ErrorCode: '0', ModelYear: '2018', Make: 'TESLA', Model: 'Model 3' }] })
    : json({ results: [null] });
  try {
    const res = await request('GET', VIN);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.vehicle.year, 2018);
    assert.deepEqual(res.body.recalls, []);
    assert.equal(res.body.source.recallsAvailable, false);
    assert.equal(res.body.source.recallsError, 'unavailable');
  } finally {
    globalThis.fetch = prior;
  }
});
