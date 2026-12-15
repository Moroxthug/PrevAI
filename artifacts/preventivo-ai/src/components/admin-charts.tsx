// Grafici dell'admin, in un file a parte per tenere recharts (~105 kB gzip)
// fuori dal primo disegno: pages/admin.tsx li carica con lazy().
import {
  Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useLanguage } from "@/i18n/LanguageContext";

export function AdminGrowthChart({ quotesThisMonth, totalUsers }: { quotesThisMonth: number; totalUsers: number }) {
  const { t } = useLanguage();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={[
          { day: "Jun 1", preventivi: 12, utenti: 5 },
          { day: "Jun 5", preventivi: 18, utenti: 8 },
          { day: "Jun 10", preventivi: 15, utenti: 11 },
          { day: "Jun 15", preventivi: 29, utenti: 15 },
          { day: "Jun 20", preventivi: 38, utenti: 22 },
          { day: "Jun 25", preventivi: 45, utenti: 30 },
          { day: "Jun 30", preventivi: quotesThisMonth || 52, utenti: totalUsers || 35 },
        ]}
      >
        <defs>
          <linearGradient id="colorQuotes" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.2}/>
            <stop offset="95%" stopColor="#7C3AED" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
        <XAxis dataKey="day" stroke="#94A3B8" />
        <YAxis stroke="#94A3B8" />
        <Tooltip />
        <Area type="monotone" dataKey="preventivi" stroke="#7C3AED" strokeWidth={2} fillOpacity={1} fill="url(#colorQuotes)" name={t("admin.quotes")} />
        <Area type="monotone" dataKey="utenti" stroke="#0EA5E9" strokeWidth={2} fillOpacity={0} name={t("admin.registeredUsers")} />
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
