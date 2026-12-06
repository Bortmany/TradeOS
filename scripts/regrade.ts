// TradeOS — re-grade saved trades against the current rulebooks, without
// changing any trade.
//
//   npm run db:regrade                      # every user in the database
//   npm run db:regrade -- demo@tradeos.app  # one user, by email
//
// It runs the same compliance recompute the app runs after every trade change:
// it (re)writes the saved rule checks, each trade's compliance score, the
// discipline snapshots and any rule alerts. It never deletes or edits a trade,
// account, rulebook or user, so it is safe on a database with real data. Use it
// when the Rule Engine page says "Not scored yet" for trades that exist (for
// example a demo desk seeded before the seed's grading step was fixed).

import { allowServerOnlyImports } from "./server-only-shim";

allowServerOnlyImports();

async function main(): Promise<void> {
  const { prisma } = await import("../src/lib/db");
  const { recomputeUserCompliance } = await import("../src/lib/rules/recompute");
  const email = process.argv[2]?.trim().toLowerCase();
  try {
    const users = await prisma.user.findMany({
      where: email ? { email } : {},
      select: { id: true, email: true },
      orderBy: { createdAt: "asc" },
    });
    if (users.length === 0) {
      console.log(email ? `No user with the email ${email}.` : "No users in this database.");
      process.exitCode = email ? 1 : 0;
      return;
    }
    for (const u of users) {
      await recomputeUserCompliance(u.id);
      const checks = await prisma.ruleEvaluation.count({ where: { userId: u.id } });
      console.log(`Re-graded ${u.email}: ${checks} saved rule checks.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Re-grade failed:", (err as Error).message);
  process.exit(1);
});
