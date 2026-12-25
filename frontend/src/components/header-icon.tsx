const paths = {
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
};

export function HeaderIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className={`header-icon header-icon-${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
