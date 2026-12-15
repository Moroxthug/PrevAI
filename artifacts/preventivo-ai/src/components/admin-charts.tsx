// Grafici dell'admin, in un file a parte per tenere recharts (~105 kB gzip)
// fuori dal primo disegno: pages/admin.tsx li carica con lazy().
import {
  Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useLanguage } from "@/i18n/LanguageContext";

export type GiornoCrescita = { giorno: string; preventivi: number; utenti: number };

/** "2026-12-15" → "15/12" */
const giornoMese = (g: string) => `${g.slice(8, 10)}/${g.slice(5, 7)}`;

/** Nuovi preventivi e nuovi iscritti di ogni giorno: numeri veri da /api/admin/metrics. */
export function AdminGrowthChart({ data }: { data: GiornoCrescita[] }) {
  const { t } = useLanguage();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="colorQuotes" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.2}/>
            <stop offset="95%" stopColor="#7C3AED" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
        <XAxis dataKey="giorno" stroke="#94A3B8" tickFormatter={giornoMese} minTickGap={24} />
        <YAxis stroke="#94A3B8" allowDecimals={false} width={32} />
        <Tooltip labelFormatter={(g) => giornoMese(String(g))} />
        <Legend iconType="plainline" />
        <Area type="linear" dataKey="preventivi" stroke="#7C3AED" strokeWidth={2} fillOpacity={1} fill="url(#colorQuotes)" name={t("admin.newQuotes")} />
        <Area type="linear" dataKey="utenti" stroke="#0EA5E9" strokeWidth={2} fillOpacity={0} name={t("admin.newUsers")} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function AdminGscTrendChart({ data }: { data: { day: string; clicks: number; impressions: number }[] }) {
  const { t } = useLanguage();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
        <XAxis dataKey="day" stroke="#94A3B8" />
        <YAxis yAxisId="left" stroke="#7C3AED" />
        <YAxis yAxisId="right" orientation="right" stroke="#0EA5E9" />
        <Tooltip />
        <Line yAxisId="left" type="monotone" dataKey="clicks" stroke="#7C3AED" strokeWidth={2} name={t("admin.clicks")} dot={false} />
        <Line yAxisId="right" type="monotone" dataKey="impressions" stroke="#0EA5E9" strokeWidth={2} name={t("admin.impressions")} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
