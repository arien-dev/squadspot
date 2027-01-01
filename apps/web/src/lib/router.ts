import { useEffect, useState } from 'react';

export type Route = '/' | '/impressum' | '/datenschutz';

function normalize(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (path === '/impressum') return '/impressum';
  if (path === '/datenschutz') return '/datenschutz';
  return '/';
}

/** Minimal history-based router for the few static pages of the web app. */
export function useRoute(): { route: Route; navigate: (to: Route) => void } {
  const [route, setRoute] = useState<Route>(() => normalize(window.location.pathname));

  useEffect(() => {
    const onPop = () => setRoute(normalize(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  function navigate(to: Route) {
    if (normalize(window.location.pathname) === to) return;
    window.history.pushState(null, '', to);
    setRoute(to);
  }

  return { route, navigate };
}
