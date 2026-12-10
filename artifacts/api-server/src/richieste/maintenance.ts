// FUNNEL-2: le richieste dei clienti finali si cancellano da sole dopo 90 giorni.
import { db, richiesteClientiTable } from "@workspace/db";
import { lt } from "drizzle-orm";

export async function runRichiesteMaintenance(now = new Date()): Promise<{ cancellate: number }> {
  const righe = await db.delete(richiesteClientiTable).where(lt(richiesteClientiTable.eliminaDopo, now)).returning({ id: richiesteClientiTable.id });
  return { cancellate: righe.length };
}
