import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { SharedAbout } from "@/lib/shared-item";

/** The way in to /share, from every page where someone might have something to add. */
export function ShareLink({ about }: { about?: SharedAbout }) {
  return (
    <Button asChild variant="outline" className="h-11 px-5">
      <Link href={about ? `/share?about=${about}` : "/share"}>Share a photo or memory</Link>
    </Button>
  );
}
