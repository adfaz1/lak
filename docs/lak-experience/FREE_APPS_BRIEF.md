# Brief: building LAK free apps

The owner wants 40 free LAK apps that merchants need most, all his own (no third-party brand impersonation), all free, each verified working. Ten exist; you build some of the 30 new ones registered in `src/surfaces/dashboard/apps/free/registry.ts` (read it, plus `index.tsx`, `screens.tsx`, `icons.tsx`, and two finished examples: `bar.tsx`/`bar-model.ts`/`bar-store.tsx` and `whatsapp.tsx`/`whatsapp-model.ts`). Follow `docs/lak-experience/BUILD_GROUP_BRIEF.md` rules (AR/EN, RTL, 1440/390/dark, states, `SaveBar`+`useUnsaved`, `logAction`, no invented data, simulated externals labelled).

For each of your apps:
1. `apps/free/<id>.tsx` settings screen registered in `SCREENS` in `screens.tsx` (re-read before editing; other agents add their own lines — only add yours).
2. Pure rules in `apps/free/<id>-model.ts` with vitest tests.
3. Its effect where it belongs — storefront (`src/surfaces/storefront`, small additive edits, only when installed AND on via `isOn(freeAppsStore.get(), id)`), checkout, orders, inbox, inventory, etc. Reuse existing domain stores; never duplicate data.
4. A results card from real data (or clearly «محاكاة» counts from this session).
5. Verify in the browser on your own dev port: install from `#/dashboard/apps/free/<id>` (click «ثبّت مجانًا», confirm «ثبّت»), change a setting, save, see the effect (in the store where applicable), pause → effect disappears, resume. No horizontal scroll at 390, no console errors. Save screenshots to `/tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/apps-<group>/`.
6. `tsc --noEmit` and `npm test` green (others edit in parallel; fix only yours).
Keep each app focused and genuinely useful; quality over breadth. Report ≤300 words: each app's route, what it does, its verified effect, what is simulated.
