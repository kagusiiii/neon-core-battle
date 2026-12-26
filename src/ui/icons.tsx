import type { ReactNode } from 'react';
const P: Record<string, ReactNode> = {
  pause: <path d="M8 5v14M16 5v14" />, close: <path d="M6 6l12 12M18 6L6 18" />,
  break: <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><path d="M12 7l1.6 3.4L17 12l-3.4 1.6L12 17l-1.600-3.400L7 12l3.400-1.600z" fill="currentColor" /></>,
  freeze: <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500M4 11l3.200-1.700L6.600 5.800M20 13l-3.200 1.700.6 3.500M20 11l-3.200-1.700.6-3.500M4 13l3.200 1.700-.6 3.500" />,
  jam: <><path d="M12 3v10M8 9.500l4 4 4-4" /><rect x="4" y="16" width="7" height="5" fill="currentColor" /><rect x="13" y="16" width="7" height="5" fill="currentColor" /></>, friend: <><circle cx="8" cy="8" r="3.500" /><circle cx="17" cy="9" r="2.800" /><path d="M2 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M15.500 14c3.500-.500 6 1.800 6 5.500" /></>, globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3.500 6 3.500 9s-.500 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3z" /></>, cpu: <><rect x="6" y="6" width="12" height="12" /><path d="M10 11v2M14 11v2M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" /></>, exit: <path d="M14 4h6v16h-6M10 8l-4 4 4 4M6 12h9" />,
  reverse: <path d="M4 10a8 8 0 0 1 14-3.500L20 9M20 4v5h-5M20 14a8 8 0 0 1-14 3.500L4 15M4 20v-5h5" />,
  over: <path d="M4 18l5-6-5-6M10 18l5-6-5-6M16 18l4-6-4-6" />,
  classic: <><rect x="4" y="4" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /><rect x="4" y="13" width="7" height="7" fill="currentColor" /></>,
  survival: <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM12 8v4M12 15.500v.1" />,
  time: <><circle cx="12" cy="13" r="8" /><path d="M12 8v5l3 2M9 2h6" /></>,
  chaos: <path d="M12 12c0-2 3-2 3 .500s-4 4-6.500 1.500S7.500 6 12 6s8 4 6.500 8.500S12 21 8 19.500 3 14 4 10" />,
  daily: <><rect x="4" y="5" width="16" height="15" /><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" /></>,
  mission: <path d="M5 6l1.500 1.500L9 5M5 12l1.500 1.500L9 11M5 18l1.500 1.500L9 17M13 6h7M13 12h7M13 18h7" />,
  ach: <><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 14v4M8 20h8" /></>,
  custom: <path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" />,
  stats: <path d="M5 20v-7M10 20V9M15 20v-5M20 20V5" />,
  set: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  shield: <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />, heart: <path d="M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 11.500 19 15 12 20z" fill="currentColor" />, neon: <path d="M13 2L5 14h6l-1 8 9-13h-6z" fill="currentColor" />, lock: <><rect x="5" y="11" width="14" height="9" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  rot: <path d="M19 12a7 7 0 1 1-2.500-5.400M17 3v4h-4" />, check: <path d="M5 12l5 5 9-10" />,
};
export const Icon = ({ n, s = 24 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
