import { useCountUp } from "@/hooks/useCountUp";

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  numericValue?: number;
  formatValue?: (n: number) => string;
  delayMs?: number;
}

export function StatCard({
  label,
  value,
  hint,
  numericValue,
  formatValue,
  delayMs,
}: StatCardProps) {
  const animatedNumeric = useCountUp(numericValue);
  const displayValue =
    numericValue !== undefined && formatValue ? formatValue(animatedNumeric) : value;

  return (
    <div
      style={delayMs !== undefined ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`${
        delayMs !== undefined ? "animate-enter " : ""
      }group relative rounded-[22px] glass-surface-card p-4 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between overflow-hidden`}
    >
      <div>
        <div className="text-xs font-medium tracking-[-0.01em] text-muted">{label}</div>
        <div className="text-xl xl:text-2xl font-semibold text-foreground mt-2 tracking-[-0.03em] tabular-nums">
          {displayValue}
        </div>
      </div>
      {hint && <div className="text-xs text-muted font-medium mt-2">{hint}</div>}
    </div>
  );
}
