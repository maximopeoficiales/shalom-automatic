---
name: babylittlemax-design-system
description: "Trigger: BabyLittleMax design system, visual redesign, brand tokens, responsive components. Ground interfaces in the real shop identity."
license: Apache-2.0
metadata:
  author: "maximopeoficiales"
  version: "1.0"
---

## Activation Contract
Use whenever designing BabyLittleMax interfaces or design artifacts. Read `references/visual-contract.md` and the existing logo assets first.

## Hard Rules
- Start with the supplied brown/white llama logo. Never redraw a different animal as the official mark; use `assets/babylittlemax-mark.jpg` in small circles, `assets/babylittlemax-logo.jpg` where the whole wordmark fits.
- Use semantic color/type/space tokens, consistent component states, real addresses, and an honest buyer goal. Keep the map and agency name more prominent than decoration.
- Reject the generic three-identical-cards dashboard, ornamental uppercase eyebrow labels, fake metrics, gradients, excessive pills, and decorative arrows unless they clarify the actual workflow.
- Treat desktop and mobile as distinct compositions of the same system; preserve readable contrast, clear tap targets, focus and reduced motion.

## Decision Gates
| Context | Visual choice |
| --- | --- |
| Desktop | Efficient branch search and map review, with details present but secondary until confirmed. |
| Mobile | Short content hierarchy; one clear next action per step and no horizontal overflow. |
| Mockup | Use actual brand mark and realistic branch names; label any nonfunctional map as illustrative. |

## Execution Steps
1. Record a compact token palette and type scale; map it to existing CSS variables before adding new values.
2. Design one distinctive, credible purchase-support experience; critique each decorative element against buyer needs.
3. Compare desktop and mobile screenshots with the current site; fix readability and navigation before delivery.

## Output Contract
Return tokens, component/state decisions, screenshots or preview paths, and accessibility findings.

## References
- `references/visual-contract.md`
