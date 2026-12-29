const paths = {
  expand: <><path d="m7 9 5-5 5 5M7 15l5 5 5-5" /></>,
  collapse: <><path d="m7 5 5 5 5-5M7 19l5-5 5 5" /></>,
  save: <><path d="M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-7h8v7" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></>,
  settings: <><path d="m9 3-.5 2-2 1-2-.5-2 3.5L4 10v3l-1.5 1 2 3.5 2-.5 2 1 .5 2h4l.5-2 2-1 2 .5 2-3.5-1.5-1v-3l1.5-1-2-3.5-2 .5-2-1L13 3Z" /><circle cx="11" cy="11.5" r="3" /></>,
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  dark: <path d="M20.9 13.34A9 9 0 0 1 10.66 3.1 9 9 0 1 0 20.9 13.34Z" />,
  system: <><rect x="3" y="4" width="18" height="13" /><path d="M8 21h8m-4-4v4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  check: <path d="m5 12 4 4L19 6" />,
  person: <><circle cx="12" cy="8" r="3" /><path d="M5 20v-1a7 7 0 0 1 14 0v1" /></>,
  password: <><circle cx="8" cy="8" r="4" /><path d="m11 11 9 9m-3-3 3-3" /></>,
  signOut: <path d="M10 3H5v18h5m0-9h11m-4-4 4 4-4 4" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
  registrations: <><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  tournaments: <><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4M12 13v5m-4 2h8" /></>,
  administration: <><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></>,
  arrow: <path d="M4 12h15m-5-5 5 5-5 5" />,
  overview: <><rect x="4" y="4" width="16" height="16" /><path d="M4 9h16M9 9v11" /></>,
  athletes: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5" /></>,
  waitlist: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  communication: <path d="M4 5h16v11H9l-5 4V5Z" />,
  matches: <><path d="m4 4 16 16M20 4 4 20M3 15l6 6M15 3l6 6M3 9l6-6m6 18 6-6" /></>,
  results: <><path d="M4 20V10h5v10M9 20V4h6v16m0-7h5v7M3 20h18" /></>,
  documents: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" /></>,
  products: <><path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4" /></>,
  payments: <><rect x="3" y="5" width="18" height="14" rx="1" /><path d="M3 10h18M7 15h4" /></>,
};

export function HeaderIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className={`header-icon header-icon-${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
