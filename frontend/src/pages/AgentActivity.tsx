'use client';

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  CheckCircle2,
  Eye,
  Brain,
  Pause,
  AlertCircle,
  Search,
  Download,
  Filter as FilterIcon,
  ArrowRight,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { cn } from '@/components/ui';
import {
  ACTIVITY_FEED,
  AGENTS,
  type ActionKind,
  type AgentActivityEntry,
  type AgentId,
} from '@/data/mock/agentic';

/**
 * /activity — Agent Activity Feed (v6).
 *
 * The single source of truth for what every agent has done, proposed,
 * executed, or learned on behalf of the user. Filterable by agent,
 * action type, and time. Audit-friendly export. Day-grouped timeline.
 */

const ACTION_META: Record<
  ActionKind,
  { label: string; pillClass: string; icon: typeof Sparkles }
> = {
  proposed: {
    label: 'Proposed',
    pillClass: 'bg-cyan/10 text-cyan border-cyan/30',
    icon: Sparkles,
  },
  executed: {
    label: 'Executed',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  learned: {
    label: 'Learned',
    pillClass: 'bg-violet-50 text-violet-700 border-violet-200',
    icon: Brain,
  },
  detected: {
    label: 'Detected',
    pillClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Eye,
  },
  paused: {
    label: 'Paused',
    pillClass: 'bg-bg-muted text-text-secondary border-border-default',
    icon: Pause,
  },
  errored: {
    label: 'Errored',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: AlertCircle,
  },
};

function formatDayHeader(d: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const diff = (today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000);
  if (diff === 0) return `Today · ${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  if (diff === 1) return `Yesterday · ${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function agentName(id: AgentId): string {
  return AGENTS.find((a) => a.id === id)?.name ?? id;
}

export function AgentActivity() {
  const [agentFilter, setAgentFilter] = useState<AgentId | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<ActionKind | 'all'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ACTIVITY_FEED.filter((e) => {
      if (agentFilter !== 'all' && e.agentId !== agentFilter) return false;
      if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
      if (q && !`${e.title} ${e.body}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [agentFilter, kindFilter, search]);

  // Group by day key (yyyy-mm-dd)
  const grouped = useMemo(() => {
    const buckets: Record<string, AgentActivityEntry[]> = {};
    for (const e of filtered) {
      const d = new Date(e.at);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(e);
    }
    // Each bucket already in feed order (newest first within feed array)
    return Object.entries(buckets).map(([key, items]) => {
      const [y, m, d] = key.split('-').map(Number);
      return { date: new Date(y, m, d), items };
    });
  }, [filtered]);

  // Counts per kind for the legend
  const counts = useMemo(() => {
    const c: Record<ActionKind, number> = {
      proposed: 0, executed: 0, learned: 0, detected: 0, paused: 0, errored: 0,
    };
    for (const e of ACTIVITY_FEED) c[e.kind] += 1;
    return c;
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Agent activity"
        subtitle="Everything every agent has done, proposed, executed, or learned on your behalf."
        actions={
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-default bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-sunken"
          >
            <Download size={13} />
            Export audit log
          </button>
        }
      />

      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <FilterIcon size={13} className="text-text-tertiary" />
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value as AgentId | 'all')}
            className="rounded-md border border-border-default bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:border-cyan focus:outline-none focus:ring-1 focus:ring-cyan/30"
          >
            <option value="all">All agents</option>
            {AGENTS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as ActionKind | 'all')}
            className="rounded-md border border-border-default bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:border-cyan focus:outline-none focus:ring-1 focus:ring-cyan/30"
          >
            <option value="all">All actions</option>
            {Object.entries(ACTION_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
          <div className="relative ml-auto">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-tertiary"
            />
            <input
              type="text"
              placeholder="Search activity…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 rounded-md border border-border-default bg-surface py-1.5 pl-7 pr-3 text-xs text-text-primary placeholder:text-text-tertiary focus:border-cyan focus:outline-none focus:ring-1 focus:ring-cyan/30"
            />
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
          {(Object.entries(ACTION_META) as Array<[ActionKind, typeof ACTION_META[ActionKind]]>).map(
            ([kind, meta]) => {
              const Icon = meta.icon;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setKindFilter(kindFilter === kind ? 'all' : kind)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide transition-opacity',
                    meta.pillClass,
                    kindFilter !== 'all' && kindFilter !== kind && 'opacity-40',
                  )}
                >
                  <Icon size={10} />
                  {meta.label}
                  <span className="rounded-full bg-white/40 px-1 font-mono">{counts[kind]}</span>
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Timeline */}
      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-sunken px-4 py-8 text-center">
          <p className="text-sm text-text-secondary">No activity matches these filters.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map((bucket) => (
            <section key={bucket.date.toISOString()} className="flex flex-col gap-2">
              <h3 className="sticky top-0 z-10 -mx-1 inline-block rounded-md bg-bg/90 px-1 text-xs font-semibold uppercase tracking-wide text-text-secondary backdrop-blur">
                {formatDayHeader(bucket.date)}
              </h3>
              <div className="relative pl-5">
                {/* Vertical timeline rail */}
                <div className="absolute left-2 top-1 bottom-1 w-px bg-border-subtle" />
                <div className="flex flex-col gap-3">
                  {bucket.items.map((e) => (
                    <ActivityRow key={e.id} entry={e} />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ActivityRow({ entry }: { entry: AgentActivityEntry }) {
  const meta = ACTION_META[entry.kind];
  const Icon = meta.icon;
  return (
    <div className="relative">
      {/* Bullet dot on the rail */}
      <div
        className={cn(
          'absolute -left-[18px] top-2 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-surface',
          entry.kind === 'errored' ? 'bg-rose-500' : entry.kind === 'paused' ? 'bg-text-tertiary' : 'bg-cyan',
        )}
      />
      <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-mono text-text-secondary">{formatTime(entry.at)}</span>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              meta.pillClass,
            )}
          >
            <Icon size={10} />
            {meta.label}
          </span>
          <span className="font-semibold text-text-primary">{agentName(entry.agentId)}</span>
        </div>
        <p className="mt-1.5 text-sm text-text-primary">{entry.title}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-text-secondary">{entry.body}</p>
        {entry.deepLink && (
          <Link
            to={entry.deepLink.href}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan hover:underline"
          >
            {entry.deepLink.label}
            <ArrowRight size={11} />
          </Link>
        )}
      </div>
    </div>
  );
}
