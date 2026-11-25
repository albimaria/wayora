/**
 * WAYORA logo.
 * The mark is a route drawn as a "W": it starts at an open origin point and
 * finishes at a mint destination dot with an arrival ring.
 */

interface LogoMarkProps {
  size?: number;
  className?: string;
}

export function LogoMark({ size = 32, className }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="WAYORA"
    >
      <rect width="64" height="64" rx="16" fill="#102D35" />
      <polyline
        points="12,22 21,44 32,28 43,44 50,26"
        fill="none"
        stroke="#14B8A6"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="22" r="3.5" fill="#102D35" stroke="#14B8A6" strokeWidth="2.5" />
      <circle cx="50" cy="20" r="8" fill="none" stroke="#5EEAD4" strokeOpacity="0.45" strokeWidth="2" />
      <circle cx="50" cy="20" r="4.5" fill="#5EEAD4" />
    </svg>
  );
}

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 32, className }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark size={size} />
      <span className="text-lg font-semibold tracking-[0.18em] text-foreground">WAYORA</span>
    </span>
  );
}
