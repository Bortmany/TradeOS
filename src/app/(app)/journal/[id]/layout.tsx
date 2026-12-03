import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { userHasTrade } from "@/lib/journal";

// Runs before this page's loading screen is sent. Once that screen has gone
// out the status is already 200, so a missing trade would show "Page not
// found" while still telling the browser (and search engines) the page
// exists. Checking here first makes a missing trade a real 404.
export default async function TradeDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!(await userHasTrade(user.id, id))) notFound();
  return children;
}
