import { useId } from "react";
import { cn } from "cn";

/**
 * The people and animals of Matka. They are drawn here, and move with CSS only,
 * so they also move while a page is still loading its scripts.
 */
type Art = { className?: string };

const face = "fill-none stroke-hair [stroke-linecap:round]";

/** A round cat. It sits on the ground at y 210, around x 318. */
function Cat({ look = "left" }: { look?: "left" | "away" }) {
  const shift = look === "away" ? 7 : 0;
  return (
    <g>
      <path
        d="M336 202c20 4 30-8 24-26"
        className="wag fill-none stroke-ginger [stroke-linecap:round]"
        strokeWidth="11"
      />
      <path
        d="M318 148c20 0 34 20 34 42 0 14-10 20-34 20s-34-6-34-20c0-22 14-42 34-42Z"
        className="fill-cream"
      />
      <path
        d="M337 156c9 8 15 21 15 34 0 6-2 10-6 13-10-10-15-28-9-47Z"
        className="fill-ginger"
      />
      <ellipse cx="304" cy="208" rx="11" ry="6" className="fill-cream" />
      <ellipse cx="328" cy="208" rx="11" ry="6" className="fill-cream" />
      <g className="nod">
        <path
          d="M291 132l1-23 17 12ZM343 132l-1-23-17 12Z"
          className="fill-ginger"
        />
        <ellipse cx="317" cy="140" rx="30" ry="25" className="fill-cream" />
        <path
          d="M322 115c14 2 24 12 25 24-12 1-25-9-25-24Z"
          className="fill-ginger"
        />
        <ellipse cx="297" cy="147" rx="5.5" ry="3.5" className="fill-blush" />
        <ellipse cx="333" cy="147" rx="5.5" ry="3.5" className="fill-blush" />
        <g className="blink fill-hair">
          <circle cx={303 + shift} cy="138" r="3.4" />
          <circle cx={322 + shift} cy="138" r="3.4" />
        </g>
        <path
          d={`M${String(307 + shift)} 146q3 4 6 0q3 4 6 0`}
          className={face}
          strokeWidth="2"
        />
      </g>
    </g>
  );
}

/** Someone well fed who carries water. Stands on y 210, around x 86. */
function Carrier() {
  return (
    <g className="breathe">
      <ellipse cx="66" cy="208" rx="16" ry="8" className="fill-skin" />
      <ellipse cx="108" cy="208" rx="16" ry="8" className="fill-skin" />
      <path
        d="M87 92c34 0 56 32 58 72 1 28-16 40-58 40s-59-12-58-40c2-40 24-72 58-72Z"
        className="fill-cloth"
      />
      <path
        d="M31 178c34 12 78 12 112 0"
        className="fill-none stroke-ask"
        strokeWidth="5"
        strokeDasharray="1 11"
        strokeLinecap="round"
      />
      <path
        d="M46 124c-16 14-20 32-12 46"
        className="fill-none stroke-skin"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <g className="nod">
        <circle cx="76" cy="24" r="14" className="fill-hair" />
        <circle cx="86" cy="66" r="39" className="fill-skin" />
        <path
          d="M47 70c-4-28 15-46 40-46 20 0 35 12 38 32-20 2-36-4-46-16-6 16-16 26-32 30Z"
          className="fill-hair"
        />
        <ellipse cx="80" cy="82" rx="8" ry="5" className="fill-blush" />
        <ellipse cx="116" cy="82" rx="7" ry="5" className="fill-blush" />
        <g className="blink fill-hair">
          <circle cx="88" cy="70" r="3.8" />
          <circle cx="110" cy="70" r="3.8" />
        </g>
        <path d="M93 81q6 7 12 0" className={face} strokeWidth="2.6" />
      </g>
    </g>
  );
}

/** A drop of water with a face. It stands on the point 0, 0. */
const Drop = ({ className }: Art) => (
  <g className={className}>
    <path
      d="M0-34c8 11 15 17 15 25 0 7-6 11-15 11s-15-4-15-11c0-8 7-14 15-25Z"
      className="fill-water"
    />
    <ellipse cx="-9" cy="-6" rx="2.6" ry="1.8" className="fill-blush" />
    <ellipse cx="9" cy="-6" rx="2.6" ry="1.8" className="fill-blush" />
    <g className="blink fill-hair">
      <circle cx="-5" cy="-11" r="2" />
      <circle cx="5" cy="-11" r="2" />
    </g>
    <path d="M-3-6q3 3 6 0" className={face} strokeWidth="1.6" />
  </g>
);

const body =
  "M31 12h38c-1 13 5 17 13 21 9 5 14 13 14 24 0 21-20 33-46 33S4 78 4 57c0-11 5-19 14-24 8-4 14-8 13-21Z";

/** Water is poured into a pot until it is full, over and over. */
export function Filling({ className }: Art) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 380 224" className={className}>
      <ellipse cx="200" cy="211" rx="176" ry="9" className="fill-well" />
      <Carrier />
      <path
        d="M182 44c24-10 42 4 43 34v24"
        className="stream fill-none stroke-water"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <g transform="translate(150 70) scale(1.5)">
        <path d={body} className="fill-ask" />
        <clipPath id={id}>
          <path d={body} transform="translate(7 10.5) scale(.86)" />
        </clipPath>
        <g clipPath={`url(#${id})`}>
          <path d="M0 0h100v100H0z" className="fill-well" />
          <path
            d="M50 0v92"
            className="stream fill-none stroke-water"
            strokeWidth="5"
          />
          <g className="rising">
            <g transform="translate(30 47) scale(.62)">
              <Drop className="bob" />
            </g>
            <g transform="translate(70 48) scale(.5)">
              <Drop className="bob [animation-delay:-0.7s]" />
            </g>
            <path
              d="M-30 46c8-3 16-3 24 0s16 3 24 0 16-3 24 0 16 3 24 0 16-3 24 0 16 3 24 0 16-3 24 0v100H-30Z"
              className="ripple fill-water"
            />
          </g>
        </g>
        <rect x="22" y="4" width="56" height="10" rx="4" className="fill-ask" />
        <path
          d="M28 9h44"
          className="fill-none stroke-background"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="0 5.5"
        />
      </g>
      <g className="tip">
        <g transform="rotate(66 158 52)">
          <path
            d="M149 30h18c0 7 14 11 14 25 0 12-10 18-23 18s-23-6-23-18c0-14 14-18 14-25Z"
            className="fill-clay"
          />
          <rect
            x="145"
            y="25"
            width="26"
            height="7"
            rx="3"
            className="fill-clay"
          />
          <path
            d="M139 56c12 5 26 5 38 0"
            className="fill-none stroke-background"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
        <path
          d="M116 122c20 0 34-20 36-50"
          className="fill-none stroke-skin"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d="M112 124c10 0 18-4 24-12"
          className="fill-none stroke-cloth"
          strokeWidth="22"
          strokeLinecap="round"
        />
      </g>
      <Cat />
    </svg>
  );
}

/** Three drops that cannot stand still. For small places. */
export const Hopping = ({ className }: Art) => (
  <svg aria-hidden="true" viewBox="0 0 150 62" className={className}>
    {[30, 75, 120].map((x, index) => (
      <g key={x} transform={`translate(${String(x)} 56)`}>
        <g
          className="hop"
          style={{ animationDelay: `${String(index * 0.16 - 1)}s` }}
        >
          <Drop />
        </g>
      </g>
    ))}
  </svg>
);

/** Nothing to do, so the cat sleeps next to the pot. */
export const Sleeping = ({ className }: Art) => (
  <svg aria-hidden="true" viewBox="0 0 230 120" className={className}>
    <ellipse cx="118" cy="110" rx="104" ry="7" className="fill-well" />
    <g transform="translate(18 20)">
      <path d={body} className="fill-ask" />
      <rect x="22" y="4" width="56" height="10" rx="4" className="fill-ask" />
      <path
        d="M10 58l10-13 10 13 10-13 10 13 10-13 10 13 10-13 10 13"
        className="fill-none stroke-background"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <SleepingCat />
  </svg>
);

const SleepingCat = () => (
  <>
    <g className="breathe">
      <path
        d="M160 58c34 0 54 18 54 36 0 12-10 18-54 18s-52-6-52-18c0-18 20-36 52-36Z"
        className="fill-cream"
      />
      <path
        d="M178 60c24 5 36 19 36 34 0 7-4 12-14 15-18-10-27-28-22-49Z"
        className="fill-ginger"
      />
      <path
        d="M206 106c-16 8-40 8-62 2"
        className="fill-none stroke-ginger"
        strokeWidth="11"
        strokeLinecap="round"
      />
    </g>
    <path d="M101 74l2-22 16 12ZM147 74l-1-22-16 12Z" className="fill-ginger" />
    <ellipse cx="124" cy="84" rx="28" ry="23" className="fill-cream" />
    <path
      d="M129 61c13 2 22 11 23 22-11 1-23-8-23-22Z"
      className="fill-ginger"
    />
    <ellipse cx="106" cy="91" rx="5" ry="3.2" className="fill-blush" />
    <ellipse cx="141" cy="91" rx="5" ry="3.2" className="fill-blush" />
    <path
      d="M108 83q4 4 8 0M128 83q4 4 8 0M117 91q2.500 3 5 0q2.500 3 5 0"
      className={face}
      strokeWidth="2.2"
    />
    <g
      className={cn("fill-none stroke-muted-foreground")}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M156 42h8l-8 9h8" className="snore" />
      <path
        d="M172 22h11l-11 12h11"
        className="snore [animation-delay:-1.4s]"
      />
    </g>
  </>
);

/** The cat alone, to lie on top of something. */
export const Napping = ({ className }: Art) => (
  <svg aria-hidden="true" viewBox="94 12 126 100" className={className}>
    <SleepingCat />
  </svg>
);

/** A pot that fell, and somebody who had nothing to do with it. */
export const Broken = ({ className }: Art) => (
  <svg aria-hidden="true" viewBox="0 0 412 190" className={className}>
    <path className="fill-well" d="M12 176h376v6H12z" />
    <path
      className="shard fill-ask"
      d="M58 176c-26-14-40-38-34-66 5-24 24-40 50-48l16 24-10 20 26 12-8 24 18 34Z"
    />
    <path
      className="shard fill-ask [animation-delay:60ms]"
      d="M152 176l-14-36 12-22-20-16 18-40c40 2 76 16 92 44 14 26 6 54-18 70Z"
    />
    <g transform="rotate(24 262 60)">
      <g className="shard [animation-delay:190ms]">
        <rect
          x="206"
          y="44"
          width="62"
          height="17"
          rx="6"
          className="fill-ask"
        />
        <path className="fill-ask" d="M216 61h44l-6 16-14-6-12 12Z" />
      </g>
    </g>
    <path
      className="shard fill-ask [animation-delay:130ms]"
      d="M92 30l30 8-8 20-24-6ZM276 176l8-22 22 22ZM128 176l8-12 10 12Z"
    />
    <g
      fill="none"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shard stroke-background [animation-delay:30ms]"
    >
      <path d="M34 118l10-16 11 16M170 100l11-17 11 17 11-17 11 17" />
      <path d="M160 156c20 5 44 5 62-2M42 152c14 6 30 8 46 6" />
    </g>
    <path
      className="spills fill-water"
      d="M118 176c6-8 16-10 26-6s18 0 24 6c4 5-10 8-28 8s-28-3-22-8Z"
    />
    <g transform="translate(34 -34)">
      <Cat look="away" />
    </g>
  </svg>
);

/** A small pot that fills, for a button or a notice. */
export function FillingIcon({
  className,
  ...props
}: Art & { "data-icon"?: string }) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 96"
      className={className}
      {...props}
    >
      <clipPath id={id}>
        <path d={body} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M0 26h100v80H0z" className="rising fill-current" />
      </g>
      <path
        d={body}
        className="fill-none stroke-current"
        strokeWidth="9"
        strokeLinejoin="round"
      />
      <path
        d="M22 8h56"
        className="stroke-current"
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  );
}
