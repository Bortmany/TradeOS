import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userHasBacktestRun } from "@/lib/backtest-data";

// Runs before this page's loading screen is sent, so a missing backtest is a
// real 404 rather than "Page not found" with a 200 status (see the trade
// page's layout for the full reason).
export default async function BacktestDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!(await userHasBacktestRun(user.id, id))) notFound();
  return children;
}
