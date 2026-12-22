---
name: babylittlemax-ux
description: "Trigger: BabyLittleMax UX, checkout, agency finder, mobile flow, design review. Improve buyer comprehension and branch confirmation."
license: Apache-2.0
metadata:
  author: "maximopeoficiales"
  version: "1.0"
---

## Activation Contract
Use for buyer-facing copy, interaction, previews, and testing in this repository. Read `references/buyer-journey.md` before designing.

## Hard Rules
- Treat the buyer as someone who already bought clothing and needs to name the correct Shalom pickup agency; BabyLittleMax is the seller, Shalom is the courier.
- Geolocation only sorts. The buyer chooses an agency, reviews it on the map, confirms it, enters details, then reviews the WhatsApp message. Never send or store personal details automatically.
- Give every action one unambiguous verb and a visible result; avoid decorative notifications and invented claims about delivery.
- Design for 390px mobile first, then desktop. Preserve keyboard focus, readable text, reduced motion, map fallback, errors, and an explicit route back to change agency.

## Decision Gates
| Situation | Action |
| --- | --- |
| Agency selected from list | Show name and location; move to map review. |
| Marker selected | Update summary without skipping confirmation. |
| Buyer confirms in map | Advance to details; popup confirmation can perform this action. |
| No map or location permission | Keep searchable list and an accessible confirmation route. |

## Execution Steps
1. Write the buyer's question and next action for each step before drawing UI.
2. Use real agency content from `data/agencies.json`; label illustrative mockups clearly.
3. Check viewport screenshots at 390px and desktop; test selection, change, confirmation, form errors and fallback.

## Output Contract
Return concise buyer journey, observed friction, decisions, and mobile/desktop evidence.

## References
- `references/buyer-journey.md`
