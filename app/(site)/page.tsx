import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import { ArrowRight, CreditCard, Flame, Hammer, Layers, ShieldCheck, Truck } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { getPublicSupabaseClient } from "@/lib/supabase/public";
import { getSiteSettings } from "@/lib/site-settings";
import { generateFAQSchema, generateStoreSchema } from "@/lib/seo/schemas";
import { formatCurrency } from "@/lib/utils";
import { LazyVideo } from "@/components/LazyVideo";
import { HeroVideo } from "@/components/HeroVideo";
import { HomepageNewsletter } from "@/components/HomepageNewsletter";

// ISR : revalidation toutes les 2 min (produits vedettes changent rarement)
export const revalidate = 120;

// Métadonnées SEO de la page d'accueil.
// `title.absolute` évite que le gabarit du layout (« %s | Atelier LBF ») ajoute le nom une 2e fois.
const HOME_TITLE = "Brasero plancha artisanal fabriqué en France | Atelier LBF"; // ≤ 60 caractères
const HOME_DESCRIPTION =
  "Braseros plancha fabriqués à la main en France : Coffy, Obélix, Morris et Fermier, de 50 à 100 cm. Livraison offerte en France dès 500 €, paiement en 3x."; // ≤ 155 caractères
const HOME_OG_IMAGE = {
  url: "/og/accueil.jpg",
  width: 1200,
  height: 630,
  alt: "Brasero plancha artisanal Atelier LBF en acier corten au bord d'une piscine",
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();

  return {
    title: { absolute: HOME_TITLE },
    description: HOME_DESCRIPTION,
    alternates: {
      canonical: "/",
    },
    openGraph: {
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      url: "/",
      siteName: settings.storeName,
      images: [HOME_OG_IMAGE],
      type: "website",
      locale: "fr_FR",
    },
    twitter: {
      card: "summary_large_image",
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      images: [HOME_OG_IMAGE.url],
    },
  };
}

// ── Modèles mis en avant ────────────────────────────────────────────────────
// `slugs[0]` = fiche produit principale (lien + image). Les autres slugs sont les
// déclinaisons de taille : elles servent à calculer le prix « à partir de » et
// les diamètres disponibles, à partir des données réelles de la base.
const MODELS = [
  {
    name: "Le Coffy",
    tagline: "Le tripode compact, à l'aise sur toutes les terrasses.",
    slugs: ["brasero-coffy", "brasero-coffy-50", "brasero-coffy-80"],
  },
  {
    name: "L'Obélix",
    tagline: "Le généreux, pensé pour les grandes tablées.",
    slugs: ["brasero-acier-100-l-obelix", "brasero-obelix-50", "brasero-obelix-80"],
  },
  {
    name: "Le Morris",
    tagline: "Le contemporain, sur son socle d'acier aux lignes franches.",
    slugs: ["brasero-en-acier-80-lemorris", "brasero-morris-100"],
  },
  {
    name: "Le Fermier",
    tagline: "L'authentique, en acier corten à la patine vivante.",
    slugs: ["le-fermier"],
  },
] as const;

// Accessoire mis en avant après les braseros
const LOG_STORE_SLUG = "range-buches-corten";

const SIZE_GUIDE = [
  { size: "50 cm", guests: "2 à 4 personnes", use: "Terrasse, balcon, petits jardins" },
  { size: "80 cm", guests: "6 à 8 personnes", use: "Le plus polyvalent, notre format le plus choisi" },
  { size: "100 cm", guests: "10 à 15 personnes", use: "Grandes tablées et réceptions" },
];

// FAQ : rendue en HTML natif (<details>) pour que les réponses soient lisibles
// par Google sans JavaScript, et reprise en données structurées FAQPage.
const HOME_FAQ = [
  {
    question: "Quel est le délai pour recevoir mon brasero ?",
    answer:
      "Chaque brasero est fabriqué à la commande dans notre atelier. Comptez 2 à 4 semaines au total, fabrication et livraison comprises, pour la France métropolitaine, et 3 à 5 semaines pour la Belgique, le Luxembourg et la Suisse.",
  },
  {
    question: "Quelle taille de brasero choisir ?",
    answer:
      "Le 50 cm convient à 2 à 4 personnes, idéal pour une terrasse ou un balcon. Le 80 cm accueille 6 à 8 convives : c'est le format le plus polyvalent. Le 100 cm est fait pour les grandes tablées de 10 à 15 personnes.",
  },
  {
    question: "Acier corten ou acier peint : quelle différence ?",
    answer:
      "L'acier corten développe une patine couleur rouille qui protège le métal et évolue au fil des saisons : c'est une caractéristique recherchée, pas un défaut. L'acier peint reçoit une peinture noire haute température, pour un aspect sobre qui ne change pas.",
  },
  {
    question: "Quelle garantie couvre mon brasero ?",
    answer:
      "Tous nos braseros bénéficient d'une garantie de 2 ans couvrant les défauts de fabrication. Chaque pièce passe par un contrôle qualité avant son expédition.",
  },
  {
    question: "Puis-je personnaliser mon brasero ?",
    answer:
      "Oui. Logo, prénom, dessin ou blason peuvent être découpés au laser directement dans le socle. La personnalisation se fait sur devis, à partir de 300 €.",
  },
  {
    question: "Combien coûte la livraison ?",
    answer:
      "La livraison est offerte dès 500 € d'achat en France métropolitaine, soit sur tous nos braseros. En dessous de 500 €, un forfait de 80 € s'applique. Pour la Belgique, le Luxembourg et l'Allemagne, la livraison est facturée 80 €. Livraison à domicile par transporteur, avec prise de rendez-vous par SMS.",
  },
  {
    question: "Puis-je payer en plusieurs fois ?",
    answer:
      "Oui, vous pouvez régler en 3 fois sans frais avec Klarna : choisissez Klarna au moment du paiement, ou cliquez sur « Payer en plusieurs fois » sur la fiche produit. Le paiement par carte, Apple Pay et Google Pay est aussi disponible.",
  },
  {
    question: "Comment suivre ma commande ?",
    answer:
      "Dès l'expédition, vous recevez un email avec le numéro de suivi du transporteur. Vous pouvez aussi suivre votre commande depuis votre espace client.",
  },
];

const BENEFITS = [
  {
    icon: Hammer,
    title: "Fabriqué à la main en France",
    text: "Découpé, soudé et fini dans notre atelier des Deux-Sèvres. Pas de sous-traitance, pas d'import.",
  },
  {
    icon: Layers,
    title: "De l'acier qui ne plie pas",
    text: "Plancha de 8 à 10 mm d'épaisseur, en acier ou en inox : une chaleur homogène, saisie après saisie.",
  },
  {
    icon: Flame,
    title: "Trois usages, un seul feu",
    text: "Plancha, grillades au feu de bois et feu de convivialité, réunis au centre de la table.",
  },
  {
    icon: ShieldCheck,
    title: "Garanti 2 ans",
    text: "Contrôle qualité sur chaque pièce avant expédition, et une équipe qui répond à vos questions.",
  },
];

type ProductRow = {
  slug: string;
  price: number | string | null;
  diameter: number | string | null;
  images: unknown;
};

function firstImage(images: unknown): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object" && "src" in first && typeof first.src === "string") return first.src;
  return null;
}

export default async function HomePage() {
  // Client public sans cookies : permet la pré-génération (ISR) de la page d'accueil
  const supabase = getPublicSupabaseClient();

  const [{ data: latestBlogPosts }, { data: modelRows }, settings] = await Promise.all([
    // SEO-23 : Récupération dynamique des derniers articles de blog
    supabase
      .from("blog_posts")
      .select("slug, title, excerpt, featured_image")
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .limit(3),
    supabase
      .from("products")
      .select("slug, price, diameter, images")
      .in("slug", [...MODELS.flatMap((m) => [...m.slugs]), LOG_STORE_SLUG]),
    getSiteSettings(),
  ]);

  const rowsBySlug = new Map((modelRows as ProductRow[] | null ?? []).map((r) => [r.slug, r]));

  const models = MODELS.flatMap((model) => {
    const main = rowsBySlug.get(model.slugs[0]);
    if (!main) return [];
    const rows = model.slugs.map((s) => rowsBySlug.get(s)).filter((r): r is ProductRow => !!r);
    const prices = rows.map((r) => Number(r.price)).filter((p) => Number.isFinite(p) && p > 0);
    const sizes = [...new Set(rows.map((r) => Number(r.diameter)).filter((d) => Number.isFinite(d) && d > 0))].sort(
      (a, b) => a - b,
    );
    return [
      {
        ...model,
        href: `/produits/${main.slug}`,
        image: firstImage(main.images),
        minPrice: prices.length ? Math.min(...prices) : null,
        sizes,
      },
    ];
  });

  const logStoreRow = rowsBySlug.get(LOG_STORE_SLUG);
  const logStore = logStoreRow
    ? {
        href: `/produits/${logStoreRow.slug}`,
        price: Number(logStoreRow.price),
        image: firstImage(logStoreRow.images),
      }
    : null;

  const prices = models.map((m) => m.minPrice).filter((p): p is number => p !== null);
  const startingPrice = prices.length ? Math.min(...prices) : null;
  const faqSchema = generateFAQSchema(HOME_FAQ);

  return (
    <>
      {/* Schema.org Store enrichi pour la page d'accueil */}
      <JsonLd data={generateStoreSchema(settings)} />
      {faqSchema && <JsonLd data={faqSchema} />}

      {/* VideoObject pour la vidéo hero : améliore le référencement dans l'onglet Vidéos Google */}
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "VideoObject",
        "name": "Braseros artisanaux Atelier LBF — fabrication française",
        "description": "Découvrez les braseros-planchas Atelier LBF : fabrication artisanale en France, acier corten et acier peint, cuisson au feu de bois. Modèles L'Obélix, Le Coffy, Le Morris, Le Fermier.",
        "contentUrl": "https://www.atelier-lbf.fr/acceuil/video_brasero_accueil_compresse.mp4",
        "thumbnailUrl": "https://www.atelier-lbf.fr/acceuil/video_brasero_poster.webp",
        "uploadDate": "2025-06-01T09:00:00+02:00",
        "duration": "PT10S",
      }} />

      {/* ── 1. HERO VIDÉO ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden h-[82svh] min-h-[540px] max-h-[860px] bg-[#2b231d]">
        <Image
          src="/acceuil/video_brasero_poster.webp"
          alt="Brasero plancha artisanal Atelier LBF allumé au bord d'une piscine"
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        <HeroVideo />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />

        <div className="absolute inset-0 flex items-end">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-14 lg:pb-20 text-white">
            <p className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-white/80">
              Fabriqué à la main à {settings.atelier.city} (79)
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl sm:text-5xl lg:text-6xl font-light leading-[1.08] tracking-tight">
              Le brasero plancha artisanal, <span className="italic font-normal">fabriqué en France</span>
            </h1>
            <p className="mt-5 max-w-xl text-base sm:text-lg text-white/85 leading-relaxed">
              4 modèles en acier corten ou acier peint, de 50 à 100&nbsp;cm. Plancha, grillades et feu de bois
              réunis autour d&apos;une même table.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3 sm:gap-4">
              <Link
                href="#modeles"
                className="inline-flex items-center justify-center gap-2 bg-white px-8 py-4 text-xs sm:text-sm font-medium uppercase tracking-wider text-stone-900 transition hover:bg-stone-100"
              >
                Choisir mon brasero
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center border border-white/70 px-8 py-4 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-white hover:text-stone-900"
              >
                Demander conseil
              </Link>
            </div>

            <p className="mt-6 text-xs sm:text-sm text-white/75">
              {startingPrice !== null && (
                <>
                  À partir de <strong className="font-medium text-white">{formatCurrency(startingPrice)}</strong>
                  <span className="mx-2" aria-hidden="true">·</span>
                </>
              )}
              Livraison offerte en France dès 500&nbsp;€
              <span className="mx-2" aria-hidden="true">·</span>
              Paiement en 3x avec Klarna
            </p>
          </div>
        </div>
      </section>

      {/* ── 2. BANDEAU DE RÉASSURANCE ─────────────────────────────────────── */}
      <section aria-label="Nos engagements" className="border-b border-stone-100 bg-white">
        <ul className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-4">
          {[
            { icon: Hammer, title: "Fabrication française", text: `Atelier à ${settings.atelier.city} (79)` },
            { icon: ShieldCheck, title: "Garantie 2 ans", text: "Contrôle qualité sur chaque pièce" },
            { icon: CreditCard, title: "Paiement en 3x", text: "Avec Klarna, ou par carte" },
            { icon: Truck, title: "Livraison offerte", text: "Dès 500 € en France métropolitaine" },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <Icon className="h-6 w-6 shrink-0 text-stone-900" strokeWidth={1.5} aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-stone-900">{title}</p>
                <p className="text-xs text-stone-500 mt-0.5">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── 3. LES MODÈLES ────────────────────────────────────────────────── */}
      {models.length > 0 && (
        <section id="modeles" className="scroll-mt-24 py-20 sm:py-28 bg-[#faf8f5]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
                La collection
              </span>
              <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 leading-[1.15] tracking-tight">
                Nos braseros plancha, <span className="italic font-normal">un caractère chacun</span>
              </h2>
              <p className="mt-6 text-base sm:text-lg text-stone-600 leading-relaxed">
                Choisissez votre modèle, puis sa taille, sa finition et sa plancha sur la fiche produit.
              </p>
            </div>

            <ul className="mt-10 sm:mt-14 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
              {models.map((model) => (
                <li key={model.href}>
                  <Link
                    href={model.href}
                    className="group flex h-full flex-col bg-white border border-stone-100 transition hover:border-stone-300 hover:shadow-sm"
                  >
                    <div className="relative aspect-square bg-[#f3efe9] overflow-hidden">
                      {model.image && (
                        <Image
                          src={model.image}
                          alt={`Brasero plancha ${model.name} — Atelier LBF`}
                          fill
                          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                          className="object-contain p-3 sm:p-4 transition duration-500 group-hover:scale-[1.03]"
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-4 sm:p-6">
                      <h3 className="font-display text-lg sm:text-2xl font-light text-stone-900">{model.name}</h3>
                      <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-stone-600 leading-relaxed">{model.tagline}</p>
                      {model.sizes.length > 0 && (
                        <p className="mt-2 sm:mt-3 text-[10px] sm:text-xs uppercase tracking-[0.12em] sm:tracking-[0.15em] text-stone-500">
                          {model.sizes.map((s) => `Ø ${s}`).join(" · ")}
                        </p>
                      )}
                      <div className="mt-auto pt-4 sm:pt-6 flex items-end justify-between gap-3">
                        {model.minPrice !== null && (
                          <p className="text-stone-900">
                            <span className="block text-[10px] sm:text-[11px] uppercase tracking-wider text-stone-500">À partir de</span>
                            <span className="text-base sm:text-xl font-semibold">{formatCurrency(model.minPrice)}</span>
                          </p>
                        )}
                        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-stone-900 underline decoration-stone-300 underline-offset-4 group-hover:decoration-stone-900">
                          Voir
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Guide des tailles : lève la première hésitation avant la fiche produit */}
            <div className="mt-16">
              <h3 className="text-center text-xs font-medium uppercase tracking-[0.25em] text-stone-500">
                Quelle taille choisir&nbsp;?
              </h3>
              <ul className="mt-6 grid gap-px bg-stone-200 sm:grid-cols-3 border border-stone-200">
                {SIZE_GUIDE.map((row) => (
                  <li key={row.size} className="bg-white p-6 text-center">
                    <p className="font-display text-3xl font-light text-stone-900">Ø {row.size}</p>
                    <p className="mt-2 text-sm font-medium text-stone-900">{row.guests}</p>
                    <p className="mt-1 text-sm text-stone-500">{row.use}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-12 text-center">
              <Link
                href="/produits?category=brasero"
                className="inline-flex items-center justify-center bg-stone-900 px-10 py-4 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-stone-700"
              >
                Voir tous les braseros et planchas
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ── 3 bis. RANGE-BÛCHES ───────────────────────────────────────────── */}
      {logStore && (
        <section className="py-20 sm:py-28">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
              <Link href={logStore.href} className="relative block aspect-[4/3] overflow-hidden bg-[#f3efe9] group">
                {logStore.image && (
                  <Image
                    src={logStore.image}
                    alt="Range-bûches en acier corten Atelier LBF pour stocker le bois de chauffage à l'extérieur"
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-contain p-8 transition duration-500 group-hover:scale-[1.03]"
                  />
                )}
              </Link>
              <div className="space-y-6">
                <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
                  Complétez votre coin feu
                </span>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 leading-[1.15] tracking-tight">
                  Le range-bûches <span className="italic font-normal">en acier corten</span>
                </h2>
                <p className="text-base sm:text-lg text-stone-600 leading-loose">
                  Un bon feu commence par un bois bien sec. Notre range-bûches garde votre bois de
                  chauffage à l&apos;abri de l&apos;humidité du sol tout en laissant circuler l&apos;air&nbsp;:
                  les bûches continuent de sécher, saison après saison, à portée de main du brasero.
                </p>
                <ul className="space-y-3 text-sm sm:text-base text-stone-600">
                  {[
                    "Acier corten : sa patine protectrice résiste aux intempéries, sans peinture ni entretien.",
                    "Assorti à nos braseros, et tout particulièrement au Fermier et aux finitions corten.",
                    "Pensé pour rester dehors toute l'année, fabriqué dans notre atelier en France.",
                  ].map((item) => (
                    <li key={item} className="flex gap-3">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b4622d]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <Link
                    href={logStore.href}
                    className="inline-flex items-center justify-center gap-2 bg-stone-900 px-8 sm:px-10 py-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-stone-700"
                  >
                    Découvrir le range-bûches
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  {Number.isFinite(logStore.price) && logStore.price > 0 && (
                    <span className="text-stone-900">
                      <span className="text-xl font-semibold">{formatCurrency(logStore.price)}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-stone-500">
                  Commandé avec votre brasero, il voyage avec lui&nbsp;: la livraison est offerte dès 500&nbsp;€ d&apos;achat.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 4. POURQUOI ATELIER LBF ───────────────────────────────────────── */}
      <section className="py-20 sm:py-28 bg-[#faf8f5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
              Pourquoi Atelier LBF
            </span>
            <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 leading-[1.15] tracking-tight">
              Un brasero pensé pour <span className="italic font-normal">durer des décennies</span>
            </h2>
          </div>
          <ul className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="text-center sm:text-left">
                <Icon className="h-8 w-8 mx-auto sm:mx-0 text-stone-900" strokeWidth={1.25} aria-hidden="true" />
                <h3 className="mt-5 text-base font-medium text-stone-900">{title}</h3>
                <p className="mt-2 text-sm text-stone-600 leading-relaxed">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── 5. COMMENT ÇA SE PASSE ────────────────────────────────────────── */}
      <section className="py-20 sm:py-24 bg-[#2b231d] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-white/60">
              Votre commande
            </span>
            <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light leading-[1.15] tracking-tight">
              De l&apos;atelier à <span className="italic font-normal">votre jardin</span>
            </h2>
          </div>
          <ol className="mt-14 grid gap-10 sm:grid-cols-3">
            {[
              {
                title: "Vous configurez",
                text: "Modèle, diamètre, finition corten ou peinte, plancha acier ou inox, et personnalisation si vous le souhaitez.",
              },
              {
                title: "Nous fabriquons",
                text: "Votre brasero est découpé, soudé et fini à la main, puis contrôlé pièce par pièce avant de quitter l'atelier.",
              },
              {
                title: "Vous allumez le feu",
                text: "Livraison suivie et offerte dès 500 €, 2 à 4 semaines après votre commande en France métropolitaine.",
              },
            ].map((step, i) => (
              <li key={step.title} className="text-center sm:text-left">
                <span className="font-display text-5xl font-light text-[#d08a55]">0{i + 1}</span>
                <h3 className="mt-4 text-lg font-medium">{step.title}</h3>
                <p className="mt-2 text-sm text-white/70 leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── 6. DÉCOUPE LASER (conservée) ──────────────────────────────────── */}
      {/* SEO-18 : Mettre à jour VIDEO_UPLOAD_DATE si la vidéo de découpe laser change */}
      {(() => {
        const VIDEO_UPLOAD_DATE = "2025-03-01T09:00:00+01:00"; // À mettre à jour si la vidéo change
        return (
          <JsonLd data={{
            "@context": "https://schema.org",
            "@type": "VideoObject",
            "name": "Découpe laser sur brasero — Atelier LBF",
            "description": "Démonstration de la découpe laser pour personnalisation de brasero artisanal. Motifs découpés dans l'acier avec précision millimétrique.",
            "contentUrl": "https://www.atelier-lbf.fr/acceuil/VideoDecoupeLaser.mp4",
            "thumbnailUrl": "https://www.atelier-lbf.fr/acceuil/video_decoupe_laser_miniature.jpg",
            "uploadDate": VIDEO_UPLOAD_DATE,
            "duration": "PT8S",
          }} />
        );
      })()}
      <section className="py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Vidéo */}
            <div className="relative overflow-hidden aspect-video">
              <LazyVideo
                src="/acceuil/VideoDecoupeLaser.mp4"
                className="absolute inset-0 w-full h-full"
                aria-label="Démonstration de découpe laser sur brasero artisanal"
              />
            </div>

            {/* Contenu */}
            <div className="space-y-8">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
                Personnalisation sur mesure
              </span>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 leading-[1.15] tracking-tight">
                Découpe laser&nbsp;: <span className="italic font-normal">votre brasero, votre signature</span>
              </h2>
              <p className="text-base sm:text-lg text-stone-600 leading-loose">
                Logo, prénom, dessin, blason. Chaque motif est taillé dans l&apos;acier avec une
                précision millimétrique, directement dans la structure du socle, pour un rendu
                saisissant de jour comme de nuit lorsque les flammes illuminent votre création.
              </p>
              <div className="flex flex-wrap items-center gap-6 pt-2">
                <Link
                  href="/info/produits-sur-mesure"
                  className="inline-flex items-center justify-center bg-stone-900 px-8 sm:px-10 py-3 sm:py-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-stone-700"
                >
                  Demander un devis
                </Link>
                <span className="text-sm text-stone-500">
                  À partir de 300&nbsp;€
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 7. HISTOIRE (texte SEO conservé) ──────────────────────────────── */}
      <section className="py-20 sm:py-28 border-t border-stone-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
            Qui sommes-nous
          </span>
          <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 leading-[1.15] tracking-tight">
            L&apos;histoire d&apos;<span className="italic font-normal">Atelier-LBF</span>, brasero artisanal français
          </h2>

          <div className="mt-12 space-y-6 text-left sm:text-center">
            <p className="text-base sm:text-lg text-stone-600 leading-loose">
              Tout commence en <strong className="text-stone-900 font-medium">janvier 2023</strong>, à{" "}
              <strong className="text-stone-900 font-medium">Moncoutant-sur-Sèvre</strong>, au cœur des{" "}
              <strong className="text-stone-900 font-medium">Deux-Sèvres</strong>.{" "}
              <strong className="text-stone-900 font-medium">Hugo Allou</strong> y allume la première forge
              d&apos;Atelier-LBF avec une conviction&nbsp;: redonner au feu sa place autour de la table, et à
              l&apos;acier toute sa noblesse.
            </p>

            <p className="text-base sm:text-lg text-stone-600 leading-loose">
              Chaque <strong className="text-stone-900 font-medium">brasero</strong> qui sort de notre atelier est
              façonné à la main, dans des aciers choisis pour leur caractère.{" "}
              <strong className="text-stone-900 font-medium">L&apos;acier corten</strong> et sa patine vivante qui
              se teinte d&apos;ocre au fil des saisons.{" "}
              <strong className="text-stone-900 font-medium">L&apos;acier noir brut</strong> à la matière franche
              et minérale. <strong className="text-stone-900 font-medium">L&apos;inox</strong> pour sa résistance
              dans le temps. Des matières nobles, pensées pour durer des décennies.
            </p>

            <p className="text-base sm:text-lg text-stone-600 leading-loose">
              Si la fabrication s&apos;étend sur{" "}
              <strong className="text-stone-900 font-medium">2 à 4 semaines</strong>, c&apos;est parce que chaque
              pièce est découpée, soudée et finie à la main par nos artisans. L&apos;acier corten demande son
              temps de patine, les peintures haute température leur cuisson&nbsp;: nous préférons prendre le
              temps plutôt que bâcler. Avant chaque expédition, un{" "}
              <strong className="text-stone-900 font-medium">contrôle qualité</strong> rigoureux est mené sur
              chaque brasero, et nos produits sont couverts par une{" "}
              <strong className="text-stone-900 font-medium">garantie de 2 ans</strong>. C&apos;est ce qui
              distingue un brasero{" "}
              <strong className="text-stone-900 font-medium">made in France</strong> d&apos;un produit industriel.
            </p>

            <p className="text-base sm:text-lg text-stone-600 leading-loose">
              Choisir Atelier-LBF, c&apos;est choisir un brasero{" "}
              <strong className="text-stone-900 font-medium">fabriqué en France</strong>, dans un terroir où le
              travail du métal se transmet depuis des générations. Nos modèles{" "}
              <Link href="/produits/brasero-acier-100-l-obelix" className="text-stone-900 font-medium underline decoration-stone-300 underline-offset-4 hover:decoration-stone-900 transition">L&apos;Obélix</Link>,{" "}
              <Link href="/produits/brasero-coffy" className="text-stone-900 font-medium underline decoration-stone-300 underline-offset-4 hover:decoration-stone-900 transition">Le Coffy</Link>,{" "}
              <Link href="/produits/brasero-en-acier-80-lemorris" className="text-stone-900 font-medium underline decoration-stone-300 underline-offset-4 hover:decoration-stone-900 transition">Le Morris</Link>{" "}et{" "}
              <Link href="/produits/le-fermier" className="text-stone-900 font-medium underline decoration-stone-300 underline-offset-4 hover:decoration-stone-900 transition">Le Fermier</Link>{" "}
              incarnent cet engagement.
            </p>
          </div>

          <div className="mt-14">
            <Link
              href="/made-in-france"
              className="inline-flex items-center justify-center border border-stone-900 px-8 sm:px-10 py-3 sm:py-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider text-stone-900 transition hover:bg-stone-900 hover:text-white"
            >
              Découvrir notre atelier
            </Link>
          </div>
        </div>
      </section>

      {/* ── 8. FAQ (HTML natif + FAQPage) ─────────────────────────────────── */}
      <section className="py-20 sm:py-28 bg-[#faf8f5]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
              Questions fréquentes
            </span>
            <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 tracking-tight">
              Tout savoir avant <span className="italic font-normal">de commander</span>
            </h2>
          </div>
          <div className="mt-12 divide-y divide-stone-200 border-y border-stone-200">
            {HOME_FAQ.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-medium text-stone-900 [&::-webkit-details-marker]:hidden">
                  <h3>{item.question}</h3>
                  <span
                    className="shrink-0 text-xl font-light text-stone-500 transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed">{item.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-center text-sm text-stone-500">
            Une autre question&nbsp;?{" "}
            <Link href="/contact" className="text-stone-900 underline underline-offset-4 decoration-stone-300 hover:decoration-stone-900">
              Écrivez-nous
            </Link>
            , nous répondons sous 24 à 48&nbsp;h ouvrées.
          </p>
        </div>
      </section>

      {/* ── 9. APPEL À L'ACTION FINAL ─────────────────────────────────────── */}
      <section className="py-20 sm:py-24 bg-[#2b231d] text-white text-center">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-light tracking-tight">
            Prêt à rallumer <span className="italic font-normal">le feu</span>&nbsp;?
          </h2>
          <p className="mt-5 text-base sm:text-lg text-white/75 leading-relaxed">
            Fabriqué à la commande, garanti 2 ans, livraison offerte en France dès 500&nbsp;€ et paiement en 3x avec Klarna.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row justify-center gap-3 sm:gap-4">
            <Link
              href="#modeles"
              className="inline-flex items-center justify-center gap-2 bg-white px-10 py-4 text-xs sm:text-sm font-medium uppercase tracking-wider text-stone-900 transition hover:bg-stone-100"
            >
              Choisir mon brasero
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center border border-white/70 px-10 py-4 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-white hover:text-stone-900"
            >
              Demander conseil
            </Link>
          </div>
        </div>
      </section>

      {/* ── 10. BLOG — maillage interne SEO (conservé) ────────────────────── */}
      <section className="py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
            Journal
          </span>
          <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 tracking-tight">
            Guides et conseils <span className="italic font-normal">brasero</span>
          </h2>
          <div className="mt-12 grid sm:grid-cols-3 gap-px bg-stone-100 max-w-5xl mx-auto">
            {(latestBlogPosts || []).map((post) => (
              <Link key={post.slug} href={`/blog/${post.slug}`} className="block p-8 bg-[#faf8f5] hover:bg-white transition-colors text-left group">
                <span className="text-[10px] text-stone-500 font-medium uppercase tracking-[0.2em]">Guide</span>
                <h3 className="font-display text-lg font-light text-stone-900 mt-3 group-hover:text-stone-700 transition-colors leading-snug">{post.title}</h3>
                {post.excerpt && <p className="text-sm text-stone-500 mt-3 line-clamp-2 leading-relaxed">{post.excerpt}</p>}
              </Link>
            ))}
          </div>
          <div className="mt-10">
            <Link
              href="/blog"
              className="text-xs font-medium uppercase tracking-[0.25em] text-stone-900 underline decoration-stone-300 underline-offset-8 hover:decoration-stone-900 transition"
            >
              Lire tous nos guides
            </Link>
          </div>
        </div>
      </section>

      {/* ── 11. NEWSLETTER (conservée) ────────────────────────────────────── */}
      <section className="py-20 sm:py-28 border-t border-stone-100">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.3em] text-stone-500">
            Newsletter
          </span>
          <h2 className="mt-6 font-display text-3xl sm:text-4xl lg:text-5xl font-light text-stone-900 tracking-tight">
            Rejoignez-nous dans <span className="italic font-normal">l&apos;aventure Atelier-LBF</span>
          </h2>
          <p className="mt-6 text-base sm:text-lg text-stone-600 leading-loose">
            Découvrez en avant-première nos nouvelles créations, l&apos;agenda de l&apos;atelier
            et nos guides d&apos;entretien&nbsp;: l&apos;envers du décor d&apos;un atelier français.
          </p>
          <HomepageNewsletter />
          <p className="mt-4 text-xs text-stone-500 tracking-wide">
            Désabonnement en un clic.
          </p>
        </div>
      </section>

      {/* ── 12. TEXTE SEO DE BAS DE PAGE (conservé) ───────────────────────── */}
      <section className="py-16 sm:py-20 border-t border-stone-100">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm text-stone-500 leading-loose">
            <strong className="text-stone-700 font-medium">{settings.storeName}</strong> conçoit et
            fabrique en France des braseros artisanaux et accessoires d&apos;ameublement
            d&apos;extérieur pour le jardin et la terrasse. Acier corten, acier noir brut et inox&nbsp;:
            des matières nobles, sélectionnées pour traverser les saisons. Chaque brasero
            multifonction, design ou traditionnel est façonné à la main dans notre atelier
            de {settings.atelier.city}, livré soigneusement partout en France.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link
              href="/produits"
              className="inline-flex items-center justify-center bg-stone-900 px-8 sm:px-10 py-3 sm:py-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider text-white transition hover:bg-stone-700"
            >
              Découvrir la collection
            </Link>
            <Link
              href="/accessoires"
              className="inline-flex items-center justify-center border border-stone-900 px-8 sm:px-10 py-3 sm:py-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider text-stone-900 transition hover:bg-stone-900 hover:text-white"
            >
              Voir les accessoires
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
