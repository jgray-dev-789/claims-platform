import { useEffect, useState } from 'react';

// Until the API has authentication, the console names the person acting, and the API records it
// in the claim's audit trail. Kept in localStorage so it survives reloads.
const KEY = 'claims-console.actor';

export function useActor(): [string, (actor: string) => void] {
  const [actor, setActor] = useState(() => localStorage.getItem(KEY) ?? 'adjuster');
  useEffect(() => localStorage.setItem(KEY, actor), [actor]);
  return [actor, setActor];
}
