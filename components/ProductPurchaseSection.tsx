'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { configVariantLabel } from '@/lib/config-variant';
import { CompatibleAccessories } from '@/components/CompatibleAccessories';
import { CustomizationSelector, type FacesCustomization } from '@/components/CustomizationSelector';
import { AddToCartButton } from '@/components/AddToCartButton';
import { ExpressPayment } from '@/components/ExpressPayment';
import { Price } from '@/components/Price';
import { useAnalytics } from '@/lib/analytics-context';
import { useProductCoupon } from '@/lib/active-coupons-context';
import type { Product, ProductVariant, ProductConfiguration, DiameterData } from '@/lib/schema';

type Accessory = {
  id: string;
  slug: string;
  name: string;
  price: number;
  images: { url?: string; src?: string; alt?: string }[];
  category?: string;
};

export type ProductSelections = {
  diameter: number | null;
  finish: string | null;
  plancha: string | null;
};

type ProductPurchaseSectionProps = {
  product: Product;
  compatibleAccessorySlugs: string[];
  preloadedAccessories?: Accessory[];
  onVariantChange?: (variant: ProductVariant | null) => void;
  onSelectionChange?: (selections: ProductSelections) => void;
  /** Sous-fiche de configuration active (peut override le prix) */
  activeConfig?: ProductConfiguration;
  /** Données spécifiques au diamètre sélectionné (prix, dimensions) */
  activeDiameterData?: DiameterData;
  /** Sélections initiales pour les pages variantes */
  initialSelections?: {
    diameter: number;
    finish: string;
    plancha: string;
  };
};

const FINISH_LABELS: Record<string, string> = {
  corten: 'Acier Corten',
  peint: 'Acier Peint',
};

const PLANCHA_LABELS: Record<string, string> = {
  acier: 'Plancha Acier',
  inox: 'Plancha Inox',
};

// Couleurs des pastilles — visuel matière
const FINISH_SWATCHES: Record<string, string> = {
  corten: '#8b4513', // marron rouille corten
  peint: '#1c2230',  // noir thermolaqué
};

const PLANCHA_SWATCHES: Record<string, string> = {
  acier: '#3a3a3a', // acier carbone, gris foncé mat
  inox: '#c0c4c8',  // inox, gris clair brillant
};

/** Valeur spéciale = produit de base (pas un variant) */
const BASE_VALUE = '__base__';

/**
 * Construit la liste des options pour un sélecteur en incluant
 * la valeur du produit de base + celles des variants (dédoublonnées).
 */
function buildOptions<T extends string | number>(
  baseValue: T | undefined | null,
  variantValues: (T | undefined)[],
  labels?: Record<string, string>,
): { value: T; label: string }[] {
  const seen = new Set<T>();
  const options: { value: T; label: string }[] = [];

  // Ajouter la valeur de base en premier
  if (baseValue !== undefined && baseValue !== null) {
    seen.add(baseValue);
    const lbl = labels ? (labels[String(baseValue)] || String(baseValue)) : String(baseValue);
    options.push({ value: baseValue, label: lbl });
  }

  // Ajouter les valeurs des variants
  for (const val of variantValues) {
    if (val !== undefined && val !== null && !seen.has(val)) {
      seen.add(val);
      const lbl = labels ? (labels[String(val)] || String(val)) : String(val);
      options.push({ value: val, label: lbl });
    }
  }

  return options;
}

export function ProductPurchaseSection({ product, compatibleAccessorySlugs, preloadedAccessories, onVariantChange, onSelectionChange, activeConfig, activeDiameterData, initialSelections }: ProductPurchaseSectionProps) {
  const [selectedAccessories, setSelectedAccessories] = useState<Accessory[]>([]);
  const { trackProductView } = useAnalytics();

  const variants = product.variants ?? [];
  const hasVariants = variants.length > 0;
  const hasConfigurations = !!product.configurations && Object.keys(product.configurations).length > 0;
  // Afficher les sélecteurs si on a des variants OU des configurations
  const showSelectors = hasVariants || hasConfigurations;

  // --- Extraire la matière du produit de base ---
  const baseMaterial = product.material?.toLowerCase() ?? '';
  const baseFinish: string | undefined =
    baseMaterial.includes('corten') ? 'corten' :
    baseMaterial.includes('peint') || baseMaterial.includes('acier') ? 'peint' :
    undefined;
  const basePlancha = product.specs?.planchaMaterial ?? undefined;
  const baseDiameter = product.diameter ?? undefined;

  // --- Extraire les options depuis les configurations (sous-fiches) ---
  const configDiameters = useMemo(() => {
    if (!product.configurations) return [] as number[];
    const diams = new Set<number>();
    for (const cfg of Object.values(product.configurations)) {
      if (cfg.diameters) {
        for (const d of Object.keys(cfg.diameters)) {
          diams.add(parseInt(d));
        }
      }
    }
    return Array.from(diams).sort((a, b) => a - b);
  }, [product.configurations]);

  const configFinishes = useMemo(() => {
    if (!product.configurations) return [] as string[];
    const finishes = new Set<string>();
    for (const key of Object.keys(product.configurations)) {
      const parts = key.split('-');
      if (parts[0]) finishes.add(parts[0]);
    }
    return Array.from(finishes);
  }, [product.configurations]);

  const configPlanchas = useMemo(() => {
    if (!product.configurations) return [] as string[];
    const planchas = new Set<string>();
    for (const key of Object.keys(product.configurations)) {
      const parts = key.split('-');
      if (parts[1]) planchas.add(parts[1]);
    }
    return Array.from(planchas);
  }, [product.configurations]);

  // --- Construire les options de chaque sélecteur (base + variants + configurations) ---
  const diameterOptions = useMemo(() => {
    if (!showSelectors) return [];
    return buildOptions(
      baseDiameter,
      [...variants.map(v => v.diameter), ...configDiameters],
    ).sort((a, b) => Number(a.value) - Number(b.value));
  }, [showSelectors, baseDiameter, variants, configDiameters]);

  const finishOptions = useMemo(() => {
    if (!showSelectors) return [];
    return buildOptions(
      baseFinish,
      [...variants.map(v => v.finish), ...configFinishes],
      FINISH_LABELS,
    );
  }, [showSelectors, baseFinish, variants, configFinishes]);

  const planchaOptions = useMemo(() => {
    if (!showSelectors) return [];
    return buildOptions(
      basePlancha,
      [...variants.map(v => v.planchaMaterial), ...configPlanchas],
      PLANCHA_LABELS,
    );
  }, [showSelectors, basePlancha, variants, configPlanchas]);

  // --- Préférences par défaut sur les fiches braseros : Acier peint + Plancha Acier carbone ---
  // Si la combinaison existe dans les options, elle est sélectionnée d'emblée.
  // Sinon, on retombe sur la valeur du produit de base ou la première option dispo.
  const PREFERRED_FINISH = 'peint';
  const PREFERRED_PLANCHA = 'acier';
  const hasPreferredFinish = finishOptions.some(o => o.value === PREFERRED_FINISH);
  const hasPreferredPlancha = planchaOptions.some(o => o.value === PREFERRED_PLANCHA);

  // --- État des sélections : initialisé aux sélections initiales (variante) ou valeurs préférées / produit de base ---
  const [selectedDiameter, setSelectedDiameter] = useState<number | null>(
    initialSelections?.diameter ?? baseDiameter ?? (diameterOptions.length > 0 ? diameterOptions[0].value as number : null)
  );
  const [selectedFinish, setSelectedFinish] = useState<string | null>(
    initialSelections?.finish
      ?? (hasPreferredFinish ? PREFERRED_FINISH : null)
      ?? baseFinish
      ?? (finishOptions.length > 0 ? finishOptions[0].value as string : null)
  );
  const [selectedPlancha, setSelectedPlancha] = useState<string | null>(
    initialSelections?.plancha
      ?? (hasPreferredPlancha ? PREFERRED_PLANCHA : null)
      ?? basePlancha
      ?? (planchaOptions.length > 0 ? planchaOptions[0].value as string : null)
  );

  // --- Déterminer si la sélection courante correspond au produit de base ---
  // La finition (corten/peint) ne change pas le prix, donc on ne la vérifie pas ici
  const isBaseProduct = useMemo(() => {
    const diamMatch = baseDiameter !== undefined ? selectedDiameter === baseDiameter : true;
    const planchaMatch = basePlancha !== undefined ? selectedPlancha === basePlancha : true;
    return diamMatch && planchaMatch;
  }, [selectedDiameter, selectedPlancha, baseDiameter, basePlancha]);

  // --- Trouver le variant correspondant (null = produit de base) ---
  // Le prix dépend uniquement de diamètre × plancha (la finition ne change pas le prix)
  const matchedVariant = useMemo(() => {
    if (!hasVariants) return null;
    // Si la sélection correspond au produit de base, pas de variant
    if (isBaseProduct) return null;
    // Chercher un variant qui correspond au diamètre + plancha (ignorer finish pour le prix)
    const match = variants.find(v => {
      if (selectedDiameter !== null && v.diameter !== undefined && v.diameter !== selectedDiameter) return false;
      if (selectedPlancha !== null && v.planchaMaterial !== undefined && v.planchaMaterial !== selectedPlancha) return false;
      return true;
    }) || null;
    // Si on a trouvé un match, on enrichit avec le finish sélectionné pour le label/panier
    if (match && selectedFinish) {
      return { ...match, finish: selectedFinish as 'corten' | 'peint' };
    }
    return match;
  }, [hasVariants, isBaseProduct, variants, selectedDiameter, selectedFinish, selectedPlancha]);

  // La sélection est valide si : configurations existe, OU c'est le produit de base, OU un variant trouvé
  const isSelectionValid = hasConfigurations || isBaseProduct || matchedVariant !== null;
  // Prix : priorité diameterData > variant > produit de base
  const activePrice = activeDiameterData?.price ?? (matchedVariant ? matchedVariant.price : product.price);
  const activeCoupon = useProductCoupon(product.slug, activePrice);
  const activePriceBrasero = activeDiameterData?.priceBrasero ?? matchedVariant?.priceBrasero ?? null;
  const activePricePlancha = activeDiameterData?.pricePlancha ?? matchedVariant?.pricePlancha ?? null;
  const showPriceBreakdown = activePriceBrasero !== null && activePricePlancha !== null && activePriceBrasero > 0 && activePricePlancha > 0;

  // Notifier le parent quand la variante change
  useEffect(() => {
    onVariantChange?.(matchedVariant);
  }, [matchedVariant, onVariantChange]);

  // Notifier le parent des sélections courantes (pour FAQ/specs dynamiques)
  useEffect(() => {
    onSelectionChange?.({
      diameter: selectedDiameter,
      finish: selectedFinish,
      plancha: selectedPlancha,
    });
  }, [selectedDiameter, selectedFinish, selectedPlancha, onSelectionChange]);

  useEffect(() => {
    trackProductView({
      slug: product.slug,
      name: product.name,
      price: activePrice,
    });
  }, [product.slug, product.name, activePrice, trackProductView]);

  // --- Personnalisation découpe laser ---
  const [customizationFaces, setCustomizationFaces] = useState<FacesCustomization | null>(null);
  const customizationSupplement = customizationFaces !== null && product.customization?.priceSupplement
    ? product.customization.priceSupplement
    : 0;

  const handleSelectionChange = useCallback((accessories: Accessory[]) => {
    setSelectedAccessories(accessories);
  }, []);

  const totalAccessoriesPrice = selectedAccessories.reduce((sum, a) => sum + a.price, 0);
  const totalPrice = activePrice + totalAccessoriesPrice + customizationSupplement;

  const productWithVariantPrice = useMemo(() => ({
    ...product,
    price: activePrice + customizationSupplement,
  }), [product, activePrice, customizationSupplement]);

  // Version choisie (finition, plancha, diamètre) : le serveur s'en sert pour retrouver le prix
  const versionLabel = matchedVariant?.label
    ?? (hasConfigurations && selectedFinish && selectedPlancha && selectedDiameter
      ? configVariantLabel(selectedFinish, selectedPlancha, selectedDiameter)
      : undefined);

  // Construire le label de la variante pour le panier (inclut la personnalisation)
  const variantLabel = useMemo(() => {
    const parts: string[] = [];
    if (versionLabel) parts.push(versionLabel);
    if (customizationFaces) parts.push('Découpe laser personnalisée');
    return parts.length > 0 ? parts.join(' — ') : undefined;
  }, [versionLabel, customizationFaces]);

  return (
    <div className="space-y-4">
      {/* Sélecteurs de configuration — pastilles style Hermès */}
      {showSelectors && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {/* Diamètre — pastilles avec le chiffre dedans */}
            {diameterOptions.length > 0 && (
              <div>
                <p className="text-sm text-slate-600 mb-2">
                  <span className="text-slate-500">Diamètre :</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {selectedDiameter ? `Ø ${selectedDiameter} cm` : '—'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-3">
                  {diameterOptions.map(o => {
                    const isSelected = selectedDiameter === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        onClick={() => setSelectedDiameter(Number(o.value))}
                        aria-pressed={isSelected}
                        aria-label={`Diamètre ${o.value} cm`}
                        className={`relative h-11 w-11 rounded-full flex items-center justify-center text-[0.78rem] font-semibold transition-all border-2 ${
                          isSelected
                            ? 'border-slate-900 text-slate-900 bg-white'
                            : 'border-transparent bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {o.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Matière / Finition — pastilles colorées */}
            {finishOptions.length > 0 && (
              <div>
                <p className="text-sm text-slate-600 mb-2">
                  <span className="text-slate-500">Finition :</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {finishOptions.find(o => o.value === selectedFinish)?.label ?? '—'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-3">
                  {finishOptions.map(o => {
                    const isSelected = selectedFinish === o.value;
                    const color = FINISH_SWATCHES[String(o.value)] ?? '#94a3b8';
                    return (
                      <button
                        key={o.value}
                        type="button"
                        onClick={() => setSelectedFinish(String(o.value))}
                        aria-pressed={isSelected}
                        aria-label={o.label}
                        title={o.label}
                        className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all border-2 ${
                          isSelected ? 'border-slate-900' : 'border-transparent hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="block h-7 w-7 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Plancha — pastilles colorées */}
            {planchaOptions.length > 0 && (
              <div>
                <p className="text-sm text-slate-600 mb-2">
                  <span className="text-slate-500">Plancha :</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {planchaOptions.find(o => o.value === selectedPlancha)?.label ?? '—'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-3">
                  {planchaOptions.map(o => {
                    const isSelected = selectedPlancha === o.value;
                    const color = PLANCHA_SWATCHES[String(o.value)] ?? '#94a3b8';
                    return (
                      <button
                        key={o.value}
                        type="button"
                        onClick={() => setSelectedPlancha(String(o.value))}
                        aria-pressed={isSelected}
                        aria-label={o.label}
                        title={o.label}
                        className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all border-2 ${
                          isSelected ? 'border-slate-900' : 'border-transparent hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="block h-7 w-7 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Avertissement si combinaison non disponible */}
          {!isSelectionValid && (
            <p className="text-sm text-amber-600 font-medium">
              Cette combinaison n&apos;est pas disponible. Veuillez modifier votre sélection.
            </p>
          )}
        </div>
      )}

      {/* Personnalisation découpe laser */}
      {product.customization?.enabled && (
        <CustomizationSelector
          priceSupplement={product.customization.priceSupplement ?? 0}
          numberOfFaces={product.customization.numberOfFaces ?? 3}
          schemaImage={product.customization.schemaImage}
          onChange={setCustomizationFaces}
        />
      )}

      {compatibleAccessorySlugs.length > 0 && (
        <CompatibleAccessories 
          compatibleSlugs={compatibleAccessorySlugs}
          onSelectionChange={handleSelectionChange}
          productCategory={product.category}
          preloadedProducts={preloadedAccessories}
        />
      )}

      <div className="space-y-3 sm:space-y-4">
        {!product.onDemand && (
          <div className="space-y-1">
            {(() => {
              const finalPrice = activePrice + customizationSupplement;
              // Priorité : coupon actif > promo directe sur le produit
              const hasDirectDiscount = typeof product.discountPercent === "number" && product.discountPercent > 0;
              const directOldPrice = product.comparePrice
                ?? (hasDirectDiscount ? Math.round(activePrice / (1 - (product.discountPercent! / 100))) : undefined);

              const isShippingOnlyCoupon = activeCoupon && activeCoupon.discountedPrice === finalPrice && !!activeCoupon.shippingLabel;
              const couponNewPrice = (activeCoupon && !isShippingOnlyCoupon) ? activeCoupon.discountedPrice + customizationSupplement : null;
              const promoOldPrice = (activeCoupon && !isShippingOnlyCoupon) ? finalPrice : (directOldPrice !== undefined ? directOldPrice + customizationSupplement : undefined);
              const promoNewPrice = couponNewPrice ?? finalPrice;
              const promoCodeLabel = activeCoupon?.code ?? product.promoCode;
              const promoDiscountLabel = activeCoupon?.label;
              const shippingLabel = activeCoupon?.shippingLabel;
              const isPricePromo = (!!activeCoupon && !isShippingOnlyCoupon) || (hasDirectDiscount && directOldPrice !== undefined);
              const isPromo = isPricePromo || !!shippingLabel;

              if (!isPromo) {
                return <Price amount={finalPrice} className="font-display text-3xl sm:text-4xl font-light text-slate-900 tracking-tight" />;
              }
              return (
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex flex-col gap-0.5">
                    {isPricePromo && (
                      <span className="text-base sm:text-lg font-medium text-red-600 line-through decoration-2">
                        {(promoOldPrice ?? 0).toFixed(2).replace('.', ',')} €
                      </span>
                    )}
                    <Price amount={promoNewPrice} className="font-display text-3xl sm:text-4xl font-light text-slate-900 tracking-tight" />
                    {shippingLabel && (
                      <span className="text-sm font-medium text-green-700">{shippingLabel}</span>
                    )}
                  </div>
                  {promoCodeLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-700 whitespace-nowrap">
                      Code {promoCodeLabel}{promoDiscountLabel ? ` ${promoDiscountLabel}` : (shippingLabel ? ` ${shippingLabel}` : '')}
                    </span>
                  )}
                </div>
              );
            })()}
            {(activePrice + customizationSupplement) >= 500 && (
              <p className="text-sm font-medium text-slate-700">
                ou 3× {Math.ceil((activePrice + customizationSupplement) / 3)} € sans frais
                <span className="text-slate-500 font-normal"> · via Klarna</span>
              </p>
            )}
            {showPriceBreakdown && (
              <p className="text-sm text-slate-500">
                Brasero {activePriceBrasero.toFixed(2).replace('.', ',')} € + Plancha {activePricePlancha.toFixed(2).replace('.', ',')} €
                {customizationSupplement > 0 && ` + Personnalisation ${customizationSupplement.toFixed(2).replace('.', ',')} €`}
              </p>
            )}
            {customizationSupplement > 0 && !showPriceBreakdown && (
              <p className="text-sm text-slate-500">
                Dont personnalisation : +{customizationSupplement.toFixed(2).replace('.', ',')} €
              </p>
            )}
            {selectedAccessories.length > 0 && (
              <div className="text-lg text-slate-600">
                <span className="text-green-600 font-semibold">
                  + {totalAccessoriesPrice.toFixed(2).replace('.', ',')} € d&apos;accessoires
                </span>
                <span className="mx-2">=</span>
                <span className="font-bold text-slate-900">
                  {totalPrice.toFixed(2).replace('.', ',')} € total
                </span>
              </div>
            )}
          </div>
        )}
        {/* Indicateur de disponibilité — sobre */}
        <div className="text-xs uppercase tracking-[0.2em] text-slate-500">
          {product.availability === "En stock" || product.availability === "in_stock" ? (
            <span>Disponible — fabriqué et livré sous 2 à 4 semaines</span>
          ) : product.onDemand ? (
            <span>Sur commande — délai sur devis</span>
          ) : (
            <span>Disponible</span>
          )}
        </div>

        <AddToCartButton
          product={productWithVariantPrice}
          selectedAccessories={selectedAccessories.map(a => ({
            ...a,
            images: a.images.map(img => ({ src: img.src ?? img.url ?? '' })),
          }))}
          selectedVariantLabel={variantLabel}
          customizationData={customizationFaces}
          disabled={showSelectors && !isSelectionValid}
        />

        {/* Paiement express : Apple Pay / Google Pay / Klarna — masqué si personnalisation active */}
        {!customizationFaces && (
          <ExpressPayment
            product={productWithVariantPrice}
            variantLabel={versionLabel}
            disabled={showSelectors && !isSelectionValid}
          />
        )}

        {/* Réassurance — ton sobre */}
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 pt-3 border-t border-slate-100 mt-2 text-xs text-slate-600">
          <li className="flex items-center gap-2">
            <svg className="w-4 h-4 text-slate-700 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" /></svg>
            <span>Garantie 2 ans</span>
          </li>
          <li className="flex items-center gap-2">
            <svg className="w-4 h-4 text-slate-700 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
            <span>Fabrication 2 à 4 semaines</span>
          </li>
          <li className="flex items-center gap-2">
            <svg className="w-4 h-4 text-slate-700 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182" /></svg>
            <span>Retour sous 14 jours</span>
          </li>
        </ul>

        {/* Mention personnalisation — uniquement si la personnalisation est activée */}
        {product.customization?.enabled && (
          <p className="text-xs text-slate-500 leading-relaxed pt-1">
            Pour une personnalisation spécifique (motif, gravure, dimension sur mesure),
            <a href="/info/produits-sur-mesure" className="ml-1 text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900 transition">demandez un devis</a>.
          </p>
        )}
      </div>
    </div>
  );
}
