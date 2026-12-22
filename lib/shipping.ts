/**
 * Règles de livraison — source unique, partagée par le serveur (Stripe) et l'affichage.
 *
 * - France métropolitaine : livraison offerte dès FREE_SHIPPING_THRESHOLD € d'achats
 *   (montant des produits, avant code promo), sinon forfait SHIPPING_COST €.
 * - Étranger (Belgique, Luxembourg, Allemagne) : forfait SHIPPING_COST €, toujours payant.
 */
export const SHIPPING_COST = 80;
export const FREE_SHIPPING_THRESHOLD = 500;

export const SHIPPING_COUPON_TYPES = ['free_shipping', 'shipping_discount', 'shipping_percent'] as const;

/** Pays pour lesquels Stripe accepte une adresse de livraison (codes ISO). */
export const STRIPE_ALLOWED_COUNTRIES = ['FR', 'BE', 'DE', 'LU'] as const;

/**
 * Vrai si le pays désigne la France métropolitaine.
 * Accepte le libellé du formulaire (« France ») ou le code ISO (« FR »).
 * Pays absent → France (valeur par défaut du formulaire et de l'affichage panier).
 */
export function isMetropolitanFrance(country: string | null | undefined): boolean {
  if (!country) return true;
  const c = country.trim().toLowerCase();
  return c === 'france' || c === 'fr' || c === 'france métropolitaine';
}

/** Frais de livraison (en €) pour un montant de produits et un pays, avant code promo livraison. */
export function getShippingCost(productsSubtotal: number, country?: string | null): number {
  return isMetropolitanFrance(country) && productsSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_COST;
}

/** Montant restant (en €) pour atteindre la livraison offerte, 0 si déjà atteinte. */
export function getRemainingForFreeShipping(productsSubtotal: number): number {
  return Math.max(0, FREE_SHIPPING_THRESHOLD - productsSubtotal);
}

export function isShippingCoupon(discountType: string | null | undefined): boolean {
  return !!discountType && (SHIPPING_COUPON_TYPES as readonly string[]).includes(discountType);
}

/**
 * Récapitulatif panier : frais de port et total à partir du sous-total produits et
 * d'un éventuel code promo (déjà validé par /api/coupons/validate).
 */
export function computeCartTotals(
  productsSubtotal: number,
  coupon: { discount: number; discountType: string } | null | undefined,
  country?: string | null,
) {
  const baseShipping = getShippingCost(productsSubtotal, country);
  const shippingCoupon = !!coupon && isShippingCoupon(coupon.discountType);
  const shipping = shippingCoupon ? Math.max(0, baseShipping - coupon.discount) : baseShipping;
  const productDiscount = coupon && !shippingCoupon ? Math.min(coupon.discount, productsSubtotal) : 0;
  const total = Math.max(0, productsSubtotal - productDiscount) + shipping;
  return { baseShipping, shipping, productDiscount, total };
}
