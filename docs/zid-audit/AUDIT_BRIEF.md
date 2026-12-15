# Brief: auditing Zid's demo dashboard (read-only)

Goal (owner, verbatim): «شف مزاياهم وشكل لوحة التحكم مابي نفسهم ابي اجمل منهم بمراحل ودقق على كل ميزه … لا اريد مجامله».

Access: Zid's own public demo button. Use `require('/tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/zid/open.js')(viewport)` → `{ b, ctx, d }` where `d` is the logged-in demo dashboard page (`https://dashboard.zid.sa/ar-sa/stores/127604`). Open a fresh one per viewport; it can take ~30 s.

Hard rules:
- READ-ONLY. It is a shared demo store. Open forms, modals, tabs, filters and dropdowns to see every field and option, but NEVER press save/publish/delete/send/pay/install/activate/submit, never import or upload. Cancel/close dialogs.
- Don't bypass any protection. If a page needs a host the proxy blocks, note it and move on (don't probe hosts).
- No credentials, tokens or customer data in notes or screenshots (customer names/phones in the demo are masked; still avoid close-ups).
- Don't copy Zid's wording, names or layout into LAK. Learn the merchant job, then design ours better.

For every screen in your area (follow every sub-link and tab): URL; what the merchant can do; every field/option/filter/bulk action/state (empty, loading, error); time-to-task and clicks; visual quality (hierarchy, density, typography, Arabic quality, consistency); mobile at 390 (horizontal scroll? usable?); and bugs. Screenshots at deviceScaleFactor 1 to `/tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/zid/<area>/`.

Then compare with LAK (repo `/home/user/lak`, live `https://lak-experience-preview.onrender.com/#/dashboard`; sections in `src/surfaces/dashboard/pages.tsx`, apps in `src/surfaces/dashboard/apps/free/registry.ts`, earlier Salla matrix `docs/salla-audit/MATRIX.md`). Open the matching LAK screens on the live link to judge, don't guess from code.

Write `docs/zid-audit/<area>.md` in Arabic:
1. جدول: الشاشة/الميزة في زد — ماذا تفعل — عند لك؟ (موجود/جزئي/غير موجود/لك أفضل) — أين في لك — حكم صريح.
2. «أين زد أفضل منا فعلًا» — honest, specific, with screenshot names.
3. «أين لك أفضل».
4. «اقتراحات تجعل لك أجمل بمراحل» — concrete, buildable, ranked by merchant impact, each with the LAK file(s) to change.
Do not edit LAK code and do not commit. Report ≤300 words: screens covered, counts per status, top 5 gaps, top 5 design improvements, anything you couldn't open.
