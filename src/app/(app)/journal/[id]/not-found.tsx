import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

// A trade that doesn't exist (deleted, or someone else's) — said in trade
// words, with the way back to the journal, instead of the site-wide 404.
export default function TradeNotFound() {
  return (
    <div className="container max-w-7xl py-6">
      <Card>
        <CardContent className="p-0">
          <EmptyState
            icon={<BookOpen className="h-8 w-8" />}
            title="Trade not found"
            description="This trade isn't in your journal. It may have been deleted."
            action={
              <Button asChild>
                <Link href="/journal">Back to journal</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
