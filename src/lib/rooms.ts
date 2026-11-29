/**
 * Rooms that are built but closed to everyone as "coming soon". Opening one = removing it from this list:
 * the sidebar links it, the proxy stops sending its URL back to the main hall, and its layout lets it through.
 */
export const COMING_SOON_ROOMS = ["sales", "agents"] as const;

export type ComingSoonRoom = (typeof COMING_SOON_ROOMS)[number];

export const isComingSoon = (room: string): room is ComingSoonRoom => (COMING_SOON_ROOMS as readonly string[]).includes(room);

/** /c/<slug>/<room>… (with an optional /en): matches the URL of a closed room. */
export const comingSoonPath = (pathname: string) => {
  const m = pathname.match(/^(\/en)?\/c\/([^/]+)\/([^/]+)(\/.*)?$/);
  return m && isComingSoon(m[3]) ? { locale: m[1] ?? "", slug: m[2] } : null;
};
