import { NextRequest, NextResponse } from 'next/server';
import { resolveConfigVariantPrice } from '@/lib/config-variant';
import { headers } from 'next/headers';
import { stripe, hasStripeCredentials } from '@/lib/stripe';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from '@/lib/rate-limit';
import { getShippingCost, STRIPE_ALLOWED_COUNTRIES } from '@/lib/shipping';

type SessionBody = {
  productSlug: string;
  variantLabel?: string;
  quantity?: number;
  paymentMethod: 'klarna' | 'wallet';
};

/**
 * Crée une Session Stripe Checkout pour un achat express depuis la fiche produit :
 * - 'klarna' : paiement en plusieurs fois Klarna
 * - 'wallet' : carte / Apple Pay / Google Pay (proposés par Stripe Checkout selon l'appareil)
 *
 * Passer par Checkout garantit que le webhook (checkout.session.completed) crée la commande,
 * collecte l'adresse de livraison et envoie les emails.
 */
export async function POST(request: NextRequest) {
  try {
    const headersList = await headers();
    const clientIP = getClientIP(headersList);
    const { maxRequests, windowMs } = RATE_LIMIT_PRESETS.sensitive;

    if (!checkRateLimit(`express-session-${clientIP}`, maxRequests, windowMs)) {
      return NextResponse.json(
        { error: 'Trop de requêtes. Veuillez réessayer dans quelques instants.' },
        { status: 429 }
      );
    }

    if (!hasStripeCredentials() || !stripe) {
      return NextResponse.json({ error: 'Le paiement n\'est pas configuré.' }, { status: 503 });
    }

    const body: SessionBody = await request.json();
    const { productSlug, variantLabel, paymentMethod } = body;
    const quantity = Math.max(1, Math.min(99, Math.floor(body.quantity ?? 1)));

    if (!productSlug || typeof productSlug !== 'string') {
      return NextResponse.json({ error: 'Produit invalide' }, { status: 400 });
    }
    if (paymentMethod !== 'klarna' && paymentMethod !== 'wallet') {
      return NextResponse.json({ error: 'Méthode invalide' }, { status: 400 });
    }

    const supabase = await createClient();
    const productClient = getSupabaseAdminClient() ?? supabase;

    const { data: product, error } = await productClient
      .from('products')
      .select('slug, name, price, diameter, images, variants, configurations')
      .eq('slug', productSlug)
      .single();

    if (error || !product) {
      return NextResponse.json({ error: 'Produit introuvable' }, { status: 404 });
    }

    let price = Number(product.price);
    let itemName = product.name as string;

    if (variantLabel && Array.isArray(product.variants)) {
      const variant = (product.variants as Array<{ label: string; price: number }>).find(
        (v) => v.label === variantLabel,
      );
      if (variant && typeof variant.price === 'number' && variant.price > 0) {
        price = variant.price;
        itemName = `${itemName} — ${variantLabel}`;
      }
    }

    if (product.configurations && Object.keys(product.configurations).length > 0) {
      // Sans version reconnue, on refuse plutôt que de facturer un mauvais prix
      const configPrice = variantLabel
        ? resolveConfigVariantPrice(product.configurations, variantLabel, price, product.diameter)
        : null;
      if (configPrice === null) {
        return NextResponse.json({ error: 'Version introuvable, veuillez rafraîchir la page.' }, { status: 400 });
      }
      price = configPrice;
      itemName = `${product.name} — ${variantLabel}`;
    }

    if (!Number.isFinite(price) || price <= 0) {
      return NextResponse.json({ error: 'Prix invalide' }, { status: 400 });
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL || 'https://www.atelier-lbf.fr';
    const images = Array.isArray(product.images) ? product.images : [];
    const firstImage =
      typeof images[0] === 'string' ? images[0] : (images[0] as { src?: string })?.src ?? null;
    const absoluteImage = firstImage
      ? firstImage.startsWith('http')
        ? firstImage
        : `${origin}${firstImage.startsWith('/') ? '' : '/'}${firstImage}`
      : null;

    // Le pays n'est connu qu'une fois sur la page Stripe : si la livraison est offerte (seuil
    // atteint), on la réserve à la France métropolitaine en n'acceptant qu'une adresse en France.
    // Les clients étrangers passent par le panier, où les frais de port s'appliquent.
    const shippingCents = Math.round(getShippingCost(price * quantity, 'FR') * 100);
    const freeShippingFrance = shippingCents === 0;

    const session = await stripe.checkout.sessions.create({
      // 'card' inclut Apple Pay / Google Pay sur la page Stripe Checkout
      payment_method_types: paymentMethod === 'klarna' ? ['klarna'] : ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: itemName,
              images: absoluteImage ? [absoluteImage] : [],
              metadata: { slug: productSlug, ...(variantLabel ? { variant: variantLabel } : {}) },
            },
            unit_amount: Math.round(price * 100),
          },
          quantity,
        },
        ...(shippingCents > 0
          ? [
              {
                price_data: {
                  currency: 'eur',
                  product_data: { name: 'Livraison — Transport Schenker', images: [], metadata: {} },
                  unit_amount: shippingCents,
                },
                quantity: 1,
              },
            ]
          : []),
      ],
      success_url: `${origin}/commande/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/produits/${productSlug}`,
      billing_address_collection: 'auto',
      shipping_address_collection: {
        allowed_countries: freeShippingFrance ? ['FR'] : [...STRIPE_ALLOWED_COUNTRIES],
      },
      ...(freeShippingFrance
        ? {
            custom_text: {
              shipping_address: {
                message:
                  'Livraison offerte en France métropolitaine. Pour une livraison en Belgique, au Luxembourg ou en Allemagne, passez commande depuis le panier.',
              },
            },
          }
        : {}),
      phone_number_collection: { enabled: true },
      locale: 'fr',
      metadata: {
        express: 'true',
        product_slug: productSlug,
        ...(variantLabel ? { variant: variantLabel } : {}),
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error('Erreur express session:', err);
    return NextResponse.json(
      { error: 'Erreur lors de la création du paiement' },
      { status: 500 }
    );
  }
}
