# TradeOS: who the users are and what they will want (refreshed 28 Nov 2026)

**The short version.** Since the 7 Sep research, TradeOS has built most of what that research asked for: the free plan now grades trades against real rules, there is a yearly price, TopstepX is checked every 60 seconds with phone warnings, and there is a pre-trade checklist, a position-size calculator, an AI coach, a weekly review and a backtesting portal [Certain, repo: `src/lib/billing/plans.ts:40-57,64`; `src/app/(app)/checklist`, `size`, `coach`, `backtest`, `reports/review`; `src/lib/live/poller.ts`; `src/lib/push/`]. So the open questions have changed. They are no longer "does the basic loop work?" but three new ones. **Are the prop-firm rule sets correct and wide enough?** Today there are three hard-coded presets, one account size each, and the Apex one still uses the old 30% rule. **Does the app tell traders what the challenges really cost them?** And **does it help a trader stop for the day, not just warn him?** Two more findings come from the Gulf, where the owner is based. The region is now named by prop firms as a top growth market, and the firms growing fastest there are forex/MT5 firms (FundedNext, FundingPips) that TradeOS has no presets for [R1][R3].

Nothing in this file comes from a real TradeOS user. Every persona is a composite of public evidence and repo documents. Where the evidence is thin, the line says **[reasoning]**.

No competitor report was found in `docs/competitors/`: the folder does not exist yet. This round therefore used the older `docs/competitor-analysis/report-2026-09-01.md` (via the September sources) plus fresh web evidence. No YouTube walkthrough of a competitor turned up in search, so no Higgsfield video analysis was run.

---

## 1. Personas

Each persona is a composite. The previous three (Deval, Farah, Marcus) are kept: their evidence still holds and the September user test confirmed that the core loop lands for them [Certain, D4]. Two personas are new.

### Deval, the Evaluation Grinder (kept)
- **Goal:** pass a Topstep or Apex futures evaluation without breaking a drawdown or consistency rule.
- **Context:** probably on his second to fourth paid attempt. One dataset of about 100,000 traders found an average spend of about $800 per account across about three challenges, and only about 7% ever got a payout [Certain, R2 — Sept 2024, the newest hard dataset found].
- **Device:** a laptop while trading, a phone for checking afterwards [reasoning].
- **Language:** English.
- **What would make him leave:** a rule set that doesn't match the challenge he actually bought. Today the Apex preset uses the old 30% consistency rule, but new Apex accounts since 1 March 2026 use 50% and choose between end-of-day and intraday drawdown [Likely, R4; Certain, D2].

### Farah, the Funded Defender (kept)
- **Goal:** never breach on a funded account, and get paid.
- **Context:** she wants a record she trusts more than the firm's own dashboard [Likely, D8 §3].
- **Device:** phone push warnings during the session. These now exist [Certain, `src/lib/push/`].
- **Language:** English.
- **What would make her leave:** the app's "trading day" not matching the firm's. TradeOS counts days midnight to midnight New York time, while Topstep's day runs from 6 PM to 6 PM. The owner accepted this as a known gap on 2 Oct [Certain, D3 item E3].

### Marcus, the Serial Restarter (kept, with a change of emphasis)
- **Goal:** stop paying for resets.
- **Context:** the free-tier worry from September is solved, because the free plan now grades trades against up to 3 rules [Certain, D1]. His real unanswered question is "after fees, am I up or down?" One founder of a prop-trader journal put it plainly: *"A lot of traders think they're profitable… but when you include challenge fees and resets, they're actually negative."* [Certain, R11]. Resets typically cost $50–100 each [Likely, R15].
- **Language:** English.
- **What would make him leave:** a dashboard that shows trading profit while hiding the $800 he spent getting there [reasoning, built on R2 and R11].

### Khalid, the Gulf evening forex trader (new)
- **Goal:** pass a FundedNext or FundingPips forex challenge on MT5 alongside a day job.
- **Context:**
  - Prop firms named the Middle East and North Africa a top growth priority in Feb 2026. One firm's manager said *"The GCC is constantly showing double-digit growth"* [Certain, R1].
  - Two UAE prop firms, FundedNext and FundingPips, placed second and fourth in Deloitte's Middle East Fast 50 [Likely, R3].
  - Both firms run on MT4/MT5 (FundedNext also on cTrader and Match-Trader), with daily-loss and consistency rules that differ from plan to plan [Likely, R6].
  - Some big firms block Middle East sign-ups entirely, which pushes Gulf traders toward the firms that accept them [Likely, R16].
- **Timing:** he trades in the evening. The New York open is 6:30 PM Muscat time from November to March and 5:30 PM from March to November. During Ramadan that falls right on iftar. His weekend is Friday and Saturday, but Friday is a full US trading day [reasoning, clock arithmetic].
- **Device:** phone first [reasoning].
- **Language:** probably comfortable in English for trading terms. Whether he wants Arabic screens is unknown; no evidence was found either way [reasoning].
- **What would make him leave:**
  - no preset for his firm. TradeOS has an MT5 import and a read-only MT5 link (switched off), but no forex-firm presets [Certain, D2; `src/lib/connectors/metaapi.ts`].
  - times shown in New York time only. Asia/Muscat is now in the time-zone list [Certain, D6].

### The Mentor (new, thin evidence)
- **Who:** a coach or more experienced friend who reviews a trader's week.
- **Evidence it is real:**
  - TradeZella sells "Mentor Mode": *"Mentors get view-only access to your Dashboard, Trade Log, Notebook, strategies, and Reports… Students choose which accounts to share… can revoke a mentor's access anytime with one click"*. It is available on all paid plans [Certain, R8].
  - A 1-star TradeZella review says *"I come for trade Zella because one of them my mentor"* [Certain, R10, 22 Jun 2026].
  - Paid mentorship programmes use mandatory journal review as their accountability tool [Likely, R18].
- **Device:** laptop [reasoning].
- **What would make them leave:** having to pay for a seat just to look [reasoning].
- **Caveat:** this persona has the thinnest evidence of the five. There is no direct quote from a mentor.

---

## 2. Ranked wishlist (Kano)

"Built?" was checked against the code files in the repo on 28 Nov 2026, not against a running app [Likely]. "Spec?" names a spec in `Agents/docs/specs/tradeos/`.

### Must-have: they leave without it

| # | What they want | Why | Evidence | Built? | Spec? |
|---|---|---|---|---|---|
| M1 | **Prop-firm rule sets that are correct for the challenge they actually bought**: Apex's new 50% rule, the EOD/intraday drawdown choice, several account sizes, a "rules last checked on" date | One wrong number destroys trust in every other number. Firms change their rules often | R4 (Apex, Mar 2026), R5 (FTMO's 3%/5% daily limits and 50% best-day rule), R6; D2 shows 3 presets, one size each, Apex at 0.3 | **Partly.** 3 presets; Apex is out of date | **None** |
| M2 | Every number agrees with every other number (one clock, one account status, one alert) | The September test's top trust-breaker | D4 findings 1, 5, 6 | Largely built (zone labels, honest alerts, dismiss) | one-clock-one-status, quick-wins, live-links |
| M3 | A real score on the free plan | Gives free users the "aha" moment | D1 | **Built** (3 rules, free) | pricing |
| M4 | Clean import for their platform (TopstepX CSV, MT5 file) | Sync problems are the category's top complaint | R13; D4 "What worked well" | Built for CSV and MT5 files | forex-cfd-maths |
| M5 | A per-trade breakdown of which rule each trade broke, in plain English | The screen both September testers loved | D4 | Built | — |

### Expected: they assume it is there

| # | What they want | Why | Evidence | Built? | Spec? |
|---|---|---|---|---|---|
| E1 | **The real cost of the challenge**: evaluation fees, resets, activation fees and payouts per prop account, giving "net after fees" | The market leader now ships this free to every user; it is Marcus's real question | R9: TradeZella *"Track every dollar spent on evaluations, activation fees, and resets… Automatically log payouts"*, free to all; R11; R2 | **No** (no fee or payout fields, D5) | **None** |
| E2 | Live warnings before a breach (50/80/100% of a limit), on the phone | Warnings only help if they arrive in time | D8; R7 | Built for TopstepX (60 s) plus push | live-links |
| E3 | Reports you can aim at any date | Reports were stuck on "today" in September | D4 finding 2 | Built (`report-navigator.tsx`) | reach-your-own-history |
| E4 | Yearly price with a discount | Every competitor offers one | D8 S55 | **Built** ($290/$590) | pricing |
| E5 | Firm-accurate trading day (Topstep 6 PM to 6 PM; FTMO resets at midnight Central Europe) | A daily-loss figure measured over the wrong window misleads | D3 E3; R5 | **No.** Owner kept midnight New York for now | None (deferred) |
| E6 | Installable phone app with a proper icon | Phone-first audience | D4 finding 15 | Push service worker now exists; icon status not re-checked | live-links |

### Delighters: they tell a friend

| # | What they want | Why | Evidence | Built? | Spec? |
|---|---|---|---|---|---|
| D1 | **"Done for today" pledge**: when the daily stop or a revenge trigger is hit, the trader taps "I'm done today". The app then shows a calm locked-day screen until the next session, and any trade imported after that is flagged as "broke the pledge" | Topstep's own platform lets traders lock their limits for the day and says support can't undo it, so traders value pre-commitment. TradeOS can't block orders (it is read-only), but it can make the promise visible and grade it | R7 (Topstep Daily Risk Lock, Personal Daily Loss Limit, Lockout); R14 (cooldown timers in rival apps, with the warning that a bare timer becomes "a licence to revenge trade at minute 31"); Mobbin M3 Opal, M4 Jomo | **No.** Warnings exist; there is no pledge or locked-day state | **None** |
| D2 | **Mentor view**: invite a coach or friend by link; they see the score, violations and reports read-only; revoke in one tap | The category leader sells it; accountability is the classic cure for tilt | R8, R10, R18; Mobbin M5 Alma, M6 Clue, M7 Flo | **No** | **None** |
| D3 | Forex-firm presets (FundedNext, FundingPips, FTMO) on top of the MT5 import | Opens the Gulf market where the growth is | R1, R3, R5, R6 | **No** | None (forex-cfd-maths covers pips and lots, not firm rules) |
| D4 | A pre-trade "traffic light" that grades the next setup | Journali sells this as "TradeCheck" | R12 (Capterra, Apr 2026) | **Partly.** Checklist and size calculator exist, but neither gives a verdict | before-and-during-a-trade |
| D5 | Ramadan- and evening-aware session view (Muscat time, iftar overlap) | Khalid trades the New York open at iftar | [reasoning] | Muscat zone exists; nothing Ramadan-aware | None |
| D6 | Calendar coloured by discipline, not by profit | Still not shipped; the current calendar colours by money only | D8; `pnl-calendar.tsx` has no score | No | None |

---

## 3. Predicted change requests (first month)

1. **"Your Apex numbers are wrong. My account has the 50% rule and EOD drawdown."** Lands on: Prop page, "Add prop tracker" dialog [Likely, R4 + D2].
2. **"Where's FTMO / FundedNext / FundingPips?"** Lands on: the same dialog. Most likely from MT5 users and Gulf users [Likely, R1, R3, R6].
3. **"My daily loss here doesn't match Topstep's."** Lands on: dashboard meter and Prop page, because of the 6 PM vs midnight day [Certain gap, D3; the complaint itself is reasoning].
4. **"I passed, but am I actually up after resets?"** Lands on: Prop page and dashboard [Likely, R9, R11].
5. **"Let me lock myself out after I hit my stop."** Lands on: dashboard live meter and push warning [Likely, R7, R14].
6. **"Can my mentor see this without my password?"** Lands on: Settings [Likely, R8].
7. **"Show times in Muscat by default and remember that I trade evenings."** Lands on: Settings, then every timestamp [reasoning, D6].
8. **"Is there Arabic?"** Lands on: landing page and Settings. No evidence was found either way; it is listed so a real test can settle it [reasoning].

---

## 4. Three questions only real users can answer

1. **Do Gulf traders on MT5 forex challenges want TradeOS at all, or is it a US-futures tool to them?** And would Arabic screens change that? (This tests Khalid, the least-evidenced persona who matters most to the owner.)
2. **Would a trader really tap "I'm done today" and respect a screen that can't actually block him, or ignore it?** A read-only app can only make the promise visible (D1).
3. **Do traders want the app to know their fees and payouts, or does typing them in (or linking a bank, as TradeZella does) feel too personal?** This decides whether E1 is a must-have or a chore.

---

## 5. What was confirmed, what was wrong, what's new (diff against 7 Sep 2026)

**Confirmed:**
- Deval, Farah and Marcus are still the core.
- Trust comes from numbers that agree with each other (the September test proved this).
- The prop-firm rule sets need to know which date and version of a firm's rules apply. September flagged the Apex 30%→50% change; it is still not fixed in `prop.ts` [Certain, D2].
- Journali's pre-trade check still exists [Likely, R12].

**Wrong or now out of date:**
- "The free tier has the rule engine turned off": fixed.
- "There is no annual price": fixed.
- "TradeOS only grades after the fact": partly fixed. TopstepX is now near-live with phone warnings.
- "Tradoshi's free 'Oshi score'": could not be re-confirmed this round; the search found nothing. Treat it as unverified.
- The September report's spec status lines ("NOT BUILT") look stale against the code. A builder should check before relying on them.

**New:**
- The Gulf is a named growth market for prop firms, led by forex/MT5 firms [R1, R3].
- The market leader now tracks challenge fees and payouts for free [R9] and sells a mentor view [R8].
- Topstep's own Daily Risk Lock shows traders value locking themselves out [R7].
- FTMO's 1-Step challenge has a 3% daily limit and a 50% best-day rule [R5].

**History:**
- 7 Sep 2026: first version (117 claims, mostly search snippets).
- 28 Nov 2026: this refresh (repo re-checked, 18 web sources, 7 Mobbin flows; a competitor-reports folder was not yet present).

---

## 6. Hand-off

**Spec next (top three, not built, not covered by any spec in `Agents/docs/specs/tradeos/`):**
1. **Prop-firm rule library refresh (M1 + D3):** keep each firm's rules as dated, versioned entries with several account sizes. Fix Apex to the March 2026 rules, add FTMO and the two big Gulf forex firms, and show "rules checked on [date]" on every tracker.
2. **"Done for today" pledge (D1):** when a stop or revenge trigger fires, let the trader commit to stopping. The app then shows a calm locked-day screen until the next session and grades any later trade as a broken pledge, without ever touching the broker.
3. **True cost of the challenge (E1):** let a trader record the fees, resets, activation charges and payouts for each prop account, so the Prop page shows "net after fees" next to trading profit.

**For `ui-designer`:** D1 (locked-day screen; Mobbin prior art M3 Opal, M4 Jomo) and E1 ("at risk" money card; M2 Rocket Money, M1 Klarna). D2, the mentor view (M5–M7), is the next candidate after these three.

**Standards flags for whoever specs these:**
- E1 collects new personal financial data, so the privacy page must change.
- M1 touches the prop maths beside the core guarantee, so it needs tests.
- D1 adds a new mutation, which needs a rate limit.

---

## 7. Sources

| # | Claim | Type | Confidence | Source | Date |
|---|---|---|---|---|---|
| R1 | MENA a top prop-firm growth priority; "GCC constantly showing double-digit growth"; $100K challenge costs $500–600 | fetched page | Certain | [Finance Magnates](https://www.financemagnates.com/forex/brokers/constantly-showing-double-digit-growth-why-mena-is-prop-tradings-most-wanted-market) | 5 Mar 2026 |
| R2 | ~7% of traders get a payout; ~$800 spent per account across ~3 challenges; 78% male | fetched page | Certain (older than 2 years is close; newest hard data found) | [Finance Magnates](https://www.financemagnates.com/forex/exclusive-only-7-of-300000-prop-trading-accounts-achieved-payouts/) | 18 Sep 2024 |
| R3 | FundedNext #2 and FundingPips #4 in Deloitte Middle East Fast 50 | search snippet | Likely | [Finance Magnates](https://www.financemagnates.com/forex/prop-trading-firms-among-fastest-growing-tech-names-in-the-middle-east-deloitte-says/) | May 2026 |
| R4 | Apex 1 Mar 2026: 50% consistency (legacy 30%), EOD or intraday drawdown, one-time fees | search snippets (third-party, disagree on details) | Likely | [dev.to](https://dev.to/acesley_chan_5b46dfd6bd24/apex-just-doubled-its-consistency-rule-from-30-to-50-heres-who-gets-richer-and-who-gets-culled-4n5i), [damnpropfirms](https://damnpropfirms.com/trading-guides/apex-trader-funding-profit-target-and-payout-ladder-rules-2026/), [phidias](https://phidiaspropfirm.com/education/apex-trader-funding-4-0-explained) | Apr–Jul 2026 |
| R5 | FTMO: 3% daily (1-Step) / 5% (2-Step), reset at midnight CE(S)T, 50% best-day rule on 1-Step | search snippets | Likely | [ftmo.com trading objectives](https://ftmo.com/en/trading-objectives/), [propfirm-escape-pod](https://propfirm-escape-pod.pages.dev/blog/ftmo-evaluation-rules-2026) | 2026 |
| R6 | FundedNext: rules vary by plan, 40% consistency on some, MT4/MT5/cTrader/Match-Trader; FundingPips MT4/MT5, four challenge types | search snippets | Likely | [fundednext.com futures rules](https://fundednext.com/static/general-rules/futures/trading-objectives), [velotrade](https://velotrade.com/prop-firms/compare/fundednext-vs-fundingpips), [proptradingvibes](https://proptradingvibes.com/blog/fundingpips-rules-overview) | 2026 |
| R7 | Topstep Daily Risk Lock: traders lock limits for the day, unlock 5 PM CT, support can't reverse; session Lockout button | search snippet (fetch returned 404) | Likely | [help.topstep.com](https://help.topstep.com/en/articles/10400735-topstepx-daily-risk-lock), [Personal DLL](https://help.topstep.com/en/articles/9772296-topstepx-personal-daily-loss-limit) | undated |
| R8 | TradeZella Mentor Mode: view-only, student picks accounts, one-click revoke, all paid plans | fetched page | Certain | [tradezella.com/mentor-mode](https://www.tradezella.com/mentor-mode) | undated (2026) |
| R9 | TradeZella Prop Firm Sync tracks fees, resets, activations, payouts; consistency 30/40/50%; free to all users | fetched page | Certain | [tradezella.com/prop-firm-sync](https://www.tradezella.com/prop-firm-sync) | undated (2026 campaign code) |
| R10 | 1-star review: slow support, "$29 just to track trades", came because of a mentor | fetched page | Certain | [Trustpilot TradeZella p.7](https://uk.trustpilot.com/review/tradezella.com?page=7) | 22 Jun 2026 |
| R11 | "traders think they're profitable… with challenge fees and resets, they're actually negative" (founder, no replies) | fetched page | Certain | [Product Hunt, TraderCore](https://www.producthunt.com/p/tradercore/i-built-a-trading-journal-specifically-for-prop-traders-looking-for-honest-feedback) | ~Mar 2026 ("8mo ago") |
| R12 | Journali TradeCheck: pre-trade gate with green/yellow/red verdict | search snippet | Likely | [Capterra](https://www.capterra.com/p/10041423/Journali/) | 23 Apr 2026 |
| R13 | Broker-sync, bugs and slow support are the top TradeZella/TraderSync complaints (~37% of negatives) | search snippet | Likely | [traderssecondbrain](https://traderssecondbrain.com/guides/tradezella-vs-tradersync) | 2026 |
| R14 | Rival apps use cooldown timers after losses; a bare timer can become "a licence to revenge trade at minute 31" | search snippets | Likely | [traderssecondbrain case study](https://traderssecondbrain.com/guides/case-study-revenge-trading-fix), [mql5 cooldown habit](https://www.mql5.com/en/blogs/post/780049) | 2026 |
| R15 | Resets often $50–100; three resets on a $50K account about $456 | search snippet | Likely | [damnpropfirms](https://damnpropfirms.com/trading-guides/prop-firm-reset-fees-when-to-pay-vs-walk-away/) | Jul 2026 |
| R16 | The5ers' restricted-countries list hits the Middle East | search snippet | Likely | [Finance Magnates](https://www.financemagnates.com/forex/prop-trading-in-the-uae-a-side-by-side-review-of-how-high-profit-splits-attract-traders/) | 2026 |
| R17 | TraderSync Android reviews: login failures, replay not reaching journal (old, 2020) | search snippet | Likely (dated) | [Google Play](https://play.google.com/store/apps/details?id=com.tradersync) | 2020 |
| R18 | Mentorship programmes use mandatory journal review; coach-facing journals exist | search snippets | Likely | [journalplus](https://journalplus.co/best/trading-mentorship-programs), [traderinsight.pro](https://traderinsight.pro/for/coaches) | 2026 |
| M1 | Klarna: set a monthly budget, "$100 left of $100" bar | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/196009d5-59eb-4071-baeb-e129ee722d56) | — |
| M2 | Rocket Money: budget card with "At Risk" badge and "slow down to $45/day" advice | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/191dce99-d2af-4c33-98a1-8f3d157ba922) | — |
| M3 | Opal: "When I reach limit… then block until tomorrow", with a difficulty setting | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/18fdde2e-896b-44d6-812b-da8b745f2599) | — |
| M4 | Jomo: rules list with limits and a locked state | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/3b113e31-701b-4dbe-ab40-82fb2ea2e584) | — |
| M5 | Alma: "Coach connect", weekly summary emailed to a coach, Remove Coach | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/c730c596-ad48-4135-b4d9-e239f5a7dcdd) | — |
| M6 | Clue Connect: consent checkbox, invite, remove connection | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/a1663af5-6362-41aa-be38-006ab66cf903) | — |
| M7 | Flo for Partners: FAQ on what is shared, pairing code, "stop sharing at any time" | Mobbin flow | Certain | [mobbin](https://mobbin.com/flows/1254fe86-1a6b-45bd-b405-a165cefde6d1) | — |
| D1 | Free plan has rule engine (3 rules); yearly prices $290/$590 | repo | Certain | `src/lib/billing/plans.ts:40-57,64,96` | — |
| D2 | Only 3 presets (Topstep 50K, Apex 100K at 30%, TPT 50K) | repo | Certain | `src/lib/prop.ts:35-74` | — |
| D3 | Owner kept midnight-New-York trading day; Topstep's starts 6 PM | repo | Certain | `docs/decisions/step-5-6-owner-answers.md:19,54` | 1–2 Oct 2026 |
| D4 | September user-test findings and what worked | repo | Certain | `docs/user-testing/report.md` | 7 Sep 2026 |
| D5 | No challenge-fee or payout fields in the database | repo | Certain | `prisma/schema.prisma` (search: fee/reset/payout) | — |
| D6 | Asia/Muscat in the time-zone list | repo | Certain | `src/lib/utils.ts:112` | — |
| D8 | Previous research (S-numbered sources) | repo | Certain | this file, 7 Sep 2026 version | 7 Sep 2026 |

**Could not fetch (snippet only):** reddit.com (blocked), help.topstep.com Daily Risk Lock (404). **Not looked at this round:** Edgewonk, TradesViz and Tradervue updates since September; Arabic-language trading communities; any Gulf app-store reviews.

**Claim count:** about 46 tagged claims. 27 are sourced: 17 Certain (fetched pages, Mobbin, repo) and 10 Likely (search snippets). 19 are **[reasoning]** or rest only on reasoning (Gulf trading hours, Arabic demand, the device split, the Mentor persona's needs, the leave-triggers).
