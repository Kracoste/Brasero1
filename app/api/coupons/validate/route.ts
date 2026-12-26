import { NextRequest, NextResponse } from 'next/server';
import { getShippingCost, isShippingCoupon } from '@/lib/shipping';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * POST - Valider un code promo
 * Vérifie : actif, expiration, uses globaux, uses par email, montant minimum
 */
export async function POST(request: NextRequest) {
  try {
    // Rate limiting
    const clientIP = getClientIP(request.headers);
    if (!checkRateLimit(`coupon-validate-${clientIP}`, 3, 60000)) {
      return NextResponse.json(
        { error: 'Trop de tentatives' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { code, cartTotal, email } = body;

    if (!code || typeof code !== 'string') {
      return NextResponse.json(
        { error: 'Code requis' },
        { status: 400 }
      );
    }

    // Validation du cartTotal
    const total = Number(cartTotal);
    if (!Number.isFinite(total) || total < 0 || total > 1000000) {
      return NextResponse.json(
        { error: 'Montant du panier invalide' },
        { status: 400 }
      );
    }

    // Lecture via le client service : la table coupons n'est pas lisible publiquement
    // (sinon n'importe qui pourrait lister tous les codes promo).
    const supabase = getSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json({ valid: false, error: 'Service indisponible' }, { status: 503 });
    }

    // Récupérer le coupon
    const { data: coupon, error } = await supabase
      .from('coupons')
      .select('id, code, discount_type, discount_value, min_purchase_amount, max_uses, current_uses, max_uses_per_user, expires_at, is_active')
      .eq('code', code.toUpperCase())
      .eq('is_active', true)
      .single();

    if (error || !coupon) {
      return NextResponse.json(
        { valid: false, error: 'Code invalide' },
        { status: 200 }
      );
    }

    // Vérifier l'expiration
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return NextResponse.json(
        { valid: false, error: 'Code expiré' },
        { status: 200 }
      );
    }

    // Vérifier les utilisations globales
    if (coupon.max_uses && coupon.current_uses >= coupon.max_uses) {
      return NextResponse.json(
        { valid: false, error: 'Code épuisé' },
        { status: 200 }
      );
    }

    // Vérifier la limite par utilisateur (par email)
    if (coupon.max_uses_per_user && email && typeof email === 'string') {
      const adminClient = getSupabaseAdminClient();
      if (adminClient) {
        const { count } = await adminClient
          .from('coupon_uses')
          .select('*', { count: 'exact', head: true })
          .eq('coupon_id', coupon.id)
          .eq('email', email.toLowerCase().trim());

        if (count !== null && count >= coupon.max_uses_per_user) {
          return NextResponse.json(
            { valid: false, error: 'Vous avez déjà utilisé ce code promo' },
            { status: 200 }
          );
        }
      }
    }

    // Vérifier le montant minimum
    if (coupon.min_purchase_amount && total < coupon.min_purchase_amount) {
      return NextResponse.json(
        {
          valid: false,
          error: `Minimum d'achat: ${coupon.min_purchase_amount} €`,
        },
        { status: 200 }
      );
    }

    // Calculer la réduction
    // Frais de port réels de ce panier (0 si livraison déjà offerte) — voir lib/shipping.ts
    const SHIPPING_COST = getShippingCost(total, typeof body?.country === 'string' ? body.country : undefined);
    if (isShippingCoupon(coupon.discount_type) && SHIPPING_COST === 0) {
      return NextResponse.json(
        { valid: false, error: 'La livraison est déjà offerte pour cette commande' },
        { status: 200 }
      );
    }
    let discount = 0;
    if (coupon.discount_type === 'percentage') {
      discount = (total * coupon.discount_value) / 100;
      discount = Math.min(discount, total);
    } else if (coupon.discount_type === 'fixed') {
      discount = Math.min(coupon.discount_value, total);
    } else if (coupon.discount_type === 'free_shipping') {
      discount = SHIPPING_COST;
    } else if (coupon.discount_type === 'shipping_discount') {
      discount = Math.min(coupon.discount_value, SHIPPING_COST);
    } else if (coupon.discount_type === 'shipping_percent') {
      discount = (SHIPPING_COST * coupon.discount_value) / 100;
      discount = Math.min(discount, SHIPPING_COST);
    }

    return NextResponse.json({
      valid: true,
      discount,
      discountType: coupon.discount_type,
      discountValue: coupon.discount_value,
      newTotal: total - discount,
    });
  } catch (error) {
    console.error('[Coupon API] Error:', error);
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    );
  }
}
