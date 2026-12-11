// FUNNEL-7 (riga 88): i 5 € per prendere una richiesta, con la Checkout di
// Stripe (pagamento singolo, prezzo scritto qui: nessun prodotto da creare su
// Stripe). La richiesta resta tenuta per chi paga finché la Checkout vive; se
// al ritorno del pagamento l'ha già presa un'altra impresa, si rimborsa subito.
import { db, businessProfilesTable, authUsersTable, richiesteAcquistiTable, richiesteClientiTable } from "@workspace/db";
import { RICHIESTA_PREZZO_CENTS, RICHIESTE_RISERVA_MINUTI, haPrioritaRichieste } from "@workspace/config";
import { eq } from "drizzle-orm";
import { getUncachableStripeClient } from "../stripeClient.js";
import { logger } from "../lib/logger.js";
import { createNotification } from "../lib/notifications.js";
import { consegnaRichiesta, etichettaLavoro, liberaRiserva, segnaPresa, zonaRichiesta, type Richiesta } from "./inoltro.js";

export const TIPO_CHECKOUT_RICHIESTA = "richiesta_cliente";

/** Apre la Checkout da 5 € per una richiesta già tenuta per questa impresa. */
export async function checkoutRichiesta(r: Richiesta, userId: string, baseUrl: string): Promise<string> {
  try {
    // Tutto dentro il try: se Stripe non parte (chiave mancante, rete), la richiesta torna libera subito.
    const stripe = await getUncachableStripeClient();
    const [profilo] = await db.select({ stripeCustomerId: businessProfilesTable.stripeCustomerId }).from(businessProfilesTable).where(eq(businessProfilesTable.userId, userId));
    const [utente] = await db.select({ email: authUsersTable.email }).from(authUsersTable).where(eq(authUsersTable.id, userId));
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: RICHIESTA_PREZZO_CENTS,
            product_data: { name: `Richiesta di preventivo: ${etichettaLavoro(r.lavoro)}, ${zonaRichiesta(r)}` },
          },
        },
      ],
      // Un minuto in meno della riserva: la Checkout scade prima che la richiesta torni libera.
      expires_at: Math.floor(Date.now() / 1000) + (RICHIESTE_RISERVA_MINUTI - 1) * 60,
      success_url: `${baseUrl}/dashboard/richieste?pagata=${encodeURIComponent(r.id)}`,
      cancel_url: `${baseUrl}/dashboard/richieste`,
      metadata: { tipo: TIPO_CHECKOUT_RICHIESTA, richiestaId: r.id, userId },
      payment_intent_data: { metadata: { tipo: TIPO_CHECKOUT_RICHIESTA, richiestaId: r.id, userId } },
      ...(profilo?.stripeCustomerId ? { customer: profilo.stripeCustomerId } : utente?.email ? { customer_email: utente.email } : {}),
    });
    return session.url!;
  } catch (err) {
    await liberaRiserva(r.id, userId);
    throw err;
  }
}

type SessioneCheckout = {
  id?: string;
  payment_status?: string | null;
  payment_intent?: string | { id: string } | null;
  amount_total?: number | null;
  metadata?: Record<string, string> | null;
};

/**
 * Webhook `checkout.session.completed` di una richiesta. Idempotente: la riga
 * in richieste_acquisti (chiave = sessione) si scrive una volta sola.
 */
export async function pagamentoRichiestaCompletato(session: SessioneCheckout): Promise<"presa" | "rimborsata" | "ignorata"> {
  const richiestaId = session.metadata?.richiestaId;
  const userId = session.metadata?.userId;
  if (!session.id || !richiestaId || !userId || session.payment_status !== "paid") return "ignorata";

  const [nuova] = await db
    .insert(richiesteAcquistiTable)
    .values({ stripeSessionId: session.id, richiestaId, userId, importoCents: session.amount_total ?? RICHIESTA_PREZZO_CENTS, esito: "presa" })
    .onConflictDoNothing()
    .returning({ id: richiesteAcquistiTable.stripeSessionId });
  if (!nuova) return "ignorata";

  const [profilo] = await db.select({ subscriptionPlan: businessProfilesTable.subscriptionPlan, subscriptionStatus: businessProfilesTable.subscriptionStatus }).from(businessProfilesTable).where(eq(businessProfilesTable.userId, userId));
  if (await segnaPresa(richiestaId, userId, profilo ? haPrioritaRichieste(profilo) : false, { pagata: true })) {
    await consegnaRichiesta(richiestaId, userId).catch((err) => logger.error({ err, richiestaId }, "richieste: consegna dopo il pagamento non riuscita"));
    return "presa";
  }

  // Presa da un'altra impresa (o cancellata dal cliente) mentre si pagava: rimborso pieno.
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  let rimborsoId: string | null = null;
  try {
    const stripe = await getUncachableStripeClient();
    const rimborso = await stripe.refunds.create({ payment_intent: paymentIntent!, metadata: { tipo: TIPO_CHECKOUT_RICHIESTA, richiestaId } });
    rimborsoId = rimborso.id;
  } catch (err) {
    logger.error({ err, sessionId: session.id, richiestaId }, "richieste: RIMBORSO NON RIUSCITO, da fare a mano");
  }
  await db.update(richiesteAcquistiTable).set({ esito: "rimborsata", rimborsoId }).where(eq(richiesteAcquistiTable.stripeSessionId, session.id));
  const [r] = await db.select({ lavoro: richiesteClientiTable.lavoro }).from(richiesteClientiTable).where(eq(richiesteClientiTable.id, richiestaId));
  await createNotification({
    userId,
    type: "system",
    title: rimborsoId ? "Richiesta già presa: ti abbiamo rimborsato" : "Richiesta già presa: ti rimborsiamo noi",
    body: `${r ? etichettaLavoro(r.lavoro) + ": " : ""}un'altra impresa l'ha presa mentre pagavi. ${
      rimborsoId ? "I 5 € tornano sulla carta in pochi giorni." : "Il rimborso automatico non è partito: lo facciamo noi a mano e ti scriviamo appena è fatto."
    }`,
    link: "/dashboard/richieste",
  }).catch(() => {});
  return "rimborsata";
}
