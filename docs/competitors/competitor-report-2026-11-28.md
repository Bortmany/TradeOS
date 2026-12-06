# TradeOS — competitor report

*Dated 28 Nov 2026. Product research only: nothing here is trading or investment advice.*

**How this was done.** I read the repo's CONVENTIONS, GO-LIVE and the 28 Nov user-research file, then checked the real code (pages, API routes, database tables, `src/lib/billing/plans.ts`, `src/lib/prop.ts`, connectors and importers) to see what is actually built. I then searched the web in English and Arabic and read the vendors' own pages and their Trustpilot pages where they would load. Reddit could not be read directly; Reddit opinions below come second-hand through review blogs and are marked that way. Many review sites in this market are run by rival journals, so treat their claims with care. This report builds on two earlier ones (`docs/COMPETITOR-ANALYSIS.md`, July 2026, and `docs/competitor-analysis/report-2026-09-01.md`, September 2026) and does not repeat them.

---

## 1. What this app is and who it's for

TradeOS is a trading-discipline app for day traders, mostly people trying to pass or keep a **prop-firm account** (a firm lends you a trading account if you follow its loss rules). You write your own rules, and TradeOS grades every trade against them. You get a 0–100 discipline score with the sums shown, plus prop-firm limit trackers (Topstep, Apex, TPT), live TopstepX warnings every 60 seconds with phone alerts, a pre-trade checklist, a position-size calculator, backtesting, reports and an optional AI coach. It is English only and priced in US dollars (Free / Pro $29 / Elite $59 a month; $290 / $590 a year). It is aimed at a worldwide audience, with Muscat time available and a stated interest in Gulf forex traders on MT5.

---

## 2. Top 5 competitors

| # | Name | Link | Where | Price (Nov 2026) | What they are |
|---|---|---|---|---|---|
| 1 | **TradeZella** | [tradezella.com](https://www.tradezella.com) | Global (US) | No free plan. Essential $35, Pro $59, Ultra $99 a month (since 14 Jul 2026) | The market leader: a full journal with backtesting, AI, a mentor view and a free prop-firm money tracker |
| 2 | **TradesViz** | [tradesviz.com](https://www.tradesviz.com) | Global | Free Basic (stocks only). Pro $19.99, Platinum $29.99 a month; Black Friday prices $13.99 / $20.99 until 30 Nov | A cheap, very deep analytics journal with the widest prop-firm rule library (39+ firms) and a "would I have passed?" checker |
| 3 | **TraderSync** | [tradersync.com](https://tradersync.com) | Global (US) | No free plan, 7-day trial. Pro $29.95, Premium $49.95, Elite $79.95 a month | An older full journal with the most broker links, an AI coach ("Cypher") and phone apps |
| 4 | **Edgewonk** | [edgewonk.com](https://edgewonk.com) | Global (Germany) | $197 a year, or $35 a month (monthly is new in 2026) | A psychology-focused journal; its "Tiltmeter" puts a dollar cost on emotional mistakes |
| 5 | **The prop firms' own dashboards** (Topstep's Daily Risk Lock, FundedNext's app and its AI-assistant link) | [Topstep help](https://help.topstep.com/en/articles/10400735-topstepx-daily-risk-lock), [FundedNext blog](https://fundednext.com/blog/fundednext-mcp-account-data) | Global; FundedNext is UAE-based and big in the Gulf | Free with the account | The firm's own screens show balance, drawdown room and rule breaches. They are free and are the "official" number |

**Also watched, not in the top 5:**
- **Tradervue**: free plan with 30 trades a month; $29.95 / $49.95. It is fading, and reviews say it has no AI.
- **Journali**: $20 a month, has pre-trade checks. Little independent review evidence.
- **TraderWaves**: free plan, Pro $29.99 a month. It has a partly translated Arabic website.
- **TradingView**: has no built-in journal, only community scripts and third-party add-ons.

**Gulf/Arabic finding:** in Arabic searches and Gulf App Store listings I found **no Arabic-first trading journal**. What exists is English apps listed in Gulf stores, Arabic blog articles about keeping a journal, and TraderWaves' half-translated Arabic marketing pages. This gap is real, but there is still no evidence that Gulf traders actually want Arabic screens [Guessing on demand].

---

## 3. Per competitor

### TradeZella
- **Does better than us:**
  - Prop Firm Sync tracks evaluation, reset and activation fees plus payouts, and shows "spent vs earned" and net return. It is free for all users, and costs can be typed in or pulled from a linked bank card.
  - It handles 30/40/50% consistency rules across more firms.
  - It has a read-only **Mentor Mode** for coaches.
  - It connects to many more brokers.
  - It has a large library of guides and content.
- **Users love:** support above everything else. Most 2026 reviews name individual support staff. They also like how easy it is to use and the backtesting. Trustpilot shows 4.8 from 1,094 reviews, 91% five-star.
- **Users hate:**
  - The price. July's rise to $35–$99 and having no free plan is the most common gripe repeated in Reddit summaries (second-hand).
  - AI that runs on metered credits.
  - Sync failures, missing trades and wrong profit figures, which come up again and again in 2024–2026 feedback (second-hand).
  - Lag and long live-chat waits (Trustpilot's own summary).
- Sources: [pricing blog](https://www.tradezella.com/blog/tradezella-pricing), [help centre pricing](https://help.tradezella.com/en/articles/8911582-our-pricing), [Prop Firm Sync](https://www.tradezella.com/prop-firm-sync), [Mentor Mode](https://www.tradezella.com/mentor-mode), [Trustpilot](https://www.trustpilot.com/review/tradezella.com), [review summary](https://traderssecondbrain.com/guides/tradezella-vs-tradersync)

### TradesViz
- **Does better than us:**
  - Ready-made rule profiles for 39+ prop firms and 60+ account set-ups, including FTMO, FundedNext and The5ers.
  - Four kinds of drawdown: end-of-day trailing, intraday trailing, fixed, and trailing until it locks.
  - **Retroactive evaluation**: it runs your past trades against a firm's rules and says pass, fail or still active.
  - A free, unlimited challenge simulator.
  - Phone apps (Mobile V3 in 2026).
  - Far cheaper than us: Pro is $10.49 a month on the yearly plan.
- **Users love:** the price compared with TradeZella, which Reddit praises (second-hand), and how deep the analytics go.
- **Users hate:** that it is overwhelming (the "500+ charts" style). One rival site says its prop support is manual CSV work, but that claim comes from TradeZella's own comparison page and conflicts with TradesViz's pages, so it is unreliable. Prices differ from page to page, even on its own site.
- Sources: [pricing](https://www.tradesviz.com/pricing/), [prop-firm journal](https://www.tradesviz.com/prop-firm-journal/), [prop simulator](https://www.tradesviz.com/prop-firm-simulator/), [2026 changelog](https://www.tradesviz.com/blog/?tag=stats), [review](https://traderssecondbrain.com/guides/tradesviz-review)

### TraderSync
- **Does better than us:** it links to the most brokers, has an AI coach, and has had phone apps for years. Its trade-replay mode and "edge" finder get praise.
- **Users love:** quick support, and sync bugs that get fixed fast once reported.
- **Users hate:**
  - Bugs that drag on for months (a 1-star review, Apr 2026).
  - Premium and Elite features that "don't work" while the basic journal does (Feb 2026).
  - Older but repeated complaints: broker links that miss trades, wrong numbers, and trades stuck showing as open.
  - Having no free plan.
- Sources: [Trustpilot](https://ch.trustpilot.com/review/tradersync.com), [Google Play](https://play.google.com/store/apps/details?id=com.tradersync), [pricing review](https://www.stockbrokers.com/review/tools/tradersync), [pricing guide](https://tradingtoolshub.com/blog/tradersync-pricing-guide-2026/)

### Edgewonk
- **Does better than us:** the **Tiltmeter**. It turns revenge trades and overtrading into a dollar figure, so the trader sees what their emotions cost. It also lets traders build their own statistics in depth.
- **Users love:** analysis depth, value for money and responsive support. Trustpilot shows 4.8 but from only 45 reviews, and the page warns the company hasn't invited reviews lately.
- **Users hate:**
  - No automatic broker import: everything is typed in or loaded from a file.
  - A steep learning curve to set up tags.
  - Its website promises unlimited prop accounts, yet it has no tracking of each firm's rules.
  - Billing and cancellation complaints, reported by one comparison site but not confirmed by me.
- Sources: [Trustpilot](https://ca.trustpilot.com/review/edgewonk.com), [review](https://daytradingtoolkit.com/reviews/edgewonk-review), [comparison](https://traderssecondbrain.com/guides/tsb-vs-edgewonk)

### Prop firms' own dashboards
- **Do better than us:**
  - Their number is the official one, so there is no argument about which "trading day" applies.
  - Topstep lets traders **lock themselves out for the day**, and support can't undo it.
  - FundedNext's app sends alerts near limits. In July 2026 it also started letting traders ask an AI assistant "how much daily drawdown room do I have left?" (still a beta).
- **Users love:** they cost nothing and come with the account [Likely, from the vendors' own descriptions].
- **Users hate:** each one covers one firm only, so a trader with several firms has several screens. They do not grade your own rules or your discipline [Likely, from what they offer; no review evidence gathered].
- Sources: [Topstep Daily Risk Lock](https://help.topstep.com/en/articles/10400735-topstepx-daily-risk-lock), [FundedNext MCP post](https://fundednext.com/blog/fundednext-mcp-account-data), [FundedNext review](https://daytrading.com/fundednext)

---

## 4. Features we're missing, ranked by how much they matter

1. **An up-to-date prop-firm rule library, with dates on each rule set**
   - **What's missing:** TradeOS has only three presets (Topstep 50K, Apex 100K, TPT 50K). The Apex preset still uses the old 30% consistency rule, while new Apex accounts since March 2026 use 50%.
   - **What we'd add:** Apex's current rules, FTMO, FundedNext and FundingPips, several account sizes, a choice of drawdown type, and a "rules last checked on" date.
   - **Why it matters:** one wrong limit makes traders distrust every other number. FundedNext and FundingPips are the Gulf's big firms.
   - **Who has it:** TradesViz (39+ firms), TradeZella.
   - **Effort:** medium. It touches the prop maths, so it needs tests. **[Certain]** that it's missing; **[Likely]** that it's the top priority.
2. **The real cost of a challenge: fees, resets and payouts, showing profit after fees**
   - **What we'd add:** let a trader type in what each prop account cost and paid out.
   - **Why it matters:** many traders look profitable until resets are counted. The market leader gives this away free. Today the database has no fee or payout fields at all.
   - **Who has it:** TradeZella (free).
   - **Effort:** small to medium. It needs a privacy-page update. **[Certain]** missing; **[Likely]** important.
3. **"Would I have passed?": run my past trades against a firm's rules**
   - **Why it matters:** it turns the trader's own history into a pass/fail answer before they buy the next challenge. Our rule engine and backtest portal are a good base for this.
   - **Who has it:** TradesViz (retroactive evaluation and challenge mode).
   - **Effort:** medium. **[Likely]**
4. **"Done for today" self-lock or pledge after a stop or a revenge trigger**
   - **Why it matters:** traders value locking themselves out. Topstep built exactly that, and support cannot undo it. We can't block a broker, but we can show a calm "you're done" screen and mark any later trade as a broken pledge.
   - **Who has it:** Topstep (inside its own platform). Some journals use cooldown timers.
   - **Effort:** medium. **[Likely]**
5. **A read-only mentor view, shared by link and cancelled in one tap**
   - **Why it matters:** having someone else watch is a classic fix for tilt, and TradeZella sells it on every paid plan. Evidence from actual mentors is thin.
   - **Who has it:** TradeZella.
   - **Effort:** medium. Who can see what must be handled carefully. **[Likely]**
6. **Putting a money cost on emotional mistakes, like Edgewonk's Tiltmeter**
   - **What we'd add:** we already detect rule breaks, so we could add "rule-breaking trades cost you $X this month".
   - **Who has it:** Edgewonk, the thing it is best known for.
   - **Effort:** small, because the data already exists. **[Likely]**
7. **More live broker links**
   - **Where we are:** TopstepX is live. MT5 is built but switched off. Everything else comes in by file (Tradovate, NinjaTrader, Rithmic, IBKR, MT5 report).
   - **Why it matters:** rivals have hundreds of broker links. But broken links are also the market's top complaint, so a few reliable ones beat many flaky ones.
   - **Who has it:** TraderSync, TradeZella, TradesViz.
   - **Effort:** large per broker. Switching on MT5 is the cheapest step, but that is an owner sign-up decision. **[Certain]** gap.
8. **Native phone apps**
   - **Where we are:** TradeOS can already be installed from the browser, with icons and a phone-alert service.
   - **Who has it:** TradesViz, TraderSync, FundedNext.
   - **Effort:** large. **[Likely]** that the browser install is enough for now.
9. **Arabic screens and Gulf-friendly defaults**
   - **What we'd add:** Muscat time by default and awareness of evening and Ramadan trading hours.
   - **Why it matters:** no competitor offers this, and the Gulf is a named growth market for prop firms. But nobody has shown that Gulf traders want Arabic for trading tools.
   - **Who has it:** nobody. TraderWaves only has partly translated marketing pages.
   - **Effort:** large. **[Guessing]** on demand. A real user test should settle it before any build.

---

## 5. Traps to avoid

- **Raising prices and removing the free plan.** TradeZella's July price rise and TraderSync's lack of a free plan are the most repeated complaints. Keep the free plan that grades real trades.
- **AI on metered credits that users feel nickel-and-dimed by** (TradeZella). Our fixed daily note allowance is simpler. Keep the coach optional and out of the score.
- **Promising broker links that quietly miss trades or show wrong profit** (TraderSync, TradeZella). Show honest sync status and never fill gaps by guessing.
- **Feature bloat and "500 charts" counts** (TradesViz, TraderSync). Users call it overwhelming, and premium features that half-work cause 1-star reviews.
- **Heavy set-up before the first insight**, like Edgewonk's tag set-up. Our one-tap demo and first-visit import are the right direction.
- **Asking to link a bank card to track fees**, as TradeZella does through Plaid. If we add fee tracking (gap 2), let traders type it in. A bank link adds privacy worry for little gain [Guessing].
- **Claims the product can't back up.** Edgewonk advertises "unlimited prop accounts" but doesn't track each firm's rules. Never put a firm on the preset list unless its rules are current and dated.
- **A bare cooldown timer after a loss.** It can become a countdown to a revenge trade. If we build gap 4, make it a pledge to stop for the session, not a timer.
- **Trials that silently turn into paid plans** (reported about Tradervue, not confirmed). Keep our trial wording honest.

---

## 6. What we already do better (don't remove these)

- **The discipline score grades your own written rules, trade by trade, with the sums shown, and with no AI involved.** Rivals score results (win rate, profit factor) or put AI in the middle. This is TradeOS's core promise and is covered by its own test suite.
- **A free plan that gives a real score** against up to 3 of your own rules. TradeZella and TraderSync have no free plan at all.
- **Live warnings before a breach for TopstepX** (checked every 60 seconds, with phone alerts at set levels). TradeZella's prop page shows only on-screen indicators and does not mention push alerts.
- **Read-only broker links with keys locked away (encrypted), and the server only talks to a fixed list of firms.** This answers the category's biggest complaint about trust and sync.
- **The AI coach is privacy-limited.** It sends only grouped numbers and nothing the trader typed. No rival states this so plainly.
- **Prices:** Pro at $29 is cheaper than TradeZella's $35 entry plan. Elite at $59 is below TraderSync Elite's $79.95. Both have a yearly price worth two months free. (TradesViz is still much cheaper.)
- **Before-the-trade tools:** a pre-trade checklist and a position-size calculator, with MT5 file import and correct forex pips and lots.
- **Muscat time is available**, and no rival mentions Gulf time zones.

---

## 7. Sources

**Repo (read 28 Nov 2026):** `docs/CONVENTIONS.md`, `GO-LIVE.md`, `docs/user-testing/research.md`, `src/lib/billing/plans.ts`, `src/lib/prop.ts`, `src/lib/connectors/firms.ts`, `src/lib/ingestion/adapters/`, `prisma/schema.prisma`, `public/manifest.webmanifest`, the earlier reports `docs/COMPETITOR-ANALYSIS.md` and `docs/competitor-analysis/report-2026-09-01.md`.

**TradeZella:** https://www.tradezella.com/blog/tradezella-pricing · https://help.tradezella.com/en/articles/8911582-our-pricing · https://www.tradezella.com/prop-firm-sync · https://www.tradezella.com/mentor-mode · https://www.trustpilot.com/review/tradezella.com · https://traderssecondbrain.com/guides/tradezella-vs-tradersync · https://pricingsaas.com/companies/tradezella

**TradesViz:** https://www.tradesviz.com/pricing/ · https://www.tradesviz.com/prop-firm-journal/ · https://www.tradesviz.com/prop-firm-simulator/ · https://www.tradesviz.com/blog/?tag=stats · https://traderssecondbrain.com/guides/tradesviz-review · https://tradezella.com/vs/tradesviz

**TraderSync:** https://ch.trustpilot.com/review/tradersync.com · https://play.google.com/store/apps/details?id=com.tradersync · https://www.stockbrokers.com/review/tools/tradersync · https://tradingtoolshub.com/blog/tradersync-pricing-guide-2026/

**Edgewonk:** https://ca.trustpilot.com/review/edgewonk.com · https://daytradingtoolkit.com/reviews/edgewonk-review · https://traderssecondbrain.com/guides/tsb-vs-edgewonk

**Tradervue:** https://traderssecondbrain.com/guides/tradervue-review · https://daytradingtoolkit.com/reviews/tradervue-review · https://www.stockbrokers.com/review/tools/tradervue

**Journali:** https://www.capterra.com/p/10041423/Journali/

**TraderWaves:** https://traderwaves.com/ar/alternative/manual-trading-journal · https://fundedtrading.com/de/best-trading-journal/

**TradingView:** https://in.tradingview.com/script/AJk54vKT-Trade-Checklist-Journal/ · https://www.producthunt.com/products/log-your-trade-trading-journal-for-tv/launches/log-your-trade-a-trading-journal

**Prop firms:** https://help.topstep.com/en/articles/10400735-topstepx-daily-risk-lock · https://fundednext.com/blog/fundednext-mcp-account-data · https://daytrading.com/fundednext · https://fortraders.com/blog/fundednext-rules

**Arabic / Gulf searches:** https://apps.apple.com/qa/app/trader-journal-calc/id6670150070?l=ar · https://apps.apple.com/ae/app/traderlog/id834661268?l=ar · https://fxopen.com/blog/ar/what-is-a-trading-journal-and-how-traders-keep-one/ · https://www.quantum-algo.com/ar/blog/guides/trading-journal-complete-guide/

**Could not read:** Reddit (blocked; opinions above are second-hand through review blogs), journalplus.co's Middle East guide (the page kept redirecting), and App Store ratings for TradeZella (not found).
