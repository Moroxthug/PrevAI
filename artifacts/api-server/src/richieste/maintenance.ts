// FUNNEL-2: le richieste dei clienti finali si cancellano da sole dopo 90 giorni.
import { db, richiesteClientiTable } from "@workspace/db";
import { lt } from "drizzle-orm";
import { riprovaRichiesteInAttesa } from "./inoltro.js";

export async function runRichiesteMaintenance(now = new Date()): Promise<{ cancellate: number; riprovate: number; inoltrate: number }> {
  const righe = await db.delete(richiesteClientiTable).where(lt(richiesteClientiTable.eliminaDopo, now)).returning({ id: richiesteClientiTable.id });
  // FUNNEL-3: chi aveva chiesto "avvisatemi" e non aveva trovato imprese riprova.
  const attesa = await riprovaRichiesteInAttesa();
  return { cancellate: righe.length, ...attesa };
}
