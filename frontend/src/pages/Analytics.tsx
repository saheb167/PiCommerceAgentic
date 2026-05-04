'use client';

import { useMemo, useState } from 'react';
import {
  Smartphone,
  MessageCircle,
  Radio as RadioIcon,
  Volume2,
  Mail,
  Trophy,
  IndianRupee,
  Users,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  Calendar,
  Megaphone,
  Filter as FilterIcon,
} from 'lucide-react';
import { usePhaseData } from '@/hooks/usePhaseData';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { cn } from '@/components/ui';
import {
  CHANNEL_ANALYTICS,
  rowMetrics,
  type AnalyticsChannelRow,
  type AnalyticsChannelId,
} from '@/data/mock/channelAnalytics';

/**
 * /analytics — Channel Analytics
 *
 * Five-channel mix view: KPI tiles, conversion + ROI bar charts, breakdown
 * table, and an auto-generated AI summary panel.
 */

const CHANNEL_META: Record<
  AnalyticsChannelId,
  { icon: LucideIcon; iconClass: string }
> = {
  sms: { icon: Smartphone, iconClass: 'text-amber-600 bg-amber-50' },
  whatsapp: { icon: MessageCircle, iconClass: 'text-emerald-600 bg-emerald-50' },
  rcs: { icon: RadioIcon, iconClass: 'text-violet-600 bg-violet-50' },
  ai_voice: { icon: Volume2, iconClass: 'text-cyan bg-cyan/10' },
  email: { icon: Mail, iconClass: 'text-rose-600 bg-rose-50' },
};

function fmtINR(n: number): string {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${n.toFixed(0)}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString('en-IN');
}

type EnrichedRow = AnalyticsChannelRow & {
  convRate: number;
  roi: number;
  deliveryRate: number;
  openRate: number;
};

type TimePeriod = '7d' | '30d' | '90d' | 'mtd' | 'all';
const TIME_PERIODS: Array<{ id: TimePeriod; label: string }> = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'mtd', label: 'Month to date' },
  { id: 'all', label: 'All time' },
];

/**
 * Mock filter dampening — when the user picks a narrower time window or a
 * subset of campaigns/segments, scale all channel metrics by a deterministic
 * factor so the page visibly responds. Real implementation would re-query
 * the analytics warehouse with the filter.
 */
function timeScale(p: TimePeriod): number {
  switch (p) {
    case '7d': return 0.22;
    case '30d': return 0.7;
    case '90d': return 1.4;
    case 'mtd': return 0.55;
    case 'all': return 1;
  }
}

export function Analytics() {
  const { campaigns, segments } = usePhaseData();
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('30d');
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<Set<string>>(new Set());
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<Set<string>>(new Set());

  // Universe of campaigns / segments offered in the filter dropdowns
  const allCampaigns = campaigns;
  const allSegments = segments;

  const enriched: EnrichedRow[] = useMemo(() => {
    // Scale by time period; further dampen by the share of campaigns + segments selected
    const ts = timeScale(timePeriod);
    const cFrac = selectedCampaignIds.size === 0 ? 1 : selectedCampaignIds.size / Math.max(1, allCampaigns.length);
    const sFrac = selectedSegmentIds.size === 0 ? 1 : selectedSegmentIds.size / Math.max(1, allSegments.length);
    const scale = ts * cFrac * sFrac;
    return CHANNEL_ANALYTICS.map((r) => {
      const scaled: AnalyticsChannelRow = {
        ...r,
        sent: Math.round(r.sent * scale),
        delivered: Math.round(r.delivered * scale),
        opened: Math.round(r.opened * scale),
        converted: Math.round(r.converted * scale),
        cost: Math.round(r.cost * scale),
        revenue: Math.round(r.revenue * scale),
      };
      return { ...scaled, ...rowMetrics(scaled) };
    });
  }, [timePeriod, selectedCampaignIds, selectedSegmentIds, allCampaigns.length, allSegments.length]);

  function toggleCampaign(id: string) {
    setSelectedCampaignIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleSegment(id: string) {
    setSelectedSegmentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function clearFilters() {
    setTimePeriod('30d');
    setSelectedCampaignIds(new Set());
    setSelectedSegmentIds(new Set());
  }

  const filtersActive =
    timePeriod !== '30d' || selectedCampaignIds.size > 0 || selectedSegmentIds.size > 0;

  // Best of each metric — used to surface "Best" badges and AI summary callouts.
  const bestConvRow = useMemo(
    () => enriched.reduce((a, b) => (a.convRate >= b.convRate ? a : b)),
    [enriched],
  );
  const bestRoiRow = useMemo(
    () => enriched.reduce((a, b) => (a.roi >= b.roi ? a : b)),
    [enriched],
  );
  const mostSentRow = useMemo(
    () => enriched.reduce((a, b) => (a.sent >= b.sent ? a : b)),
    [enriched],
  );
  const lowestEngagementRow = useMemo(
    () => enriched.reduce((a, b) => (a.openRate <= b.openRate ? a : b)),
    [enriched],
  );

  // Aggregate stats for the AI summary footer
  const totals = useMemo(() => {
    const sent = enriched.reduce((s, r) => s + r.sent, 0);
    const converted = enriched.reduce((s, r) => s + r.converted, 0);
    const cost = enriched.reduce((s, r) => s + r.cost, 0);
    const revenue = enriched.reduce((s, r) => s + r.revenue, 0);
    return {
      sent,
      converted,
      cost,
      revenue,
      convRate: sent > 0 ? (converted / sent) * 100 : 0,
      roi: cost > 0 ? revenue / cost : 0,
    };
  }, [enriched]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Channel Analytics"
        subtitle="How each channel is performing across reach, conversion, and ROI."
      />

      {/* Filter bar — time period · campaigns · segments */}
      <FilterBar
        timePeriod={timePeriod}
        onChangeTimePeriod={setTimePeriod}
        campaigns={allCampaigns.map((c) => ({ id: c.id, name: c.name }))}
        segments={allSegments.map((s) => ({ id: s.id, name: s.name }))}
        selectedCampaignIds={selectedCampaignIds}
        selectedSegmentIds={selectedSegmentIds}
        onToggleCampaign={toggleCampaign}
        onToggleSegment={toggleSegment}
        onClear={clearFilters}
        filtersActive={filtersActive}
      />

      {/* 5-channel KPI tiles */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {enriched.map((r) => (
          <ChannelKpiTile key={r.id} row={r} isBestRoi={r.id === bestRoiRow.id} />
        ))}
      </section>

      {/* Two bar charts side-by-side */}
      <section className="grid gap-4 lg:grid-cols-2">
        <ChartPanel title="Conversion rate by channel" subtitle="Higher is better">
          <BarChartView
            data={enriched.map((r) => ({ name: r.name, value: r.convRate }))}
            unit="%"
            highlightName={bestConvRow.name}
            colour="#10B981"
            highlightColour="#047857"
          />
        </ChartPanel>

        <ChartPanel title="ROI by channel" subtitle="Revenue ÷ cost">
          <BarChartView
            data={enriched.map((r) => ({ name: r.name, value: r.roi }))}
            unit="x"
            highlightName={bestRoiRow.name}
            colour="#00BAF2"
            highlightColour="#0086B0"
          />
        </ChartPanel>
      </section>

      {/* Detailed breakdown */}
      <section className="overflow-hidden rounded-2xl bg-surface ring-1 ring-border-subtle">
        <div className="border-b border-border-subtle px-5 py-4">
          <h3 className="text-base font-semibold text-text-primary">Detailed breakdown</h3>
          <p className="text-xs text-text-secondary">
            Per-channel volumes, costs, and conversion rates. Best-converting channel highlighted.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-sunken">
              <tr className="text-left text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
                <th className="px-4 py-2.5">Channel</th>
                <th className="px-3 py-2.5 text-right">Sent</th>
                <th className="px-3 py-2.5 text-right">Delivered</th>
                <th className="px-3 py-2.5 text-right">Opened</th>
                <th className="px-3 py-2.5 text-right">Converted</th>
                <th className="px-3 py-2.5 text-right">Cost</th>
                <th className="px-4 py-2.5 text-right">Conv. rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {enriched.map((r) => {
                const isBestConv = r.id === bestConvRow.id;
                const meta = CHANNEL_META[r.id];
                const Icon = meta.icon;
                return (
                  <tr
                    key={r.id}
                    className={cn('text-text-primary', isBestConv ? 'bg-emerald-50/60' : '')}
                  >
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={cn(
                            'flex h-7 w-7 items-center justify-center rounded-md',
                            meta.iconClass,
                          )}
                        >
                          <Icon size={14} />
                        </span>
                        <span className="font-semibold">{r.name}</span>
                        {isBestConv && (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700">
                            Best
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono">{fmtNum(r.sent)}</td>
                    <td className="px-3 py-3 text-right font-mono">{fmtNum(r.delivered)}</td>
                    <td className="px-3 py-3 text-right font-mono">{fmtNum(r.opened)}</td>
                    <td className="px-3 py-3 text-right font-mono">{fmtNum(r.converted)}</td>
                    <td className="px-3 py-3 text-right font-mono text-text-secondary">
                      {fmtINR(r.cost)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={cn('font-mono font-semibold', isBestConv && 'text-emerald-700')}>
                        {r.convRate.toFixed(2)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* AI Summary */}
      <AISummary
        bestConvRow={bestConvRow}
        bestRoiRow={bestRoiRow}
        mostSentRow={mostSentRow}
        lowestEngagementRow={lowestEngagementRow}
        totals={totals}
      />
    </div>
  );
}

/* ─── Channel KPI tile ─────────────────────────────────────────────────── */

function ChannelKpiTile({
  row,
  isBestRoi,
}: {
  row: EnrichedRow;
  isBestRoi: boolean;
}) {
  const meta = CHANNEL_META[row.id];
  const Icon = meta.icon;
  return (
    <div
      className={cn(
        'rounded-xl border bg-surface p-4',
        isBestRoi ? 'border-amber-300 ring-2 ring-amber-200/50' : 'border-border-subtle',
      )}
    >
      <div className="flex items-start justify-between">
        <span className="inline-flex items-center gap-2">
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-md', meta.iconClass)}>
            <Icon size={14} />
          </span>
          <span className="text-sm font-semibold text-text-primary">{row.name}</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
          ROI
        </span>
      </div>

      <div className="mt-3 flex items-baseline justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-text-tertiary">Conv. rate</p>
          <p className="text-2xl font-semibold text-text-primary tabular-nums">
            {row.convRate.toFixed(1)}%
          </p>
        </div>
        <p className="text-xl font-semibold text-text-primary tabular-nums">
          {row.roi.toFixed(1)}
          <span className="text-sm font-normal text-text-secondary">x</span>
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border-subtle pt-2 text-[11px]">
        <div>
          <p className="text-text-tertiary">Sent</p>
          <p className="font-mono text-text-primary">{fmtNum(row.sent)}</p>
        </div>
        <div className="text-right">
          <p className="text-text-tertiary">Converted</p>
          <p className="font-mono text-text-primary">{fmtNum(row.converted)}</p>
        </div>
        <div>
          <p className="text-text-tertiary">Cost</p>
          <p className="font-mono text-text-secondary">{fmtINR(row.cost)}</p>
        </div>
        <div className="text-right">
          <p className="text-text-tertiary">Revenue</p>
          <p className="font-mono text-emerald-700">{fmtINR(row.revenue)}</p>
        </div>
      </div>
    </div>
  );
}

/* ─── Chart panel + bar chart ──────────────────────────────────────────── */

function ChartPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-surface ring-1 ring-border-subtle p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        <p className="text-[11px] text-text-tertiary">{subtitle}</p>
      </div>
      <div className="h-56">{children}</div>
    </div>
  );
}

function BarChartView({
  data,
  unit,
  highlightName,
  colour,
  highlightColour,
}: {
  data: Array<{ name: string; value: number }>;
  unit: '%' | 'x';
  highlightName?: string;
  colour: string;
  highlightColour: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#F3F4F6" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 11, fill: '#6B7280' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#6B7280' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => (unit === '%' ? `${v}%` : `${v}x`)}
        />
        <Tooltip
          cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          formatter={(v) => {
            const n = typeof v === 'number' ? v : Number(v);
            return [unit === '%' ? `${n.toFixed(2)}%` : `${n.toFixed(1)}x`, ''];
          }}
          contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }}
        />
        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
          {data.map((entry) => (
            <Cell
              key={entry.name}
              fill={entry.name === highlightName ? highlightColour : colour}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ─── AI Summary ──────────────────────────────────────────────────────── */

function AISummary({
  bestConvRow,
  bestRoiRow,
  mostSentRow,
  lowestEngagementRow,
  totals,
}: {
  bestConvRow: EnrichedRow;
  bestRoiRow: EnrichedRow;
  mostSentRow: EnrichedRow;
  lowestEngagementRow: EnrichedRow;
  totals: { sent: number; converted: number; cost: number; revenue: number; convRate: number; roi: number };
}) {
  return (
    <section className="overflow-hidden rounded-2xl bg-surface ring-1 ring-border-subtle">
      <div className="flex items-start gap-3 border-b border-border-subtle px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-violet-50 text-violet-600">
          <Sparkles size={15} />
        </div>
        <div>
          <h3 className="text-base font-semibold text-text-primary">AI Summary</h3>
          <p className="text-xs text-text-secondary">
            Auto-generated read of your channel mix — what's working, what to watch.
          </p>
        </div>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <InsightCard
          tone="gold"
          icon={Trophy}
          title={`${bestConvRow.name} leads on conversion`}
          body={`${bestConvRow.name} is converting at ${bestConvRow.convRate.toFixed(2)}% — the highest of all channels. Worth using it for high-value cohorts where the cost-per-conversion is justified.`}
        />
        <InsightCard
          tone="yellow"
          icon={IndianRupee}
          title={`${bestRoiRow.name} returns the most per rupee`}
          body={`At ${bestRoiRow.roi.toFixed(1)}× ROI, ${bestRoiRow.name} is the most efficient channel right now. Consider widening its share of the channel mix for cost-sensitive campaigns.`}
        />
        <InsightCard
          tone="blue"
          icon={Users}
          title={`${mostSentRow.name} is reaching the most users`}
          body={`${fmtNum(mostSentRow.sent)} contacts reached this period. Good for awareness, but ${mostSentRow.convRate.toFixed(2)}% conversion suggests pairing with a higher-intent channel.`}
        />
        <InsightCard
          tone="red"
          icon={AlertTriangle}
          title={`${lowestEngagementRow.name} engagement is trailing`}
          body={`Open rate sits at ${lowestEngagementRow.openRate.toFixed(1)}% — well below the channel mix. Consider testing new content variants or shifting volume to a stronger channel.`}
        />
      </div>

      <div className="grid gap-4 border-t border-border-subtle bg-surface-sunken px-5 py-4 sm:grid-cols-4">
        <SummaryStat label="Total sent" value={fmtNum(totals.sent)} />
        <SummaryStat label="Total converted" value={fmtNum(totals.converted)} />
        <SummaryStat label="Total spend" value={fmtINR(totals.cost)} />
        <SummaryStat label="Overall ROI" value={`${totals.roi.toFixed(1)}x`} tone="positive" />
      </div>
    </section>
  );
}

const TONE_STYLES: Record<
  'gold' | 'yellow' | 'blue' | 'red',
  { card: string; iconBg: string; iconText: string; titleText: string }
> = {
  gold: {
    card: 'border-amber-200 bg-amber-50/60',
    iconBg: 'bg-amber-100',
    iconText: 'text-amber-700',
    titleText: 'text-amber-900',
  },
  yellow: {
    card: 'border-yellow-200 bg-yellow-50/60',
    iconBg: 'bg-yellow-100',
    iconText: 'text-yellow-700',
    titleText: 'text-yellow-900',
  },
  blue: {
    card: 'border-cyan/30 bg-cyan/5',
    iconBg: 'bg-cyan/15',
    iconText: 'text-cyan',
    titleText: 'text-text-primary',
  },
  red: {
    card: 'border-rose-200 bg-rose-50/60',
    iconBg: 'bg-rose-100',
    iconText: 'text-rose-700',
    titleText: 'text-rose-900',
  },
};

function InsightCard({
  tone,
  icon: Icon,
  title,
  body,
}: {
  tone: 'gold' | 'yellow' | 'blue' | 'red';
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  const s = TONE_STYLES[tone];
  return (
    <article className={cn('rounded-xl border p-3.5', s.card)}>
      <div className="flex items-start gap-2.5">
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md', s.iconBg, s.iconText)}>
          <Icon size={15} />
        </span>
        <div>
          <p className={cn('text-sm font-semibold leading-snug', s.titleText)}>{title}</p>
          <p className="mt-1 text-[11px] leading-snug text-text-secondary">{body}</p>
        </div>
      </div>
    </article>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive';
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-text-tertiary flex items-center gap-1">
        {label}
        {tone === 'positive' && <TrendingUp size={10} className="text-emerald-600" />}
      </p>
      <p
        className={cn(
          'mt-0.5 text-lg font-semibold tabular-nums',
          tone === 'positive' ? 'text-emerald-700' : 'text-text-primary',
        )}
      >
        {value}
      </p>
    </div>
  );
}

/* ─── FilterBar ─────────────────────────────────────────────────────── */

interface FilterBarProps {
  timePeriod: TimePeriod;
  onChangeTimePeriod: (p: TimePeriod) => void;
  campaigns: Array<{ id: string; name: string }>;
  segments: Array<{ id: string; name: string }>;
  selectedCampaignIds: Set<string>;
  selectedSegmentIds: Set<string>;
  onToggleCampaign: (id: string) => void;
  onToggleSegment: (id: string) => void;
  onClear: () => void;
  filtersActive: boolean;
}

function FilterBar({
  timePeriod,
  onChangeTimePeriod,
  campaigns,
  segments,
  selectedCampaignIds,
  selectedSegmentIds,
  onToggleCampaign,
  onToggleSegment,
  onClear,
  filtersActive,
}: FilterBarProps) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 pr-2 text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
          <FilterIcon size={12} />
          Filters
        </div>

        {/* Time period */}
        <FilterDropdown
          icon={Calendar}
          label="Time period"
          summary={TIME_PERIODS.find((p) => p.id === timePeriod)?.label ?? ''}
          accent="cyan"
          single
        >
          {TIME_PERIODS.map((p) => (
            <FilterRow
              key={p.id}
              checked={timePeriod === p.id}
              label={p.label}
              onClick={() => onChangeTimePeriod(p.id)}
            />
          ))}
        </FilterDropdown>

        {/* Campaigns multi */}
        <FilterDropdown
          icon={Megaphone}
          label="Campaigns"
          summary={
            selectedCampaignIds.size === 0
              ? 'All campaigns'
              : `${selectedCampaignIds.size} selected`
          }
          accent="emerald"
        >
          {campaigns.length === 0 ? (
            <p className="px-2 py-1.5 text-[11px] text-text-tertiary">No campaigns yet</p>
          ) : (
            campaigns.map((c) => (
              <FilterRow
                key={c.id}
                checked={selectedCampaignIds.has(c.id)}
                label={c.name}
                onClick={() => onToggleCampaign(c.id)}
              />
            ))
          )}
        </FilterDropdown>

        {/* Segments multi */}
        <FilterDropdown
          icon={Users}
          label="Segments"
          summary={
            selectedSegmentIds.size === 0
              ? 'All segments'
              : `${selectedSegmentIds.size} selected`
          }
          accent="violet"
        >
          {segments.length === 0 ? (
            <p className="px-2 py-1.5 text-[11px] text-text-tertiary">No segments yet</p>
          ) : (
            segments.map((s) => (
              <FilterRow
                key={s.id}
                checked={selectedSegmentIds.has(s.id)}
                label={s.name}
                onClick={() => onToggleSegment(s.id)}
              />
            ))
          )}
        </FilterDropdown>

        {filtersActive && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto rounded-md border border-border-default bg-surface px-2 py-1 text-[11px] font-medium text-text-secondary hover:bg-bg-muted hover:text-text-primary"
          >
            Reset
          </button>
        )}
      </div>
    </section>
  );
}

function FilterDropdown({
  icon: Icon,
  label,
  summary,
  accent,
  single,
  children,
}: {
  icon: LucideIcon;
  label: string;
  summary: string;
  accent: 'cyan' | 'emerald' | 'violet';
  single?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const accentClasses = {
    cyan: 'text-cyan',
    emerald: 'text-emerald-600',
    violet: 'text-violet-600',
  } as const;

  // Click-outside / Esc
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border-default bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-muted"
      >
        <Icon size={12} className={accentClasses[accent]} />
        <span className="text-text-tertiary">{label}:</span>
        <span className="font-semibold">{summary}</span>
        <span className="ml-0.5 text-text-tertiary">▾</span>
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default"
          />
          <div
            role="menu"
            className="absolute left-0 top-full mt-1 z-40 min-w-[220px] max-h-72 overflow-y-auto rounded-md border border-border-subtle bg-surface-raised p-1 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          >
            {!single && (
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
                Select multiple
              </p>
            )}
            {children}
          </div>
        </>
      )}
    </div>
  );
}

function FilterRow({
  checked,
  label,
  onClick,
}: {
  checked: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-text-primary hover:bg-surface-sunken"
    >
      <span
        className={cn(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
          checked ? 'bg-cyan border-cyan' : 'bg-surface border-border-default',
        )}
        aria-hidden
      >
        {checked && (
          <svg width="10" height="10" viewBox="0 0 10 10" className="text-white">
            <path d="M2 5l2 2 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="flex-1 truncate">{label}</span>
    </button>
  );
}
