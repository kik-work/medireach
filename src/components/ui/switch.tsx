import { cn } from "@/lib/utils";

/** On/off toggle. Label it with `aria-labelledby` or a <label htmlFor> pointing at its `id`. */
export function Switch({
  checked, onCheckedChange, className, ...props
}: Omit<React.ComponentProps<"button">, "onChange" | "role"> & { checked: boolean; onCheckedChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary" : "bg-foreground/20",
        className,
      )}
      {...props}
    >
      <span className={cn("block size-4 rounded-full bg-background shadow-sm transition-transform", checked && "translate-x-4")} />
    </button>
  );
}
