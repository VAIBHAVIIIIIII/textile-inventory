/** Simple line icons, drawn here so the app needs no icon package. */
type P = { className?: string };
const base = (path: React.ReactNode, { className = "h-7 w-7" }: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {path}
  </svg>
);

export const IconScan = (p: P) => base(<><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M7 8v8M10 8v8M13 8v8M17 8v8" /></>, p);
export const IconRoll = (p: P) => base(<><ellipse cx="7" cy="12" rx="3" ry="7" /><path d="M7 5h10c1.7 0 3 3.1 3 7s-1.3 7-3 7H7" /><ellipse cx="7" cy="12" rx="1" ry="2.5" /></>, p);
export const IconInward = (p: P) => base(<><path d="M12 3v12M7 10l5 5 5-5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>, p);
export const IconRackIn = (p: P) => base(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18" /><path d="M12 11v8M9 16l3 3 3-3" /></>, p);
export const IconRackOut = (p: P) => base(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18" /><path d="M12 19v-8M9 14l3-3 3 3" /></>, p);
export const IconScissors = (p: P) => base(<><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></>, p);
export const IconTruck = (p: P) => base(<><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7z" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>, p);
export const IconReturn = (p: P) => base(<><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>, p);
export const IconMove = (p: P) => base(<><path d="M5 9l-3 3 3 3M19 9l3 3-3 3M2 12h20" /></>, p);
export const IconSearch = (p: P) => base(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>, p);
export const IconRacks = (p: P) => base(<><rect x="3" y="3" width="7" height="18" rx="1" /><rect x="14" y="3" width="7" height="18" rx="1" /><path d="M3 9h7M3 15h7M14 9h7M14 15h7" /></>, p);
export const IconCalendar = (p: P) => base(<><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 10h18M8 2v4M16 2v4" /></>, p);
export const IconTag = (p: P) => base(<><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>, p);
export const IconGear = (p: P) => base(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>, p);
export const IconHome = (p: P) => base(<><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></>, p);
export const IconCheck = (p: P) => base(<path d="M20 6 9 17l-5-5" />, p);
export const IconX = (p: P) => base(<path d="M18 6 6 18M6 6l12 12" />, p);
export const IconAlert = (p: P) => base(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>, p);
export const IconPrinter = (p: P) => base(<><path d="M6 9V2h12v7" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v8H6z" /></>, p);
export const IconCamera = (p: P) => base(<><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></>, p);
export const IconTree = (p: P) => base(<><rect x="9" y="2" width="6" height="5" rx="1" /><rect x="2" y="17" width="6" height="5" rx="1" /><rect x="16" y="17" width="6" height="5" rx="1" /><path d="M12 7v5M5 17v-3h14v3" /></>, p);
export const IconDownload = (p: P) => base(<><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></>, p);
export const IconMenu = (p: P) => base(<path d="M4 6h16M4 12h16M4 18h16" />, p);
export const IconLogout = (p: P) => base(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>, p);
export const IconChevron = (p: P) => base(<path d="m9 6 6 6-6 6" />, p);
export const IconActivity = (p: P) => base(<path d="M22 12h-4l-3 9L9 3l-3 9H2" />, p);
export const IconLayers = (p: P) => base(<><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></>, p);
