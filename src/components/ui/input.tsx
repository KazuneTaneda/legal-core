import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base outline-none focus:ring-2 focus:ring-neutral-400 sm:h-9 sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}
