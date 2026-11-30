import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

// Webhook do Stripe: única via de escrita em subscriptions e profiles.tier (service role, só no servidor).
export async function POST(req: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !secret || !serviceKey || !url) return new Response("Billing não configurado", { status: 501 });

  const stripe = new Stripe(key);
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("Sem assinatura", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return new Response("Assinatura inválida", { status: 400 });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const applySubscription = async (sub: Stripe.Subscription) => {
    const userId = sub.metadata?.user_id;
    const tier = sub.metadata?.tier as "starter" | "pro" | "elite" | undefined;
    if (!userId || !tier) return;
    const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end
      ?? sub.items?.data?.[0]?.current_period_end;
    await admin.from("subscriptions").upsert(
      {
        user_id: userId,
        tier,
        status: sub.status,
        provider: "stripe",
        provider_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
        provider_subscription_id: sub.id,
        current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      },
      { onConflict: "provider_subscription_id" },
    );
    const active = ["active", "trialing", "past_due"].includes(sub.status);
    await admin.from("profiles").update({ tier: active ? tier : "starter" }).eq("id", userId);
  };

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await applySubscription(event.data.object as Stripe.Subscription);
      break;
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.subscription) {
        const sub = await stripe.subscriptions.retrieve(
          typeof s.subscription === "string" ? s.subscription : s.subscription.id,
        );
        await applySubscription(sub);
      }
      break;
    }
  }
  return Response.json({ received: true });
}
