import type { Metadata } from "next";
import { Geist, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@/styles/globals.css";

import { getSiteSettings } from "@/lib/site-settings";
import { SiteSettingsProvider } from "@/components/SiteSettingsProvider";
import { CookieConsent } from "@/components/CookieConsent";
import { ActiveCouponsProvider } from "@/lib/active-coupons-context";
import { generateOrganizationSchema, generateWebSiteSchema } from "@/lib/seo/schemas";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display-variable",
});

const baseUrl = new URL("https://www.atelier-lbf.fr");

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const titleBase = `${settings.storeName} — Braséros premium Made in France`;

  return {
    metadataBase: baseUrl,
    title: {
      template: `%s | ${settings.storeName}`,
      default: titleBase,
    },
    description: `Atelier de ferronnerie à ${settings.atelier.city} (${settings.atelier.department}). Conception et fabrication française de braseros plancha, fendeurs à bûches et mobilier de jardin en acier corten.`,
    alternates: {
      canonical: baseUrl.href,
    },
    keywords: [
      "brasero artisanal",
      "brasero corten",
      "brasero français",
      "brasero made in France",
      "brasero acier",
      "brasero jardin",
      "brasero terrasse",
      "brasero extérieur",
      "plancha brasero",
      "fendeur à bûches",
      "atelier Moncoutant",
      "brasero Deux-Sèvres",
      "brasero Nouvelle-Aquitaine",
      settings.storeName,
    ],
    openGraph: {
      title: `${settings.storeName} — Braseros artisanaux manufacturés en France à ${settings.atelier.city}`,
      description: `Braseros artisanaux en acier corten, fendeurs à bûches et accessoires. Manufacturés à la main dans notre atelier de ${settings.atelier.city} (${settings.atelier.department}). Livraison France.`,
      url: baseUrl.href,
      siteName: settings.storeName,
      images: [
        {
          url: "https://www.atelier-lbf.fr/og/accueil.jpg",
          width: 1200,
          height: 630,
          alt: `${settings.storeName} — brasero plancha artisanal fabriqué en France`,
        },
      ],
      locale: "fr_FR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${settings.storeName} — Braseros artisanaux Made in France`,
      description: `Braseros artisanaux en acier corten, fendeurs à bûches et accessoires. Fabriqués à la main à ${settings.atelier.city}. Livraison France.`,
      images: [
        "https://www.atelier-lbf.fr/og/accueil.jpg",
      ],
    },
    manifest: "/manifest.json",
    icons: {
      icon: "/favicon.ico",
      apple: "/logo/Logo1.png",
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSiteSettings();
  const organizationSchema = generateOrganizationSchema(settings);
  const webSiteSchema = generateWebSiteSchema(settings);

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://kxztmjqxsskvbqcohtgj.supabase.co" />
        <link rel="dns-prefetch" href="https://kxztmjqxsskvbqcohtgj.supabase.co" />
      </head>
      <body suppressHydrationWarning className={`${geistSans.variable} ${displayFont.variable} antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteSchema) }}
        />
        <SiteSettingsProvider value={settings}>
          <ActiveCouponsProvider>
            {children}
            <CookieConsent />
            <Analytics />
            <SpeedInsights />
          </ActiveCouponsProvider>
        </SiteSettingsProvider>
      </body>
    </html>
  );
}
