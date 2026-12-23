import Health from "./Health";
export default function Welcome() {
  return (
    <main>
      <svg aria-hidden="true" viewBox="0 0 140 116" width="140">
        <ellipse cx="70" cy="108" rx="50" ry="5" fill="#cee3dd" />
        <path
          fill="#15534c"
          d="M42 17h56c-16 24 22 22 22 55 0 21-19 35-50 35S20 93 20 72c0-33 38-31 22-55"
        />
        <path
          stroke="#ea8655"
          strokeWidth="10"
          strokeLinecap="round"
          d="M39 16h62"
        />
        <path
          stroke="#fff1ce"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="m50 56 13 11-13 11m22 0h17"
        />
      </svg>
      <h1>Welcome to Matka</h1>
      <p>
        After pairing your computer, your tracked sessions will appear here.
      </p>
      <Health />
    </main>
  );
}
