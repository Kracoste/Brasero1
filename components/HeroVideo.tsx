'use client';

import { useEffect, useState } from 'react';

const DESKTOP_SRC = '/acceuil/video_brasero_accueil_compresse.mp4'; // 1080p, ~3,6 Mo
const MOBILE_SRC = '/acceuil/video_brasero_accueil_mobile.mp4'; // 720p, ~1,2 Mo

type NetworkInformationLike = { saveData?: boolean };

/**
 * Vidéo d'ambiance du hero.
 *
 * Performance / SEO (Core Web Vitals) : l'image poster, rendue par la page avec
 * `priority`, reste l'élément LCP. La vidéo n'est téléchargée qu'une fois la page
 * chargée (puis au premier moment d'inactivité du navigateur), dans une version
 * adaptée à l'écran, et apparaît en fondu par-dessus le poster.
 * Elle n'est pas chargée si l'utilisateur a activé « réduire les animations »
 * ou l'économiseur de données.
 */
export function HeroVideo() {
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = (navigator as Navigator & { connection?: NetworkInformationLike }).connection?.saveData;
    if (reduceMotion || saveData) return;

    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const pickSource = () => {
      setSrc(window.matchMedia('(min-width: 1024px)').matches ? DESKTOP_SRC : MOBILE_SRC);
    };
    const start = () => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(pickSource, { timeout: 2000 });
      } else {
        timeoutId = setTimeout(pickSource, 300);
      }
    };

    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });

    return () => {
      window.removeEventListener('load', start);
      if (idleId !== undefined && 'cancelIdleCallback' in window) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, []);

  if (!src) return null;

  return (
    <video
      src={src}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      controls={false}
      tabIndex={-1}
      aria-hidden="true"
      onPlaying={() => setPlaying(true)}
      className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-700 ${
        playing ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
