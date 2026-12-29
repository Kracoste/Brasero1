'use client';

import Link from 'next/link';
import Script from 'next/script';

import { openConsentBanner, setConsent, useConsent, useConsentBannerOpen } from '@/lib/cookie-consent';

const buttonClass =
  'flex-1 border border-[#0f172a] bg-white px-5 py-3 text-sm font-semibold text-[#0f172a] transition hover:bg-slate-100 sm:flex-none sm:min-w-[150px]';

/** Bandeau de consentement + chargement de Google Tag Manager une fois l'accord donné */
export function CookieConsent() {
  const consent = useConsent();
  const open = useConsentBannerOpen();

  return (
    <>
      {consent === 'accepted' && (
        <Script id="gtm-head" strategy="afterInteractive">{`
          (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-W8ZKW7WD');
        `}</Script>
      )}
      {open && (
        <section
          aria-label="Gestion des cookies"
          className="fixed inset-x-0 bottom-0 z-[70] border-t border-slate-200 bg-white p-4 text-slate-900 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] sm:p-5"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm leading-relaxed text-slate-700">
              <strong className="text-slate-900">Vos cookies, votre choix.</strong> Avec votre accord, nous mesurons les
              visites du site (Google Analytics et notre propre outil de statistiques) pour l&apos;améliorer. Vous pouvez
              changer d&apos;avis à tout moment avec « Gérer mes cookies » en bas de page.{' '}
              <Link href="/info/confidentialite-politique#cookies" className="underline">
                En savoir plus
              </Link>
            </p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setConsent('refused')} className={buttonClass}>
                Tout refuser
              </button>
              <button type="button" onClick={() => setConsent('accepted')} className={buttonClass}>
                Tout accepter
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export function ManageCookiesButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openConsentBanner} className={className}>
      Gérer mes cookies
    </button>
  );
}
