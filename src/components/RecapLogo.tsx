export function RecapLogo({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Back soft-blue rounded square (note page) */}
      <rect
        x="8"
        y="6"
        width="36"
        height="36"
        rx="11"
        fill="#EAF2F8"
        stroke="#2B231D"
        strokeWidth="2.2"
      />
      {/* Front speech/recap bubble */}
      <path
        d="M16 19C16 15.6863 18.6863 13 22 13H41C44.3137 13 47 15.6863 47 19V32C47 35.3137 44.3137 38 41 38H32L24.5 45.5V38H22C18.6863 38 16 35.3137 16 32V19Z"
        fill="#F6C94E"
        stroke="#2B231D"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Clean recap lines inside the bubble */}
      <path
        d="M23.5 22H39.5"
        stroke="#2B231D"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M23.5 27.5H35.5"
        stroke="#2B231D"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M23.5 33H30"
        stroke="#2B231D"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
