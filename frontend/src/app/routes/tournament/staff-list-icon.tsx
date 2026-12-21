export function StaffListIcon({
  name
}: {
  name: "plus" | "calendar" | "arrow" | "swords";
}) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "plus" && <path d="M12 5v14M5 12h14" />}

      {name === "calendar" && (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </>
      )}

      {name === "arrow" && <path d="M5 12h14m-6-6 6 6-6 6" />}

      {name === "swords" && (
        <>
          <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M3 21l3-3M10 8l5-5h6v6l-5 5M3 15l6 6M6 18l3-3" />
        </>
      )}
    </svg>
  );
}

