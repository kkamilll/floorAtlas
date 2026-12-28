export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect width="32" height="32" rx="4" fill="#2f5d8a" />
        <path
          d="M8 8h16v16H8zM17 8v6M17 19v5M8 16h5"
          fill="none"
          stroke="#fff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>FloorAtlas</span>
    </span>
  );
}
