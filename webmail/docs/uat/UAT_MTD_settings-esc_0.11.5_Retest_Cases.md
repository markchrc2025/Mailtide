# UAT retest: MailTide Web 0.11.5 (MTD-135, Esc in Settings)

Environment: https://mailtide.sentire.solutions. Check /api/health shows build 0.11.5 first.
Account: uat-settings@mailtide.sentire.solutions in the built-in browser (already signed in). Never type a password on production.
Run label "UAT Retest 0.11.5 2026-12-03". Only E-03 and E-03b failed or are new; E-01, E-02, E-04 and E-05 passed on 0.11.4 and are rerun as regressions.

- [ ] **E-01 Esc closes only Settings.** Open an email, open Settings (gear), press Esc. Expected: Settings closes; the same email is still open.
- [ ] **E-02 Dropdown first.** Open an email, open Settings, open any dropdown (for example Time format), press Esc: only the dropdown closes. Press Esc again: Settings closes, the email stays open.
- [ ] **E-03 Signature editor.** Settings, Account, Signatures, Add signature, press Esc. Expected: only the signature editor closes; Settings stays open. Esc again (without clicking anything) closes Settings; the email stays open.
- [ ] **E-03b Editor closed with Cancel.** Settings, Account, Signatures, Add signature, click Cancel, then press Esc. Expected: Settings closes; the email stays open.
- [ ] **E-04 Mail shortcut still works.** With Settings closed and an email open, press Esc. Expected: the email closes (keyboard shortcuts on).
- [ ] **E-05 Regression.** R-04 (Esc on the person menu closes only the menu) still passes.

Change nothing else; no test emails needed.
