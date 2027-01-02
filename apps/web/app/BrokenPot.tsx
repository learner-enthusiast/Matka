/** A pot that fell. Whatever was in it is gone. */
export const BrokenPot = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 320 190" className={className}>
    <path className="fill-well" d="M12 176h296v6H12z" />
    <path
      className="fill-ask"
      d="M58 176c-26-14-40-38-34-66 5-24 24-40 50-48l16 24-10 20 26 12-8 24 18 34Z"
    />
    <path
      className="fill-ask"
      d="M152 176l-14-36 12-22-20-16 18-40c40 2 76 16 92 44 14 26 6 54-18 70Z"
    />
    <g transform="rotate(24 262 60)">
      <rect x="206" y="44" width="62" height="17" rx="6" className="fill-ask" />
      <path className="fill-ask" d="M216 61h44l-6 16-14-6-12 12Z" />
    </g>
    <path
      className="fill-ask"
      d="M92 30l30 8-8 20-24-6ZM276 176l8-22 22 22ZM128 176l8-12 10 12Z"
    />
    <g
      fill="none"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="stroke-background"
    >
      <path d="M34 118l10-16 11 16M170 100l11-17 11 17 11-17 11 17" />
      <path d="M160 156c20 5 44 5 62-2M42 152c14 6 30 8 46 6" />
    </g>
    <path
      className="fill-work"
      d="M118 176c6-8 16-10 26-6s18 0 24 6c4 5-10 8-28 8s-28-3-22-8Z"
    />
  </svg>
);
