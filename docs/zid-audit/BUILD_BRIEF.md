# Brief: wave 1 after the Zid audit

Goal (owner): LAK must be «أجمل منهم بمراحل» and really work («عمل وليس شكل»), no flattery. Read `docs/zid-audit/PLAN.md`, your area's audit file (named in your task) for what Zid does and the concrete proposal, and `docs/lak-experience/BUILD_GROUP_BRIEF.md` (AR/EN, RTL, 1440/390/dark, states, `SaveBar`+`useUnsaved`, `logAction`, no invented data, external things labelled «محاكاة»). Never copy Zid's wording or layout; solve the merchant job better.

Rules:
- Work in `/home/user/lak` on the files of your area. Other agents work in parallel on other areas; shared files (`shell.tsx`, `pages.tsx`, `model/tools.ts`, `src/ds/*`, `merchant/*.ts`) only with small Edit calls after re-reading. Don't commit or push.
- Reuse existing domain stores and models; never duplicate data. Keep existing tests green; update a test only when the behaviour change is intended, and say so.
- No real payments or messages; never change plan entitlements or hold real merchants' funds.
- Own dev server on your port (`npx vite --port <port> --strictPort`, background). `./node_modules/.bin/tsc --noEmit` and `npx vitest run` must be green.

Done means, and report it with numbers:
1. Unit tests for every new rule.
2. Playwright journey on your port at 1440 Arabic and 390 English dark: the merchant completes each new task end to end, the result is visible where it should be (and survives navigation), edge/error states shown, no horizontal scroll, no console errors.
3. Before/after screenshots to `/tmp/claude-0/-home-user/7536aa9b-f02c-5949-a16d-47d1ee073bf7/scratchpad/wave1/<area>/`.
Report ≤300 words: what was built per item, what was verified (numbers), what is simulated or left for later and why.
