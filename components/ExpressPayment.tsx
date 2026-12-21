'use client';

import { useEffect, useState } from 'react';
import type { Product } from '@/lib/schema';

type ExpressPaymentProps = {
  product: Product;
  variantLabel?: string;
  quantity?: number;
  disabled?: boolean;
};

type Wallet = 'apple' | 'google' | null;
type ExpressMethod = 'wallet' | 'klarna';

/**
 * Détecte le wallet natif probable de l'appareil (iOS → Apple Pay, Android → Google Pay).
 * Sur desktop on n'affiche pas de bouton wallet.
 */
function useWallet(): Wallet {
  const [wallet, setWallet] = useState<Wallet>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) setWallet('apple');
    else if (/Android/i.test(ua)) setWallet('google');
  }, []);
  return wallet;
}

/**
 * Achat express depuis la fiche produit.
 *
 * Les deux boutons redirigent vers une session Stripe Checkout (Apple Pay / Google Pay
 * y sont proposés en premier sur mobile). Aucun paiement n'est préparé tant que le
 * client n'a pas cliqué, et la commande est créée par le webhook checkout.session.completed.
 */
export function ExpressPayment({ product, variantLabel, quantity = 1, disabled = false }: ExpressPaymentProps) {
  const wallet = useWallet();
  const [loading, setLoading] = useState<ExpressMethod | null>(null);
  const [error, setError] = useState<string | null>(null);

  const available = !product.onDemand;
  if (!available) return null;

  const startCheckout = async (paymentMethod: ExpressMethod) => {
    if (disabled || loading) return;
    setLoading(paymentMethod);
    setError(null);
    try {
      const res = await fetch('/api/checkout/express/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: product.slug,
          variantLabel,
          quantity,
          paymentMethod,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Erreur lors du paiement');
      }
      const { url } = await res.json();
      if (!url) throw new Error('Lien de paiement indisponible');
      window.location.href = url;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lors du paiement');
      setLoading(null);
    }
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.25em] text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        <span>ou</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Apple Pay / Google Pay — mobile uniquement, via Stripe Checkout */}
      {wallet && (
        <button
          type="button"
          onClick={() => startCheckout('wallet')}
          disabled={disabled || loading !== null}
          className="w-full flex items-center justify-center gap-2 px-8 py-3 text-sm font-medium transition bg-black text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ minHeight: '48px' }}
        >
          {loading === 'wallet'
            ? 'Redirection…'
            : wallet === 'apple'
              ? 'Payer avec Apple Pay'
              : 'Payer avec Google Pay'}
        </button>
      )}

      {/* Klarna — mobile + desktop */}
      <button
        type="button"
        onClick={() => startCheckout('klarna')}
        disabled={disabled || loading !== null}
        className="w-full flex items-center justify-center gap-2 px-8 py-3 text-xs sm:text-sm font-medium tracking-[0.15em] uppercase transition border border-slate-300 bg-white text-slate-700 hover:border-slate-900 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ minHeight: '48px' }}
      >
        {loading === 'klarna' ? (
          'Redirection…'
        ) : (
          <>
            Payer en plusieurs fois
            <span className="text-[10px] tracking-normal text-slate-500 normal-case ml-1">avec Klarna</span>
          </>
        )}
      </button>

      {disabled && (
        <p className="text-xs text-slate-500 text-center">Sélection incomplète</p>
      )}
      {error && (
        <p className="text-xs text-red-600 text-center">{error}</p>
      )}
    </div>
  );
}
