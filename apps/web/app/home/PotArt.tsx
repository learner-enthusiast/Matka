/** The pot of the home page, printed in one color with painted bands. */
export function PotArt({ className }: { className?: string }) {
  const teeth = Array.from({ length: 5 }, (_, index) => index);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 640 560"
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        className="fill-ask"
        d="M206 30h228c-4 52 20 72 74 98 78 38 124 104 124 190 0 148-132 242-312 242S8 466 8 318c0-86 46-152 124-190 54-26 78-46 74-98Z"
      />
      <rect className="fill-ask" x="166" width="308" height="42" rx="14" />
      <path
        className="stroke-background"
        strokeWidth="5"
        d="M190 21h260"
        strokeDasharray="1 16"
      />
      {/* The neck. */}
      <path
        className="stroke-background"
        strokeWidth="5"
        d="M207 62c70 12 156 12 226 0M196 84c76 14 172 14 248 0"
      />
      {/* The shoulder, with a row of teeth that follows its curve. */}
      {teeth.map((index) => {
        const angle = (index - 2) * 11;
        return (
          <g key={index} transform={`rotate(${String(angle)} 320 520)`}>
            <path
              className="fill-background"
              d="M298 136l22-30 22 30c-15 3-29 3-44 0Z"
            />
          </g>
        );
      })}
      {/* The foot. */}
      <path
        className="stroke-background"
        strokeWidth="5"
        d="M112 486c110 40 306 40 416 0"
      />
      <path
        className="stroke-background"
        strokeWidth="9"
        strokeDasharray="0 24"
        d="M140 512c100 32 260 32 360 0"
      />
    </svg>
  );
}
