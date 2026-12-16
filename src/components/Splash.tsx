import { useEffect, useState } from 'react';

/**
 * Styr startskärmen "Purra & Jojjes tidsrapporter". Själva skärmen finns redan i index.html
 * så att den syns direkt, innan appens kod har laddats, och animeras utan avbrott.
 * Här tonas den bort när databasen är redo och animationen hunnit visas. Tryck för att hoppa över.
 */
export function Splash({ ready }: { ready: boolean }) {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setMinTimePassed(true), reduced ? 300 : 2500);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = document.getElementById('splash');
    if (!el) return;
    const skip = () => setLeaving(true);
    el.addEventListener('click', skip);
    return () => el.removeEventListener('click', skip);
  }, []);

  useEffect(() => {
    if (ready && minTimePassed) setLeaving(true);
  }, [ready, minTimePassed]);

  useEffect(() => {
    const el = document.getElementById('splash');
    if (!el || !leaving || !ready) return;
    el.classList.add('is-leaving');
    const t = window.setTimeout(() => el.remove(), 460);
    return () => window.clearTimeout(t);
  }, [leaving, ready]);

  return null;
}
