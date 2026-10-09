const VIN_MAP = Object.freeze({
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9
});
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0
});

function finiteNumber(value, suffix = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/,/g, '');
  const pattern = suffix === 'miles'
    ? /^(?:\d+(?:\.\d+)?)\s*(?:mi(?:les)?)?$/i
    : /^\$?\s*(?:\d+(?:\.\d+)?)\s*(?:USD)?$/i;
  return pattern.test(cleaned) ? Number(cleaned.replace(/[^0-9.]/g, '')) : null;
}

function roundedDollar(value) {
  return Math.round(value);
}

function quantile(sorted, fraction) {
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

// valid means 17-character VIN syntax is usable; check digit mismatches are warnings
// because the North American check digit rule is not universal.
export function validateVin(vin) {
  const normalized = typeof vin === 'string' ? vin.trim().toUpperCase() : '';
  if (!normalized) return { valid: false, normalized, error: 'Enter a VIN.' };
  if (normalized.length !== 17) {
    return { valid: false, normalized, error: 'A VIN must contain exactly 17 characters.' };
  }
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalized)) {
    return { valid: false, normalized, error: 'A VIN cannot contain I, O, Q, spaces, or symbols.' };
  }
  const total = [...normalized].reduce((sum, character, index) => {
    const value = /[0-9]/.test(character) ? Number(character) : VIN_MAP[character];
    return sum + value * VIN_WEIGHTS[index];
  }, 0);
  const check = total % 11 === 10 ? 'X' : String(total % 11);
  if (normalized[8] !== check) {
    return { valid: true, normalized, error: null,
      warning: 'The check digit differs from the North American VIN formula. Verify it with the manufacturer.' };
  }
  return { valid: true, normalized, error: null };
}

export function normalizeComp(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const price = finiteNumber(input.price) ?? finiteNumber(input.askingPrice);
  const mileage = finiteNumber(input.mileage, 'miles') ?? finiteNumber(input.miles, 'miles');
  if (price === null || mileage === null || roundedDollar(price) < 1 || mileage < 0 ||
      price > 1000000 || mileage > 1000000) return null;
  const yearNumber = finiteNumber(input.year);
  const year = yearNumber !== null && Number.isInteger(yearNumber) &&
    yearNumber >= 1980 && yearNumber <= 2100 ? yearNumber : null;
  let sourceUrl = null;
  if (typeof input.sourceUrl === 'string') {
    try {
      const parsed = new URL(input.sourceUrl.trim());
      if (parsed.protocol === 'https:') sourceUrl = parsed.href;
    } catch { /* An invalid URL is not a source. */ }
  }
  return {
    price: roundedDollar(price),
    mileage: Math.round(mileage),
    year,
    trim: typeof input.trim === 'string' ? input.trim.trim().slice(0, 120) : null,
    sourceUrl
  };
}

export function priceGuidance(comps, targetMileage) {
  const ineligible = (reason, count = 0) => ({
    eligible: false, median: null, low: null, high: null, count, reason
  });
  if (!Array.isArray(comps)) return ineligible('Add at least three comparable listings.');
  const target = finiteNumber(targetMileage, 'miles');
  if (target === null || target < 0 || target > 1000000) {
    return ineligible('Enter a valid target mileage.');
  }
  const valid = comps.map(normalizeComp).filter(Boolean);
  if (valid.length < 3) return ineligible('Add at least three valid comparable listings.', valid.length);
  const adjusted = valid.map(comp => {
    const rawAdjustment = (comp.mileage - target) * 0.06;
    const cappedAdjustment = Math.max(-comp.price * 0.2, Math.min(comp.price * 0.2, rawAdjustment));
    return Math.max(1, comp.price + cappedAdjustment);
  }).sort((a, b) => a - b);
  const median = roundedDollar(quantile(adjusted, 0.5));
  const low = Math.min(median, roundedDollar(quantile(adjusted, 0.25)));
  const high = Math.max(median, roundedDollar(quantile(adjusted, 0.75)));
  return { eligible: true, median, low, high, count: valid.length, reason: null };
}

const LISTING_FLAGS = [
  { id: 'salvage-title', pattern: /\b(?:salvage|rebuilt|branded)\s+title\b/i,
    explanation: 'A branded title can affect safety, financing, insurance, and resale value.' },
  { id: 'lemon-buyback', pattern: /\b(?:lemon\s+law|manufacturer\s+buyback|buyback\s+vehicle)\b/i,
    explanation: 'A manufacturer buyback or lemon history needs independent review.' },
  { id: 'flood-damage', pattern: /\b(?:flood(?:ed)?|water)\s+(?:damage|history)\b/i,
    explanation: 'Water damage is especially concerning for electrical and battery systems.' },
  { id: 'battery-degradation', pattern: /\b(?:battery\s+(?:degrad(?:ed|ation)|health\s+(?:below|under)\s*\d+%?)|(?:reduced|limited)\s+(?:battery\s+)?range)\b/i,
    explanation: 'Reduced battery health or range can materially affect value.' },
  { id: 'missing-battery-report', pattern: /\b(?:no|without|missing)\s+(?:battery\s+)?(?:health|diagnostic)\s+report\b/i,
    explanation: 'Ask for a recent battery health report before relying on range claims.' },
  { id: 'charging-problem', pattern: /\b(?:charging\s+(?:issue|problem|fault)|(?:dc|fast)\s+charg(?:ing|er)\s+(?:issue|problem|fault))s?\b/i,
    explanation: 'Charging faults can be expensive and should be independently diagnosed.' },
  { id: 'as-is', pattern: /\bas[\s-]+is\b/i,
    explanation: 'An as-is sale shifts more repair risk to the buyer.' },
  { id: 'conditional-price', pattern: /\b(?:price\s+(?:includes|requires)\s+(?:financ(?:e|ing)|rebate)|financ(?:e|ing)\s+(?:required|only))\b/i,
    explanation: 'The advertised price may depend on financing or incentives you cannot use.' },
  { id: 'extra-fees', pattern: /\b(?:dealer|documentation|doc|reconditioning|processing)\s+fees?\b/i,
    explanation: 'Confirm all mandatory fees in the out-the-door price.' }
];

function snippetAround(text, index, length) {
  const start = Math.max(0, index - 65);
  const end = Math.min(text.length, index + length + 95);
  return (start ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim() +
    (end < text.length ? '…' : '');
}

export function scanListing(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const body = text.slice(0, 50000);
  return LISTING_FLAGS.flatMap(flag => {
    const pattern = new RegExp(flag.pattern.source, 'gi');
    for (const match of body.matchAll(pattern)) {
      const preceding = body.slice(Math.max(0, match.index - 18), match.index);
      if (/\b(?:no|not|never|without|free\s+of)\s*$/i.test(preceding) &&
          flag.id !== 'missing-battery-report') continue;
      return [{
        id: flag.id,
        snippet: snippetAround(body, match.index, match[0].length),
        explanation: flag.explanation
      }];
    }
    return [];
  });
}

export function offerLadder(guidance, askingPrice) {
  const ineligible = reason => ({
    eligible: false, open: null, target: null, walkAway: null, reason
  });
  const asking = finiteNumber(askingPrice);
  if (asking === null || asking < 3 || asking > 1000000) {
    return ineligible('Enter a valid asking price.');
  }
  if (!guidance || guidance.eligible !== true ||
      ![guidance.low, guidance.median, guidance.high].every(
        value => Number.isFinite(value) && value > 0
      ) ||
      guidance.low > guidance.median || guidance.median > guidance.high) {
    return ineligible('Add three valid comparable listings for price guidance.');
  }
  const walkAway = Math.min(Math.floor(asking), Math.round(guidance.median));
  if (walkAway < 3) return ineligible('The asking price is too low for an offer ladder.');
  const target = Math.max(2, Math.min(walkAway - 1, Math.round(walkAway * 0.97)));
  const open = Math.max(1, Math.min(target - 1, Math.round(target * 0.94),
    Math.round(guidance.low * 0.94)));
  return { eligible: true, open, target, walkAway, reason: null };
}

export function formatUSD(value) {
  return Number.isFinite(value) ? usd.format(value) : '—';
}
