# A03 browser evidence

The unchanged acceptance run passed 18/18:
`npm run test -- tests/acceptance/Gameplay.test.ts`.

Supplement with Microsoft Edge at 1366×768, Vietnamese locale, loading
actual modules from the Vite development entry point. Conditions were
driven through the public logic/event interfaces, without changes to source,
tests or fixtures in the repository.

- A03-02: four mirrored service-edge cases and four mirrored singles
  return-edge cases. Checks use the configured cork radius and +1 mm.
  Each case awards one point, on the correct side, despite a repeated landing.
- A03-03: both eventual winners for 11 and 21, scoring every rally from
  0–0. Checks score parity, one interval only for 21, caps 15/30,
  one final event and no additional event after a stale landing plus 5 seconds.
- A03-04: each hitter side × net return, net cross-and-in, body and out
  of hall. Net contact itself is nonterminal; duplicate floor contact after
  the final ruling awards no repeat point.
- A03-07: exact signed contact data is queued through GameEvents and rendered
  by the real HUD in Edge. This intentionally controls contact time rather than
  requiring a physical swing to generate exact milliseconds. Each fixture emits
  one event and makes one visible aria-live text update. The final miss is not
  a contact event. Screenshots are of the live HUD fixture, not full real rally
  evidence.
