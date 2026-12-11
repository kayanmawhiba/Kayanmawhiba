"use client";
/** رسوم المؤشرات: سلسلة واحدة لكل رسم (لون واحد للمقدار)، تلميح عند المرور، وشبكة خافتة */
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area } from "recharts";

const AXIS = { fontSize: 11, fill: "var(--muted)" };
const tooltipStyle = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--ink)", fontSize: 12 };

export function TrendChart({ data, label }: { data: { x: string; y: number }[]; label: string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">لا توجد بيانات في الفترة المحددة</p>;
  return (
    <div className="h-64" dir="ltr">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563EB" stopOpacity={0.25} /><stop offset="1" stopColor="#2563EB" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="x" tick={AXIS} tickLine={false} axisLine={false} reversed />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} orientation="right" />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v as number, label]} cursor={{ stroke: "var(--muted)", strokeDasharray: 3 }} />
          <Area type="monotone" dataKey="y" stroke="#2563EB" strokeWidth={2} fill="url(#ga)" dot={{ r: 3, fill: "#2563EB", strokeWidth: 0 }} activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({ data, label, color = "#0E9FB0", horizontal }: { data: { x: string; y: number }[]; label: string; color?: string; horizontal?: boolean }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">لا توجد بيانات</p>;
  return (
    <div style={{ height: horizontal ? Math.max(160, data.length * 36) : 256 }} dir="ltr">
      <ResponsiveContainer>
        {horizontal ? (
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }} barCategoryGap={6}>
            <CartesianGrid horizontal={false} stroke="var(--line)" />
            <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} reversed />
            <YAxis type="category" dataKey="x" tick={{ ...AXIS, fill: "var(--ink)" }} width={170} tickFormatter={(v: string) => (v.length > 24 ? v.slice(0, 23) + "…" : v)} tickLine={false} axisLine={false} orientation="right" />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v as number, label]} cursor={{ fill: "var(--surface-2)" }} />
            <Bar dataKey="y" fill={color} radius={[4, 0, 0, 4]} maxBarSize={22} />
          </BarChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="x" tick={AXIS} tickLine={false} axisLine={false} reversed interval={0} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} orientation="right" />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v as number, label]} cursor={{ fill: "var(--surface-2)" }} />
            <Bar dataKey="y" fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
