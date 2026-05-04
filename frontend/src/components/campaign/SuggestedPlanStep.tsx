import { useMemo } from 'react';
import { Sparkles, RefreshCcw, ArrowRight, Workflow } from 'lucide-react';
import type { CampaignData } from './CampaignWizard';
import { usePhaseData } from '@/hooks/usePhaseData';

/**
 * SuggestedPlanStep — Quick-run wizard's penultimate step.
 *
 * Generates a suggested plan from the wizard's collected data (audience,
 * channels, schedule, budget) and renders it in the same shape as the agent
 * review screen on the natural-language path: header, KPI strip, "why this
 * plan" reasoning, and a per-cohort plan table.
 *
 * The user can either:
 *   1. Accept the plan as-is and continue to the final Review/Launch step, or
 *   2. Edit it on the journey canvas before launching.
 *
 * Both actions are wired by the parent CampaignWizard (so launch can flow
 * through the existing handleLaunch path).
 */

export interface SuggestedPlanStepProps {
  campaignData: CampaignData;
  onUpdate: (updates: Partial<CampaignData>) => void;
  onEditInJourneyBuilder: () => void;
  onApprove: () => void;
}

type ChannelTint = 'voice' | 'wa' | 'sms' | 'rcs' | 'push';
type ConvLevel = 'high' | 'mid' | 'low' | 'unknown';

interface SuggestedCohort {
  name: string;
  size: number;
  primary: { label: string; tint: ChannelTint };
  timing: string;
  fallback: { label: string; tint: ChannelTint | 'none' };
  fallbackWindow: string;
  predConv: number | null;
  conv: ConvLevel;
}

const CHANNEL_PILL_TINT: Record<ChannelTint, string> = {
  voice: 'bg-brand-500/10 text-brand-500',
  wa: 'bg-emerald-500/10 text-emerald-700',
  sms: 'bg-cyan-500/10 text-cyan-700',
  rcs: 'bg-blue-500/10 text-blue-700',
  push: 'bg-amber-500/10 text-amber-700',
};

const CHANNEL_LABEL: Record<ChannelTint, string> = {
  voice: 'Voice',
  wa: 'WhatsApp',
  sms: 'SMS',
  rcs: 'RCS',
  push: 'Push',
};

function tintFromChannel(ch: string): ChannelTint {
  if (ch === 'ai_voice') return 'voice';
  if (ch === 'whatsapp') return 'wa';
  if (ch === 'rcs') return 'rcs';
  if (ch === 'push_notification') return 'push';
  return 'sms';
}

export function SuggestedPlanStep({
  campaignData,
  onEditInJourneyBuilder,
  onApprove,
}: SuggestedPlanStepProps) {
  const { segments } = usePhaseData();
  const segment = useMemo(
    () => segments.find((s) => s.id === campaignData.segmentId),
    [segments, campaignData.segmentId],
  );

  const segmentSize = segment?.size ?? 0;
  const segmentName = segment?.name ?? '—';

  const channels = campaignData.channels;
  const primaryTint: ChannelTint = channels.length > 0 ? tintFromChannel(channels[0]) : 'wa';
  const fallbackTint: ChannelTint | 'none' =
    channels.length > 1 ? tintFromChannel(channels[1]) : 'none';

  const budgetL = parseFloat(campaignData.goal.tentativeBudget) || 0;
  const triggerLabel =
    campaignData.schedule.type === 'smart_ai' && campaignData.schedule.smartTrigger === 'event'
      ? `Event-triggered (${campaignData.schedule.event.eventName || 'pick event'})`
      : campaignData.schedule.type === 'smart_ai'
        ? campaignData.schedule.startDate && campaignData.schedule.endDate
          ? `Window ${campaignData.schedule.startDate} → ${campaignData.schedule.endDate}`
          : 'Smart window (set dates in step 4)'
        : campaignData.schedule.type === 'one-time'
          ? campaignData.schedule.date
            ? `One-time · ${campaignData.schedule.date} ${campaignData.schedule.time}`
            : 'One-time send'
          : campaignData.schedule.type === 'recurring'
            ? `Recurring · ${campaignData.schedule.recurringFrequency}`
            : campaignData.schedule.type === 'event'
              ? `Event · ${campaignData.schedule.event.eventName || 'pick event'}`
              : 'Set in step 4';

  // Mock cohort split — split audience into 4 cohorts using familiar buckets.
  const cohorts = useMemo<SuggestedCohort[]>(() => {
    const total = segmentSize > 0 ? segmentSize : 40000;
    const high = Math.round(total * 0.39);
    const mid = Math.round(total * 0.27);
    const low = Math.round(total * 0.305);
    const newish = Math.max(total - high - mid - low, 0);

    const fbCard: SuggestedCohort['fallback'] =
      fallbackTint === 'none'
        ? { label: 'None', tint: 'none' }
        : { label: CHANNEL_LABEL[fallbackTint], tint: fallbackTint };

    return [
      {
        name: 'High-value · evening-active',
        size: high,
        primary: { label: CHANNEL_LABEL[primaryTint], tint: primaryTint },
        timing: '6–8 PM',
        fallback: fbCard,
        fallbackWindow: '+24h',
        predConv: 11.2,
        conv: 'high',
      },
      {
        name: 'Engaged · morning-active',
        size: mid,
        primary: { label: CHANNEL_LABEL[primaryTint], tint: primaryTint },
        timing: '9–11 AM',
        fallback: fbCard,
        fallbackWindow: '+24h',
        predConv: 8.4,
        conv: 'mid',
      },
      {
        name: 'Low engagement · all-day',
        size: low,
        primary: { label: 'SMS', tint: 'sms' },
        timing: 'Spread',
        fallback: fbCard,
        fallbackWindow: '+48h',
        predConv: 4.1,
        conv: 'low',
      },
      {
        name: 'New contacts · no history',
        size: newish,
        primary: { label: CHANNEL_LABEL[primaryTint], tint: primaryTint },
        timing: '9–11 AM',
        fallback: fbCard,
        fallbackWindow: '+24h',
        predConv: null,
        conv: 'unknown',
      },
    ];
  }, [segmentSize, primaryTint, fallbackTint]);

  const reachable = (() => {
    if (!segment?.reachability || channels.length === 0) return segmentSize;
    const sum = channels.map((ch) => segment.reachability![ch] ?? 0).reduce((a, b) => a + b, 0);
    return Math.round(sum / channels.length);
  })();

  const audienceLabel = `${reachable.toLocaleString('en-IN')} contacts`;
  const channelMixLabel = (() => {
    if (channels.length === 0) return 'Pick channels in step 3';
    const labels = channels.map((c) => CHANNEL_LABEL[tintFromChannel(c)]);
    return labels.join(' + ');
  })();

  const predicted = (() => {
    const base = 8.5;
    return `${base.toFixed(1)}% conv. · ₹${(budgetL || 3).toFixed(2)}L spend`;
  })();

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-semibold tracking-tight text-text-primary">
            Suggested plan &amp; primary draft
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-2 h-5 text-[10px] font-semibold uppercase tracking-[0.06em] text-brand-500">
            <Sparkles size={10} />
            AI optimised
          </span>
          <button
            type="button"
            className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-brand-500 hover:bg-brand-500/10"
            title="Regenerate plan"
          >
            <RefreshCcw size={12} />
          </button>
        </div>
        <p className="text-[12px] text-text-secondary">
          Based on the audience, channels, budget and schedule you set, here's the optimised plan.
          You can launch as-is, or open the journey builder to tune the routing before final
          go-ahead.
        </p>
      </div>

      {/* KPI strip */}
      <div className="rounded-md border border-border-subtle bg-surface p-3">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-2">
          <KpiTile
            label="Audience"
            value={audienceLabel}
            sub={`From ${segmentName} · ${channels.length} channel${channels.length === 1 ? '' : 's'} reachable`}
          />
          <ArrowSep />
          <KpiTile
            label="Sub-cohorts"
            value={`${cohorts.length} identified`}
            sub="Behavioural + value clustering"
          />
          <ArrowSep />
          <KpiTile label="Channel mix" value={channelMixLabel} sub={triggerLabel} highlight />
          <ArrowSep />
          <KpiTile label="Predicted" value={predicted} sub="Within your budget" />
        </div>
      </div>

      {/* Why this plan */}
      <div
        className="rounded-md border bg-brand-500/5 p-4 flex flex-col gap-2"
        style={{ borderColor: 'rgba(124, 92, 255, 0.35)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-brand-500" />
            <span className="text-[14px] font-semibold text-text-primary">Why this plan</span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-text-tertiary">
            Reasoning surfaced
          </span>
        </div>
        <ul className="flex flex-col gap-2 text-[13px] leading-5">
          <li className="flex gap-2">
            <span className="text-brand-500 mt-0.5">→</span>
            <span className="text-text-secondary">
              <span className="font-semibold text-brand-500">
                {CHANNEL_LABEL[primaryTint]} is the primary channel
              </span>{' '}
              for the high-value and engaged cohorts. It earns the cost-per-conversion in this
              segment based on recent performance.
            </span>
          </li>
          {fallbackTint !== 'none' && (
            <li className="flex gap-2">
              <span className="text-brand-500 mt-0.5">→</span>
              <span className="text-text-secondary">
                <span className="font-semibold text-brand-500">
                  {CHANNEL_LABEL[fallbackTint]} is the fallback
                </span>{' '}
                after +24–48h for non-responders. SMS handles the low-engagement cohort to control
                cost.
              </span>
            </li>
          )}
          <li className="flex gap-2">
            <span className="text-brand-500 mt-0.5">→</span>
            <span className="text-text-secondary">
              <span className="font-semibold text-brand-500">Excluded ~5% of contacts</span> who
              failed compliance / fatigue gates. Held back another 5% as a control group to measure
              incremental lift.
            </span>
          </li>
        </ul>
      </div>

      {/* Cohort plan table */}
      <div className="rounded-md border border-border-subtle bg-surface flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-border-subtle">
          <div>
            <div className="text-[14px] font-semibold text-text-primary">
              The {cohorts.length}-cohort plan
            </div>
            <div className="text-[12px] text-text-secondary mt-0.5">
              Open the journey builder to override channel, timing or fallback per row.
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-sunken text-[10px] uppercase font-semibold tracking-[0.06em] text-text-tertiary">
                <th className="px-5 py-2.5">Sub-cohort</th>
                <th className="px-5 py-2.5">Size</th>
                <th className="px-5 py-2.5">Primary</th>
                <th className="px-5 py-2.5">Timing</th>
                <th className="px-5 py-2.5">Fallback</th>
                <th className="px-5 py-2.5">Window</th>
                <th className="px-5 py-2.5 text-right">Pred. conv.</th>
              </tr>
            </thead>
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.name} className="border-t border-border-subtle hover:bg-surface-sunken/60">
                  <td className="px-5 py-3 text-[13px] font-medium text-text-primary">{c.name}</td>
                  <td className="px-5 py-3 text-[13px] text-text-secondary tabular-nums">
                    {c.size.toLocaleString('en-IN')}
                  </td>
                  <td className="px-5 py-3">
                    <ChannelPill label={c.primary.label} tint={c.primary.tint} />
                  </td>
                  <td className="px-5 py-3 text-[13px] text-text-secondary">{c.timing}</td>
                  <td className="px-5 py-3">
                    {c.fallback.tint === 'none' ? (
                      <span className="text-[13px] text-text-tertiary">None</span>
                    ) : (
                      <ChannelPill
                        label={c.fallback.label}
                        tint={c.fallback.tint as ChannelTint}
                      />
                    )}
                  </td>
                  <td className="px-5 py-3 text-[13px] text-text-secondary">
                    {c.fallback.tint === 'none' ? '—' : c.fallbackWindow}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <span
                      className={[
                        'text-[13px] font-semibold tabular-nums',
                        c.conv === 'high' ? 'text-emerald-600' : '',
                        c.conv === 'mid' ? 'text-amber-600' : '',
                        c.conv === 'low' ? 'text-rose-600' : '',
                        c.conv === 'unknown' ? 'text-text-tertiary' : '',
                      ].join(' ')}
                    >
                      {c.predConv == null ? '— *' : `${c.predConv.toFixed(1)}%`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-step actions — sit inline (the wizard's Back/Next bar handles the
          standard flow; these are the agent-flow actions) */}
      <div className="rounded-md border border-border-subtle bg-surface-sunken px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] text-text-secondary">
          <Sparkles size={12} className="text-brand-500" />
          Plan ready. Approve as-is, or fine-tune in the journey builder before launch.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditInJourneyBuilder}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[13px] font-semibold text-text-primary hover:bg-[#F9FAFB]"
          >
            <Workflow size={14} />
            Edit in journey builder
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-amber-400 px-4 text-[13px] font-semibold text-[#1a1300] hover:bg-amber-300"
          >
            Approve &amp; launch
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

function KpiTile({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5 px-3 py-2">
      <span
        className={[
          'text-[10px] uppercase font-semibold tracking-[0.08em]',
          highlight
            ? 'inline-flex w-fit items-center rounded-sm bg-brand-500/15 text-brand-500 px-1.5 py-0.5'
            : 'text-text-tertiary',
        ].join(' ')}
      >
        {label}
      </span>
      <span className="text-[15px] font-semibold leading-5 text-text-primary">{value}</span>
      <span className="text-[12px] leading-4 text-text-secondary">{sub}</span>
    </div>
  );
}

function ArrowSep() {
  return (
    <div className="hidden md:flex items-center justify-center text-text-tertiary">
      <ArrowRight size={14} />
    </div>
  );
}

function ChannelPill({ label, tint }: { label: string; tint: ChannelTint }) {
  return (
    <span
      className={[
        'inline-flex items-center rounded-md px-2 h-6 text-[12px] font-medium',
        CHANNEL_PILL_TINT[tint],
      ].join(' ')}
    >
      {label}
    </span>
  );
}
