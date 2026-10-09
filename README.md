# VoltProof

A buyer-controlled used EV due diligence workbench, inspired by the October 8, 2026 IdeaBrowser email “The CarFax for Electric Vehicles.”

**Live app:** https://voltproof-anchit-jain-s-projects.vercel.app  
**Product plan:** [docs/PLAN.md](docs/PLAN.md)  
**Integration and launch gates:** [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md)

## What works now

- Keep multiple vehicle cases in this browser and export/import them as JSON.
- Decode a 17-character VIN with NHTSA vPIC and review recall campaigns for its model year, make, and model.
- Enter comparable listings and get a mileage-adjusted indicative range and draft offer ladder after three valid comps.
- Record battery claims and evidence sources, scan pasted listing text for rule-based indicators, and prepare a printable pre-inspection brief.
- Track manual closing checks. The app never contacts a seller or moves money.

The VIN lookup sends the VIN to the Vercel function and NHTSA; other case data is browser-local and unencrypted. Browser storage can be cleared by the user or browser, so export important work. Model-year recall campaigns do **not** establish which recalls are open for a specific VIN. Use [NHTSA's VIN recall lookup](https://www.nhtsa.gov/recalls) for that.

No licensed listing feed, battery testing provider, mechanic dispatch, negotiation service, payment flow, account system, or cloud sync is connected. The broader broker service is specified in the plan and requires vendor, operational, and legal setup.

## Development

This repository is intentionally dependency-light. GitHub Actions runs `npm run check` and `npm test` on every push. Vercel builds from the private GitHub repository. The app uses static HTML/CSS/JS and one read-only serverless VIN route. No environment secrets are required for this release.
