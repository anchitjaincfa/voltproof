# Integrations and data contracts

## Phase 1: NHTSA public endpoints

The sole server-side integration is GET `/api/vin?vin=<17-character VIN>`. The function accepts uppercase or lowercase VINs, trims surrounding spaces, rejects nonstandard characters including I/O/Q, and contains no application-level VIN logging or persistence. Because the VIN is in the GET URL, hosting and upstream access logs may retain it; the service must not claim zero retention. It calls [NHTSA vPIC DecodeVinValues](https://vpic.nhtsa.dot.gov/api/) to identify year, make, model, trim, body class and primary fuel type, then calls [NHTSA recallsByVehicle](https://www.nhtsa.gov/nhtsa-datasets-and-apis) with year, make and model. The two calls share a nine-second total deadline. A vPIC failure returns an error. If recall retrieval fails after a successful decode, the endpoint returns a partial success with an empty array and explicit unavailability metadata; the array must never be interpreted as a zero-campaign result in that state. The function sets `Cache-Control: no-store` for this response.

Successful JSON contract:

```json
{
  "ok": true,
  "vin": "17_CHARACTER_VIN",
  "vehicle": {
    "year": 2022,
    "make": "Example",
    "model": "Example",
    "trim": "",
    "bodyClass": "",
    "fuelType": "Electric",
    "electrificationLevel": "BEV (Battery Electric Vehicle)"
  },
  "recalls": [
    {
      "campaignNumber": "example",
      "component": "example",
      "summary": "example",
      "remedy": "example",
      "consequence": "example",
      "manufacturer": "example",
      "parkIt": false,
      "parkOutSide": false,
      "overTheAirUpdate": false,
      "reportDate": "2022-01-27"
    }
  ],
  "source": {
    "decode": "NHTSA vPIC DecodeVinValues",
    "recalls": "NHTSA recallsByVehicle",
    "fetchedAt": "ISO-8601 UTC timestamp",
    "recallsScope": "model-year",
    "recallsVinSpecific": false,
    "recallsAvailable": true,
    "recallsError": null,
    "recallsQuery": { "modelYear": 2022, "make": "Example", "model": "Example" }
  }
}
```

A `400` means malformed VIN; `405` means wrong HTTP method; `422` means vPIC could not identify the vehicle or reported a bad VIN check digit; `502` means the decode source failed or returned unusable data. Errors have `{ "ok": false, "error": "..." }`. When `source.recallsAvailable` is `true`, a zero-length `recalls` array means the model-year endpoint returned no campaigns for that query. When it is `false`, `recalls` is also empty, `source.recallsError` is `"unavailable"`, and the UI must display “Recall data unavailable” rather than a zero-campaign claim. When `source.recallsAvailable` is `true`, `source.recallsError` is `null`. `ok: true` confirms the VIN decode only; clients must also inspect `source.recallsAvailable` before describing recall data. It may also reflect a mismatch between vPIC and the recall index's make/model naming. It never proves this VIN has no open recalls. Do not show “recall-free,” “clear,” or “repaired” based on this endpoint. Give buyers a link to [NHTSA’s VIN-specific recall lookup](https://www.nhtsa.gov/recalls) and the manufacturer/dealer for confirmation.

The server sends the VIN to NHTSA to decode it. vPIC decoding does not prove that a VIN was actually issued or that the vehicle exists. The app code does not persist the VIN, but hosting and upstream infrastructure may retain the GET URL or request metadata. Non-EV VINs may decode; the UI must not present them as eligible EV candidates. Production logging and analytics must redact query strings; review hosting access logs before promising no retention. Apply platform rate limiting to this endpoint before production and respect NHTSA traffic controls. There is no API key or licensed vehicle-history coverage here.

## Later provider adapters

Each proposed integration needs a contract, security review and service owner before being represented as live:

| Capability | Candidate source | Required proof before launch |
| --- | --- | --- |
| Listings and comps | Licensed marketplace/feed or dealer partner | Display/cache rights, refresh interval, coverage, deduplication, comparable methodology |
| Title, accident and service history | Licensed vehicle-history provider | VIN match, disclosure language, coverage limitations, report rights |
| Battery health | OEM data access, diagnostic provider or qualified field test | Consent, test method, timestamp, odometer, usable-capacity basis, uncertainty |
| Inspection | Insured independent EV technician network | Credentials, scope, scheduling SLA, seller access, signed report and dispute path |
| Payments | Payment processor | Fee disclosure, authorization, refunds, chargebacks and tax treatment |
| Messaging | Email/SMS provider | Opt-in, templates, suppression, audit and no unauthorized seller contact |

Adapters normalize provider outputs into evidence artifacts with source, scope, observed/fetched times and license. A missing or failed provider response remains `unknown`; it must not silently become a favorable result. A broker may only negotiate after explicit buyer authorization and the jurisdictional/contractual gates in [PLAN.md](PLAN.md).
