// Vercel Node function: GET /api/vin?vin=...
// NHTSA recall results describe a model year, make and model, not an individual VIN.
const DECODE_SOURCE = 'NHTSA vPIC DecodeVinValues';
const RECALL_SOURCE = 'NHTSA recallsByVehicle';
const TOTAL_TIMEOUT_MS = 9000;

async function getJson(url, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('upstream_timeout');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      redirect: 'error',
    });
    if (!response.ok) throw new Error('upstream_http');
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function reportDate(input) {
  const raw = value(input);
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  return match ? match[3] + '-' + match[2] + '-' + match[1] : raw;
}

function value(input) {
  return typeof input === 'string' ? input.trim() : '';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use GET.' });
  }

  const raw = req.query && req.query.vin;
  const vin = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
    return res.status(400).json({ ok: false, error: 'Enter a 17-character VIN without I, O, or Q.' });
  }

  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  let decoded;
  try {
    const url = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/' +
      encodeURIComponent(vin) + '?format=json';
    const payload = await getJson(url, deadline);
    if (!payload || !Array.isArray(payload.Results) || !payload.Results[0] || typeof payload.Results[0] !== 'object') throw new Error('upstream_shape');
    decoded = payload.Results[0];
  } catch (_) {
    return res.status(502).json({ ok: false, error: 'Vehicle decode is temporarily unavailable.' });
  }

  const codes = value(decoded.ErrorCode).split(',').map((code) => code.trim());
  if (codes.includes('1')) {
    return res.status(422).json({ ok: false, error: 'NHTSA reports an invalid VIN check digit.' });
  }

  const year = Number(decoded && decoded.ModelYear);
  const make = value(decoded && decoded.Make);
  const model = value(decoded && decoded.Model);
  if (!Number.isInteger(year) || year < 1981 || year > new Date().getUTCFullYear() + 2 || !make || !model) {
    return res.status(422).json({ ok: false, error: 'NHTSA could not identify this vehicle from the VIN.' });
  }

  let campaigns = [];
  let recallsAvailable = false;
  let recallsError = 'unavailable';
  try {
    const url = new URL('https://api.nhtsa.gov/recalls/recallsByVehicle');
    url.searchParams.set('modelYear', String(year));
    url.searchParams.set('make', make);
    url.searchParams.set('model', model);
    const payload = await getJson(url, deadline);
    if (!payload || !Array.isArray(payload.results) || !payload.results.every((item) => item && typeof item === 'object')) throw new Error('upstream_shape');
    campaigns = payload.results;
    recallsAvailable = true;
    recallsError = null;
  } catch (_) {
    // Keep the decoded vehicle useful while making recall availability explicit.
  }

  return res.status(200).json({
    ok: true,
    vin,
    vehicle: {
      year,
      make,
      model,
      trim: value(decoded.Trim),
      bodyClass: value(decoded.BodyClass),
      fuelType: value(decoded.FuelTypePrimary),
      electrificationLevel: value(decoded.ElectrificationLevel),
    },
    recalls: campaigns.map((item) => ({
      campaignNumber: value(item.NHTSACampaignNumber),
      component: value(item.Component),
      summary: value(item.Summary),
      remedy: value(item.Remedy),
      consequence: value(item.Consequence),
      manufacturer: value(item.Manufacturer),
      parkIt: item.parkIt === true,
      parkOutSide: item.parkOutSide === true,
      overTheAirUpdate: item.overTheAirUpdate === true,
      reportDate: reportDate(item.ReportReceivedDate),
    })),
    source: {
      decode: DECODE_SOURCE,
      recalls: RECALL_SOURCE,
      fetchedAt: new Date().toISOString(),
      recallsScope: 'model-year',
      recallsVinSpecific: false,
      recallsAvailable,
      recallsError,
      recallsQuery: { modelYear: year, make, model },
    },
  });
};
