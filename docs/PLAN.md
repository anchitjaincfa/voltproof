# VoltProof product plan

## Source and decision

This plan is grounded in the IdeaBrowser email received Thursday, October 8, 2026, subject “The CarFax for Electric Vehicles.” Its relevant idea, “The EV broker: Carfax for electric cars,” describes a buyer giving a budget and desired car, then a service that finds underpriced used EVs, orders a battery health report, sends an EV mechanic to inspect, negotiates the price, and charges either a flat fee per car or a percentage of a broker fee. The linked full opportunity page was gated; this plan does not claim to reproduce it. The name VoltProof and all scope decisions below are product proposals.

The product should evolve from a self-serve buying workbench into an assisted EV buying service. Phase 1 must be useful without implying that a listing was searched, a battery was tested, a mechanic was dispatched, or a price was negotiated. Later phases unlock each claim only after the operational, data, licensing, and legal requirements are met.

## Customer, job, and promise

Initial customer: a US used-EV buyer comparing a few vehicles who is unsure how to interpret battery condition, recalls, and total cost. Secondary customers: first-time EV buyers, households replacing an ICE car, and buyers shopping remotely. Job: narrow a budget-constrained search to a car the buyer understands, with evidence for every material claim. Promise: one decision workspace from budget to offer, with uncertainty and provenance visible.

Positioning: “Know the EV before you buy.” Avoid promising a “Carfax” equivalent until vehicle history and battery data licenses support it. The broker promise requires actual sourcing, field inspection, negotiation, and transaction support.

## End-to-end journeys and capabilities

1. **Intake:** capture budget, cash/down payment, financing assumptions, tax and registration region, desired make/model or vehicle class, range needs, charging access, commute, timeline, radius, must-haves, and trade-in. Show affordability as a range, not a guaranteed payment.
2. **Discovery:** ingest permitted listings, deduplicate by VIN and seller, normalize trim, equipment and price, record listing URL and observation time, flag stale or incomplete data, and let buyers save alternatives. “Underpriced” requires comparable sold or asking data, mileage, condition, location, title, battery and fee adjustments plus a confidence band.
3. **Evidence dossier:** decode VIN, display model-year recall campaigns with a prominent instruction to verify VIN-specific open recalls with NHTSA or the manufacturer; gather title/history via a licensed provider, seller documents, service history, warranty terms, photos and ownership disclosures. Missing evidence is “unknown,” never “clear.”
4. **Battery health:** explain chemistry, usable capacity and degradation, range estimate, charging behavior, thermal management, battery warranty and test method. Accept a provider report or technician result with date, odometer, test conditions, method and limitations. Never infer measured state of health from VIN or age alone.
5. **Independent EV inspection:** schedule a qualified third-party mechanic, buyer consent, seller access, scope and quote; collect structured findings on high-voltage system, charging, fault codes, tires, brakes, suspension, collision indicators and road test. Separate observed defects from estimates and recommendations.
6. **Decision and negotiation:** compare all-in cost, evidence gaps, repair exposure and alternatives; create an offer brief with cited comparables, inspection findings and a target/walk-away range. Human-approved outreach and negotiation log in the broker phase; no fabricated savings.
7. **Closing and aftercare:** checklist for title, lien, taxes, incentives eligibility, financing, insurance, charger, warranty transfer and delivery. Record actual final price and any broker fee. Follow up on defects and satisfaction.

Buyer-facing states: lead → criteria set → candidates saved → evidence gathering → inspection requested → report reviewed → offer authorized → negotiation → closed/lost. Every state has owner, timestamps, explicit unknowns, and reversible edits. The self-serve release exposes only states supported by real operations.

## Release sequence

### Phase 0: research and foundations (weeks 0–2)

Interview 15–25 US used-EV buyers and 5–10 sellers/inspectors; validate largest uncertainties and willingness to pay. Confirm legal treatment of vehicle brokering and referral fees in first launch states with counsel. Evaluate listing, history, battery and inspection partners for coverage, cost, rights to display/store data, rate limits and SLA. Define privacy policy and support path.

### Phase 1: honest self-serve workbench (weeks 2–6)

Responsive browser-local workbench for multiple saved cases with a one-case-at-a-time switcher. Each case has a buyer budget and desired EV, a manually entered candidate and listing details, user-entered price comparables, a battery-evidence area, an EV inspection checklist, and an offer/negotiation worksheet. Inputs and progress persist in the browser. A buyer can switch, edit and delete cases, clearing their local data. A lookup result kept with a case must retain its original retrieval time and be labeled stale when revisited. The current release has no full search-criteria capture or side-by-side candidate view; those remain roadmap capabilities. Public NHTSA VIN decode and model-year campaigns are labeled with source and retrieval time. An empty model-year campaign list is not a VIN-specific clearance, and a make/model naming mismatch may also produce an empty list. The lookup sends the VIN to NHTSA; explain this before submission. Add copy explaining no live listing feed, no VIN-specific open-recall result, no measured battery health, and no broker action. No payment flow or lead submission until service operations exist. A research waitlist is the sole exception if it has explicit opt-in, privacy copy, and a named response owner. Export/share is explicit user action and must protect VIN and financial data.

### Phase 2: evidence and assisted pilot (weeks 6–12)

With signed provider agreements, add licensed listing and history data; pilot battery tests and technician dispatch in one geography. Add accounts, secure backend persistence, consent, provider orders, human case dashboard, payments/refunds, support and audit log. Cap pilot volume to inspection capacity. Verify each provider response and field workflow end to end before marketing that capability.

### Phase 3: broker operation (months 3–6)

Launch sourcing and negotiation in approved jurisdictions with trained staff, seller contact rules, signed buyer authorization, transparent compensation, conflicts disclosure, fee terms and complaint handling. Track achieved price against contemporaneous comparable range, including inspection and transaction costs. Expand geography only when unit economics, supplier coverage and QA thresholds hold.

### Phase 4: scale and defensibility (months 6–12)

Automate listing freshness and comp matching, improve battery benchmark cohorts, build partner quality scores, offer repeatable inspection SLAs, and develop referral channels. Evaluate dealer and marketplace partnerships after validating buyer trust and conflict controls.

## Architecture and data

Phase 1: static frontend on Vercel, one serverless GET endpoint for public NHTSA calls, browser-local storage for buyer inputs. Avoid analytics payloads containing VIN, address or finances. Deploy previews and production with branch protection, secrets only in hosting settings, dependency and accessibility checks, and error monitoring with request redaction.

Phases 2–4: authenticated API, relational database, object storage for documents, background jobs for provider ingestion, partner adapters, staff case console, payment processor, role-based permissions and audit events. Keep providers replaceable behind normalized interfaces. Store raw third-party payloads only if contracts permit. Use explicit retention and deletion schedules, encryption in transit/at rest, staff least privilege, and incident response.

Core entities: BuyerProfile, SearchBrief, CandidateVehicle, ListingObservation, PriceComparable, EvidenceArtifact, BatteryAssessment, InspectionOrder, InspectionFinding, RecallCampaign, NegotiationAuthorization, OfferEvent, Transaction, Fee, Consent and AuditEvent. Every evidence row needs source, scope (VIN/model/market), observedAt, fetchedAt, expiry, provider license and confidence. CandidateVehicle should key by VIN only when validated; a manual candidate without VIN remains valid but unverified. Financial values store currency and provenance. Never merge different trim or title condition silently.

## Trust, safety and compliance gates

Public model-year campaigns are possible recalls, not a VIN-specific open-recall verdict. A zero-campaign API result is not proof of no open recalls; direct buyers to NHTSA’s VIN lookup or OEM dealer. A VIN decode is identity metadata, not a title or ownership check. Battery estimates and inspection findings display test conditions and scope. All recommendations show missing evidence and human review points; never silently mark a car safe or underpriced.

Before charging or brokering: obtain state-specific legal advice on licensing, fee structure, referral/commission rules, seller disclosure, advertising and consumer protection; establish terms, cancellation/refund policy, complaint handling, insurance and contractor agreements. Check provider terms before scraping, caching or redistributing listings/reports. Do not build a marketplace ingestion path on unlicensed scraping. Human approval precedes outbound negotiation and purchase commitments.

## Business model and economics

Test two quoted models: fixed fee per completed engagement and a percentage-based broker fee where lawful. Publish price and what is included before ordering any paid service; never tie claimed savings to a fabricated baseline. Unit economics per completed purchase = collected fee minus lead acquisition, staff sourcing/negotiation time, data fees, battery report, mechanic/dispatch, payment costs, support, refunds and insurance allocation. Model a lost-case cost because many buyers will not close. Early experiments should measure willingness to pay for dossier only, inspection coordination, and full broker service. Establish contribution margin targets before scaling paid acquisition.

## Go-to-market and learning

Start in one EV-dense metro with organic search around used-EV diligence, buyer community interviews, mechanic/dealer partnerships and transparent example dossiers using consented or synthetic cars. Build a referral loop from completed buyers and independent inspectors. Separate educational content from paid rankings; disclose partner incentives. Test demand with a waitlist only if it names pilot geography, expected services and response time honestly.

North-star metric: purchases completed with documented buyer satisfaction and a full evidence trail. Supporting metrics: qualified brief completion; candidate-to-inspection conversion; report turnaround; percentage of dossiers with verified battery evidence; price estimate calibration; offer acceptance; fee conversion; contribution margin; refund/complaint rate; recall-link clickthrough; post-purchase defect rate at 30/90 days. Segment by vehicle, region and acquisition channel. Guardrails: zero unsupported VIN-specific recall claims, zero paid orders without consent, zero unauthorized seller outreach.

## Acceptance criteria and open blockers

Phase 1 passes when a buyer can create, switch, edit and delete browser-local cases; enter a budget, desired EV, one candidate and user-supplied comps within each case; review a battery-evidence area and EV inspection checklist; run a valid VIN lookup; see explicit source/time/scope; and draft an offer without any simulated provider result being presented as real. Full criteria capture and side-by-side comparison are future work, not Phase 1 acceptance gates. Invalid VIN and upstream failures must be distinguishable from a clean result. Mobile keyboard, contrast and screen-reader checks pass; no personal inputs appear in application logs or analytics; hosting access-log retention and redaction for GET VIN URLs must be documented before launch.

Assisted pilot passes when a real order has consent, quote, provider confirmation, status and report, refund handling, audit trail and support owner; staff can reproduce the provenance of every claim; a buyer can see actual fee terms and authorize each negotiation. Broker launch remains blocked on jurisdictional legal review, insurance, partner contracts, reliable field coverage, calibrated comps and a measurable contribution margin. These are launch gates, not optional backlog items.
