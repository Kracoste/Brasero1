import { NextRequest, NextResponse } from 'next/server';
import { getShippingCost, STRIPE_ALLOWED_COUNTRIES } from '@/lib/shipping';
import { headers } from 'next/headers';
import { stripe, hasStripeCredentials } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from '@/lib/rate-limit';
import { isValidEmail } from '@/lib/validation';
import { resolveConfigVariantPrice } from '@/lib/config-variant';


type CartItem = {
  product_slug: string;
  product_name: string;
  product_price: number;
  product_image: string | null;
  variant_label?: string;
  customization?: Record<number, { type: 'image' | 'text'; imageUrl?: string; fileName?: string; text?: string; font?: string }>;
  quantity: number;
};

type CheckoutBody = {
  items: CartItem[];
  customerInfo: {
    email: string;
    first_name: string;
    last_name: string;
    phone?: string;
    address: string;
    address_line2?: string;
    postal_code: string;
    city: string;
    country: string;
  };
  deliveryMessage?: string;
  paymentMethod?: 'card' | 'klarna';
  couponCode?: string | null;
};


const parseQuantity = (value: unknown) => {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  const intValue = Math.floor(numeric);
  if (intValue < 1 || intValue > 99) return null;
  return intValue;
};

export async function POST(request: NextRequest) {
  try {
    // ============================================
    // SÉCURITÉ : Rate Limiting
    // ============================================
    const headersList = await headers();
    const clientIP = getClientIP(headersList);
    const { maxRequests, windowMs } = RATE_LIMIT_PRESETS.sensitive;
    
    if (!checkRateLimit(`checkout-${clientIP}`, maxRequests, windowMs)) {
      return NextResponse.json(
        { error: 'Trop de requêtes. Veuillez réessayer dans quelques instants.' },
        { status: 429 }
      );
    }

    if (!hasStripeCredentials() || !stripe) {
      return NextResponse.json(
        { error: 'Le paiement n\'est pas configuré. Veuillez contacter l\'administrateur.' },
        { status: 503 }
      );
    }

    const body: CheckoutBody = await request.json();
    const { items, customerInfo, deliveryMessage, paymentMethod, couponCode } = body;

    // ============================================
    // SÉCURITÉ : Validation des entrées
    // ============================================
    if (!customerInfo?.email || !isValidEmail(customerInfo.email)) {
      return NextResponse.json(
        { error: 'Email invalide' },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'Le panier est vide' },
        { status: 400 }
      );
    }

    const normalizedItems = items
      .map((item) => ({
        slug: typeof item.product_slug === 'string' ? item.product_slug.trim() : '',
        clientPrice: typeof item.product_price === 'number' ? item.product_price : 0,
        variantLabel: typeof item.variant_label === 'string' ? item.variant_label.trim() : undefined,
        customization: item.customization || undefined,
        quantity: parseQuantity(item.quantity),
      }))
      .filter((item) => item.slug && item.quantity !== null);

    if (normalizedItems.length !== items.length) {
      return NextResponse.json(
        { error: 'Articles invalides' },
        { status: 400 }
      );
    }

    if (normalizedItems.length === 0) {
      return NextResponse.json(
        { error: 'Panier vide' },
        { status: 400 }
      );
    }

    // Récupérer l'utilisateur connecté (optionnel)
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Déterminer l'URL de base
    const origin = process.env.NEXT_PUBLIC_APP_URL || 'https://www.atelier-lbf.fr';

    const productSlugs = Array.from(new Set(normalizedItems.map((item) => item.slug)));
    const productClient = getSupabaseAdminClient() ?? supabase;
    const { data: products, error: productsError } = await productClient
      .from('products')
      .select('slug, name, price, diameter, images, variants, configurations, customization')
      .in('slug', productSlugs);

    if (productsError) {
      return NextResponse.json(
        { error: 'Erreur chargement produits' },
        { status: 500 }
      );
    }

    const productsBySlug = new Map(
      (products || []).map((product: any) => [product.slug, product])
    );

    const missingSlugs = productSlugs.filter((slug) => !productsBySlug.has(slug));
    if (missingSlugs.length > 0) {
      return NextResponse.json(
        { error: 'Un ou plusieurs produits sont introuvables' },
        { status: 400 }
      );
    }

    // Fonction pour convertir les URLs relatives en URLs absolues
    const getAbsoluteImageUrl = (imageUrl: string | null): string[] => {
      if (!imageUrl) return [];
      // Si l'URL est déjà absolue, la retourner telle quelle
      if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
        return [imageUrl];
      }
      // Sinon, construire l'URL absolue
      return [`${origin}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`];
    };

    // Créer les line items pour Stripe avec les prix venant de la base
    const lineItems = [];
    for (const item of normalizedItems) {
      const product = productsBySlug.get(item.slug);

      // Résoudre le prix : si variante, chercher dans le tableau variants
      let price = Number(product?.price ?? 0);
      let itemName = product?.name || 'Produit';

      // Déterminer si le produit a une personnalisation
      const hasCustomization = !!item.customization && Object.keys(item.customization).length > 0;
      // Label variant pur (sans "Découpe laser personnalisée")
      const pureVariantLabel = item.variantLabel?.replace(/\s*—?\s*Découpe laser personnalisée/, '').trim() || undefined;

      if (pureVariantLabel && Array.isArray(product?.variants)) {
        const variant = product.variants.find((v: any) => v.label === pureVariantLabel);
        if (variant && typeof variant.price === 'number' && variant.price > 0) {
          price = variant.price;
        }
      }
      if (pureVariantLabel && product?.configurations) {
        const configPrice = resolveConfigVariantPrice(product.configurations, pureVariantLabel, price, product.diameter);
        if (configPrice !== null) price = configPrice;
      }

      // Ajouter le supplément de personnalisation (vérifié côté serveur)
      if (hasCustomization && product?.customization?.enabled && typeof product.customization.priceSupplement === 'number') {
        price += product.customization.priceSupplement;
      }

      if (item.variantLabel) {
        itemName = `${itemName} — ${item.variantLabel}`;
      }

      // Sécurité : rejeter toute divergence de prix (client vs serveur)
      if (item.clientPrice > 0 && Math.abs(price - item.clientPrice) >= 0.01) {
        console.error(`[CHECKOUT SECURITY] Prix divergent pour ${item.slug}: serveur=${price}, client=${item.clientPrice}`);
        return NextResponse.json(
          { error: 'Prix invalide, veuillez rafraîchir votre panier.' },
          { status: 400 }
        );
      }

      if (!Number.isFinite(price) || price <= 0) {
        return NextResponse.json(
          { error: `Prix invalide pour ${item.slug}` },
          { status: 400 }
        );
      }

      const images = Array.isArray(product?.images) ? product.images : [];
      const firstImage =
        typeof images[0] === 'string'
          ? images[0]
          : images[0]?.src ?? null;

      const productMetadata: Record<string, string> = { slug: item.slug };
      if (item.variantLabel) {
        productMetadata.variant = item.variantLabel;
      }
      if (hasCustomization && item.customization) {
        // Les metadata Stripe sont limitées à 500 chars par valeur
        // On stocke la customization dans les metadata de la session plutôt que du produit
        const customizationStr = JSON.stringify(item.customization);
        if (customizationStr.length <= 500) {
          productMetadata.customization = customizationStr;
        } else {
          productMetadata.has_customization = 'true';
        }
      }

      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: itemName,
            images: getAbsoluteImageUrl(firstImage),
            metadata: productMetadata,
          },
          unit_amount: Math.round(price * 100), // Stripe utilise les centimes
        },
        quantity: item.quantity!,
      });
    }

    // Valider et appliquer le code promo côté serveur
    // L'usage n'est comptabilisé qu'au paiement confirmé (webhook checkout.session.completed)
    let stripeCouponId: string | undefined;
    let couponCodeUsed: string | undefined;
    // Livraison offerte dès FREE_SHIPPING_THRESHOLD € de produits (avant code promo),
    // uniquement en France métropolitaine — voir lib/shipping.ts
    const productsSubtotal = lineItems.reduce((sum, li) => sum + (li.price_data.unit_amount * li.quantity), 0) / 100;
    const SHIPPING_COST_CENTS = Math.round(getShippingCost(productsSubtotal, customerInfo.country) * 100);
    const freeShippingFrance = SHIPPING_COST_CENTS === 0;
    let shippingAmountCents = SHIPPING_COST_CENTS;
    if (couponCode && typeof couponCode === 'string') {
      const supabaseAdmin = getSupabaseAdminClient();
      if (supabaseAdmin) {
        const { data: coupon } = await supabaseAdmin
          .from('coupons')
          .select('id, code, discount_type, discount_value, min_purchase_amount, max_uses, current_uses, max_uses_per_user, expires_at, is_active')
          .eq('code', couponCode.toUpperCase())
          .eq('is_active', true)
          .single();

        if (coupon) {
          const isExpired = coupon.expires_at && new Date(coupon.expires_at) < new Date();
          const isExhausted = coupon.max_uses && coupon.current_uses >= coupon.max_uses;
          const cartTotal = productsSubtotal;
          const belowMin = coupon.min_purchase_amount && cartTotal < coupon.min_purchase_amount;

          // Vérification limite par utilisateur (email) — seulement les paiements confirmés
          // coupon_uses ne contient que les usages confirmés (insérés par le webhook)
          let alreadyUsedByUser = false;
          if (coupon.max_uses_per_user && customerInfo.email) {
            const { count } = await supabaseAdmin
              .from('coupon_uses')
              .select('*', { count: 'exact', head: true })
              .eq('coupon_id', coupon.id)
              .eq('email', customerInfo.email.toLowerCase().trim());
            if (count !== null && count >= coupon.max_uses_per_user) {
              alreadyUsedByUser = true;
            }
          }

          if (isExpired || isExhausted || belowMin) {
            // Coupon invalide, ignoré silencieusement
          } else if (alreadyUsedByUser) {
            return NextResponse.json(
              { error: 'Vous avez déjà utilisé ce code promo le nombre de fois autorisé.' },
              { status: 400 }
            );
          } else {
            // Appliquer la remise selon le type (sans incrémenter — le webhook le fera)
            try {
              if (coupon.discount_type === 'free_shipping') {
                shippingAmountCents = 0;
              } else if (coupon.discount_type === 'shipping_discount') {
                const reductionCents = Math.round(coupon.discount_value * 100);
                shippingAmountCents = Math.max(0, SHIPPING_COST_CENTS - reductionCents);
              } else if (coupon.discount_type === 'shipping_percent') {
                const reductionCents = Math.round((SHIPPING_COST_CENTS * coupon.discount_value) / 100);
                shippingAmountCents = Math.max(0, SHIPPING_COST_CENTS - reductionCents);
              } else {
                // Remise calculée sur les PRODUITS uniquement (comme le panier), en montant fixe :
                // un coupon Stripe s'appliquerait sinon aussi à la ligne livraison.
                const productsCents = Math.round(productsSubtotal * 100);
                const discountCents = Math.min(
                  productsCents,
                  coupon.discount_type === 'percentage'
                    ? Math.round((productsCents * coupon.discount_value) / 100)
                    : Math.round(coupon.discount_value * 100),
                );
                const stripeCoupon = await stripe.coupons.create({
                  amount_off: discountCents,
                  currency: 'eur',
                  duration: 'once',
                  name: `Code ${coupon.code}`,
                });
                stripeCouponId = stripeCoupon.id;
              }
              couponCodeUsed = coupon.code;
            } catch (stripeErr) {
              throw stripeErr;
            }
          }
        }
      }
    }

    // Ajouter les frais de livraison (ajustés si code promo livraison appliqué)
    if (shippingAmountCents > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: shippingAmountCents < SHIPPING_COST_CENTS
              ? 'Livraison — Transport Schenker (promo appliquée)'
              : 'Livraison — Transport Schenker',
            images: [],
            metadata: {},
          },
          unit_amount: shippingAmountCents,
        },
        quantity: 1,
      });
    }

    // Créer la session de checkout Stripe
    const session = await stripe.checkout.sessions.create({
      payment_method_types: paymentMethod === 'klarna' ? ['klarna'] : ['card', 'link'],
      line_items: lineItems,
      mode: 'payment',
      success_url: `${origin}/commande/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/commande/annulee`,
      customer_email: customerInfo.email,
      billing_address_collection: 'auto',
      // Livraison offerte = France métropolitaine uniquement : Stripe n'accepte alors qu'une adresse en France
      shipping_address_collection: {
        allowed_countries: freeShippingFrance ? ['FR'] : [...STRIPE_ALLOWED_COUNTRIES],
      },
      ...(stripeCouponId ? { discounts: [{ coupon: stripeCouponId }] } : {}),
      metadata: {
        user_id: user?.id || `guest_${crypto.randomUUID()}`,
        customer_name: `${customerInfo.first_name} ${customerInfo.last_name}`,
        customer_phone: customerInfo.phone || '',
        shipping_address: customerInfo.address,
        shipping_address_line2: customerInfo.address_line2 || '',
        shipping_postal_code: customerInfo.postal_code,
        shipping_city: customerInfo.city,
        shipping_country: customerInfo.country,
        delivery_message: deliveryMessage || '',
        coupon_code: couponCodeUsed || '',
      },
      locale: 'fr',
    });

    // Sauvegarder les customizations en DB (les metadata Stripe sont trop petites)
    const customizationItems = normalizedItems
      .filter(item => item.customization && Object.keys(item.customization).length > 0)
      .map(item => ({ slug: item.slug, faces: item.customization }));

    if (customizationItems.length > 0) {
      const adminClient = getSupabaseAdminClient();
      if (adminClient) {
        await adminClient.from('pending_customizations').insert({
          stripe_session_id: session.id,
          data: customizationItems,
        });
      }
    }

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('Erreur checkout Stripe:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la création du paiement' },
      { status: 500 }
    );
  }
}
