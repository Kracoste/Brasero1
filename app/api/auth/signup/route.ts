import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { devError } from '@/lib/supabase/utils';
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from '@/lib/rate-limit';

const MAX = 200;
const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX) : '');

function safeSameOriginUrl(value: unknown, requestUrl: string): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const target = new URL(value, requestUrl);
    return target.origin === new URL(requestUrl).origin ? target.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  try {
    const clientIP = getClientIP(request.headers);
    const { maxRequests, windowMs } = RATE_LIMIT_PRESETS.sensitive;
    if (!checkRateLimit(`signup-${clientIP}`, maxRequests, windowMs)) {
      return NextResponse.json({ error: 'Trop de tentatives, réessayez plus tard' }, { status: 429 });
    }

    const body = await request.json();
    const email = str(body.email).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const client_type = str(body.client_type) || 'particulier';
    const civilite = str(body.civilite);
    const prenom = str(body.prenom);
    const nom = str(body.nom);
    const phone = str(body.phone);
    const address = str(body.address);
    const address_line2 = str(body.address_line2);
    const postal_code = str(body.postal_code);
    const city = str(body.city);
    const country = str(body.country) || 'France';
    // Le lien de confirmation ne doit renvoyer que vers notre propre site (pas de redirection vers un site tiers)
    const emailRedirectTo = safeSameOriginUrl(body.emailRedirectTo, request.url);

    if (!email || !password || !prenom || !nom || !address || !postal_code || !city) {
      return NextResponse.json({ error: 'Champs obligatoires manquants' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: {
          client_type,
          civilite,
          prenom,
          nom,
          full_name: `${prenom} ${nom}`,
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const userId = data.user?.id;
    if (userId) {
      const admin = getSupabaseAdminClient();
      if (admin) {
        // Profil
        await admin.from('profiles').upsert({
          id: userId,
          email,
          first_name: prenom,
          last_name: nom,
          phone: phone || null,
          address,
          address_line2: address_line2 || null,
          postal_code,
          city,
          country,
          updated_at: new Date().toISOString(),
        });
        // Adresse par défaut dans le carnet
        await admin.from('user_addresses').insert({
          user_id: userId,
          label: 'Adresse principale',
          first_name: prenom,
          last_name: nom,
          phone: phone || null,
          address,
          address_line2: address_line2 || null,
          postal_code,
          city,
          country,
          is_default: true,
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    devError('signup route:', err);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
