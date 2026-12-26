"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { t } from "@/lib/i18n";

const AXIS = { stroke: "transparent", tick: { fill: "#6b7587", fontSize: 11 } };
const GRID = "rgb(148 163 184 / 0.08)";
export const CHART_COLORS = ["#e5e5e5", "#2fc77a", "#e6d47a", "#a78bfa", "#f0525f", "#22d3ee", "#f472b6"];

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color?: string; payload?: { fill?: string } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-xl">
      {label && <div className="mb-1 text-muted-foreground">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
          <span className="text-foreground/80">{p.name}</span>
          <span className="nx-num ml-auto pl-3 font-medium">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TrendChart({ data, series, height = 220 }: { data: Record<string, string | number>[]; series: { key: string; label: string; color?: string }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color ?? CHART_COLORS[i]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color ?? CHART_COLORS[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...AXIS} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis {...AXIS} tickLine={false} allowDecimals={false} />
        <Tooltip content={<TooltipBox />} cursor={{ stroke: "rgb(148 163 184 / 0.2)" }} />
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? CHART_COLORS[i]} strokeWidth={2} fill={`url(#g-${s.key})`} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarsChart({ data, series, height = 220, stacked }: { data: Record<string, string | number>[]; series: { key: string; label: string; color?: string }[]; height?: number; stacked?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...AXIS} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
        <YAxis {...AXIS} tickLine={false} allowDecimals={false} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: "rgb(148 163 184 / 0.06)" }} />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color ?? CHART_COLORS[i]} radius={stacked ? 0 : [4, 4, 0, 0]} stackId={stacked ? "a" : undefined} maxBarSize={28} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ data, height = 200 }: { data: { name: string; value: number; color?: string }[]; height?: number }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <div className="flex items-center gap-6">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<TooltipBox />} />
            <Pie data={total ? data : [{ name: t("Keine Daten"), value: 1 }]} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" stroke="none" paddingAngle={total ? 2 : 0}>
              {(total ? data : [{ name: "", value: 1 }]).map((d, i) => (
                <Cell key={i} fill={total ? ((d as { color?: string }).color ?? CHART_COLORS[i % CHART_COLORS.length]) : "rgb(148 163 184 / 0.12)"} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="nx-num text-2xl font-semibold">{total}</div>
            <div className="text-[11px] text-muted-foreground">{t("Gesamt")}</div>
          </div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: d.color ?? CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="truncate text-muted-foreground">{d.name}</span>
            <span className="nx-num ml-auto font-medium">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
