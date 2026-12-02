import { NextResponse } from "next/server";
import Stripe from "stripe";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

const Body = z.object({
  tier: z.enum(["starter", "pro", "elite"]),
  method: z.enum(["card", "mpesa", "emola"]).default("card"),
});

const PRICE_ENV: Record<string, string | undefined> = {
  starter: process.env.STRIPE_PRICE_STARTER_MONTHLY,
  pro: process.env.STRIPE_PRICE_PRO_MONTHLY,
  elite: process.env.STRIPE_PRICE_ELITE_MONTHLY,
};

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Plano inválido." }, { status: 400 });
  const { tier, method } = parsed.data;

  if (method !== "card")
    return NextResponse.json(
      {
        error:
          "Pagamento por M-Pesa e e-Mola em validação com o agregador. Por agora usa cartão ou fala connosco.",
      },
      { status: 501 },
    );

  const key = process.env.STRIPE_SECRET_KEY;
  const price = PRICE_ENV[tier];
  // Modo demo (sem Supabase): o cliente ativa o plano localmente, só para explorar.
  if (!isSupabaseConfigured) return NextResponse.json({ demo: true, tier });
  // Produção sem Stripe configurado: nunca "ativar" um plano que não foi pago.
  if (!key || !price)
    return NextResponse.json(
      { error: "Os pagamentos ainda não estão ativos. Durante o lançamento, o trial dá acesso a tudo — avisamos quando abrirem." },
      { status: 503 },
    );

  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Entra na tua conta para subscrever." }, { status: 401 });

  const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const stripe = new Stripe(key);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    customer_email: user.email ?? undefined,
    client_reference_id: user.id,
    metadata: { user_id: user.id, tier },
    subscription_data: { metadata: { user_id: user.id, tier } },
    allow_promotion_codes: true,
    success_url: `${site}/app/definicoes?pagamento=sucesso`,
    cancel_url: `${site}/app/definicoes?pagamento=cancelado`,
  });
  return NextResponse.json({ url: session.url });
}
