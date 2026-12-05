import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium", className)} {...props} />;
}
