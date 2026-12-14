/** Münze mit €-Zeichen – für Pull-to-Refresh und den „Münz-Drop“ */
export function Coin({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="kf-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B8F7DA" />
          <stop offset="0.5" stopColor="#3DDC97" />
          <stop offset="1" stopColor="#1E9E68" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#kf-coin)" />
      <circle cx="16" cy="16" r="11.5" fill="none" stroke="#03150D" strokeOpacity="0.22" strokeWidth="1.2" />
      <path
        d="M20.2 11.6a5.6 5.6 0 1 0 0 8.8M10 14.6h7M10 17.6h7"
        fill="none"
        stroke="#03150D"
        strokeOpacity="0.7"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
