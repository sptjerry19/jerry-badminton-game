# B06 local Kai wardrobe acceptance

Raw browser checks: production-browser.json. Actual application dev entry, isolated Chrome, fixtures via DevHooks only. No physical-phone, account-sync, or other character claims.

- B06-01: tested real wardrobe entry, four single-slot changes, named B persistence on reload, and recall of both A and B. Additional individual slot mesh checks are in isolated/fitting-browser.json.
- B06-02: owned and locked items previewed, including rotation; locked item could neither apply nor save. Cancelling/closing left the real match on set A.
- B06-03: retired shoe item repaired to A without dropping other valid items B; player moved in the actual match. Valid replacement saved and survived reload.
- B06-04: actual match jump-smash A and B preserved impact tick, speed, launch vector, landing, and stamina although cosmetic string width/height rose 14%. Supplemental active-swing GLB fixture records zero events one millimetre outside the authoritative threshold and one event one millimetre inside, for either cosmetic set.
