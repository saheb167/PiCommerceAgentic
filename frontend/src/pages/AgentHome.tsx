'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Activity,
  RefreshCw,
  Check,
  X as XIcon,
  Sliders,
  Megaphone,
  Phone,
  MessageSquare,
  AlertOctagon,
  Users,
  ArrowRight,
  Volume2,
  MessageCircle,
  Smartphone,
  Radio,
  Mail,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { cn } from '@/components/ui';
import { usePhaseData } from '@/hooks/usePhaseData';
import {
  AGENTS,
  PENDING_PROPOSALS,
  COURSE_CORRECTIONS,
  CURRENTLY_WATCHING,
  SEGMENT_SUGGESTIONS,
  CHANNEL_PERFORMANCE,
  type AgentProposal,
  type AgentCourseCorrection,
  type CorrectionChangeType,
  type SegmentSuggestion,
  type ChannelPerfRow,
} from '@/data/mock/agentic';

/**
 * /home — Agent Home (v6 agentic shift)
 *
 * Replaces the traditional KPI dashboard. The user's first action is no longer
 * "what should I do today?" but "what has the agent proposed for me to review?"
 * Pending proposals are the headline; running campaigns and detected
 * opportunities follow; KPIs serve as context.
 */

function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

function agentName(id: string): string {
  return AGENTS.find((a) => a.id === id)?.name ?? id;
}

/** Display labels for the platform's `ChannelType`s — used in the running-campaign cards. */
const CHANNEL_LABEL: Record<string, string> = {
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  rcs: 'RCS',
  ai_voice: 'Voice',
  field_executive: 'Field exec',
  push_notification: 'Push',
  in_app_banner: 'In-App',
  facebook_ads: 'FB Ads',
  instagram_ads: 'IG Ads',
};

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border-subtle bg-surface-sunken px-4 py-4 text-center">
      <p className="text-xs text-text-secondary">{text}</p>
    </div>
  );
}

export function AgentHome() {
  const navigate = useNavigate();
  const { toast } = useToast();
  // Live campaigns come from the same source as the Campaigns page and the
  // Channel Analytics filter — single source of truth.
  const { campaigns } = usePhaseData();
  const runningCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'active' || c.status === 'scheduled'),
    [campaigns],
  );
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [acceptedSegments, setAcceptedSegments] = useState<Set<string>>(new Set());
  const [dismissedSegments, setDismissedSegments] = useState<Set<string>>(new Set());
  const [resolvedCorrections, setResolvedCorrections] = useState<Set<string>>(new Set());

  const visibleProposals = useMemo(
    () => PENDING_PROPOSALS.filter((p) => !dismissed.has(p.id)),
    [dismissed],
  );

  const visibleSegmentSuggestions = useMemo(
    () =>
      SEGMENT_SUGGESTIONS.filter(
        (s) => !acceptedSegments.has(s.id) && !dismissedSegments.has(s.id),
      ),
    [acceptedSegments, dismissedSegments],
  );

  const visibleCorrections = useMemo(
    () => COURSE_CORRECTIONS.filter((c) => !resolvedCorrections.has(c.id)),
    [resolvedCorrections],
  );

  function reject(id: string) {
    setDismissed((prev) => new Set([...prev, id]));
  }

  /** Tune the agent-designed plan — opens the wizard with the proposal pre-seeded. */
  function tunePlan(proposal: AgentProposal) {
    navigate('/campaigns/new', {
      state: {
        campaignDraft: {
          campaignType: 'simple_send' as const,
          name: proposal.title,
          goal: {
            description: proposal.why,
            goals: [],
            goalsOperator: 'or' as const,
            tentativeBudget: '',
          },
        },
      },
    });
  }

  /**
   * Approve & launch — single-click create-and-go. Dismisses the proposal
   * inline, fires a toast confirmation, and updates the running counts.
   * No navigation away — keeps the user on Agent Home.
   */
  function approveAndLaunch(proposal: AgentProposal) {
    setDismissed((prev) => new Set([...prev, proposal.id]));
    toast({
      kind: 'success',
      title: 'Campaign launched',
      body: `${proposal.title} is now running. Tracked in section 2.`,
    });
  }

  function acceptSegment(s: SegmentSuggestion) {
    setAcceptedSegments((prev) => new Set([...prev, s.id]));
    toast({
      kind: 'success',
      title: 'Segment added',
      body: `"${s.name}" is now in your audience library.`,
    });
  }
  function dismissSegment(id: string) {
    setDismissedSegments((prev) => new Set([...prev, id]));
  }

  function resolveCorrection(id: string, applied: boolean) {
    setResolvedCorrections((prev) => new Set([...prev, id]));
    if (applied) {
      toast({ kind: 'success', title: 'Correction applied' });
    }
  }

  const totalCampaignProposals = visibleProposals.length;
  const totalSegmentSuggestions = visibleSegmentSuggestions.length;
  const totalProposed = totalCampaignProposals + totalSegmentSuggestions;
  const totalRunning = runningCampaigns.length;
  const totalCorrections = visibleCorrections.length;

  // Split section 3 by target so campaign-level and agent-level changes are
  // visually separate (the user's wording: "Campaign and voice agent changes
  // should be shown separately").
  const campaignCorrections = visibleCorrections.filter((c) => c.targetKind === 'campaign');
  const agentCorrections = visibleCorrections.filter(
    (c) => c.targetKind === 'voice_agent' || c.targetKind === 'chat_agent',
  );

  // Section 1 hides entirely once everything in it has been actioned.
  const showSection1 = totalProposed > 0;
  // Section 3 hides entirely once everything in it has been actioned.
  const showSection3 = totalCorrections > 0;

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        title="Agent Home"
        subtitle="Review what your agents have proposed, see what's running, and keep an eye on detected opportunities."
        actions={
          <Link
            to="/activity"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-default bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-sunken"
          >
            <Activity size={13} />
            Activity feed
          </Link>
        }
      />

      {/* Greeting — neutral surface, no gradient */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-tertiary">
          <Sparkles size={12} />
          Campaign Agent · active
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-text-primary">
          Good morning, Rakesh.
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-text-secondary">
          {totalProposed > 0 ? (
            <>
              <span className="font-semibold text-text-primary">{totalProposed} new suggestion{totalProposed === 1 ? '' : 's'}</span>{' '}
              awaiting approval ·{' '}
            </>
          ) : (
            <>All suggestions handled · </>
          )}
          <span className="font-semibold text-text-primary">{totalRunning} campaign{totalRunning === 1 ? '' : 's'} running</span>
          {totalCorrections > 0 ? (
            <>
              {' · '}
              <span className="font-semibold text-text-primary">{totalCorrections} course-correction{totalCorrections === 1 ? '' : 's'}</span>{' '}
              need your sign-off.
            </>
          ) : (
            <> · no course-corrections pending.</>
          )}
        </p>
        <p className="mt-3 text-[11px] text-text-tertiary">
          Watching: {CURRENTLY_WATCHING.join(' · ')}
        </p>
      </section>

      {/* 1 · Actions proposed — only renders when something is awaiting approval */}
      {showSection1 && (
        <SectionPanel
          accent="cyan"
          eyebrow="Section 1 · Actions proposed by agent"
          title="Suggestions awaiting your approval"
          sub="Suggested campaigns and segments built by the Campaign Agent and Segment Agent. Reject, edit in the wizard, or approve in one click."
          badge={`${totalProposed} pending`}
          icon={Sparkles}
        >
          {/* Sub-section A: Campaign suggestions — primary card */}
          {totalCampaignProposals > 0 && (
            <SubSection
              icon={Megaphone}
              title="Campaigns"
              subtitle="From Campaign Agent"
              count={totalCampaignProposals}
              variant="primary"
            >
              <div className="flex flex-col gap-3">
                {visibleProposals.map((p) => (
                  <ProposalCard
                    key={p.id}
                    proposal={p}
                    onReject={() => reject(p.id)}
                    onTune={() => tunePlan(p)}
                    onApprove={() => approveAndLaunch(p)}
                  />
                ))}
              </div>
            </SubSection>
          )}

          {/* Sub-section B: Segment suggestions — secondary (recessed) card */}
          {totalSegmentSuggestions > 0 && (
            <SubSection
              icon={Users}
              title="Segments"
              subtitle="From Segment Agent"
              count={totalSegmentSuggestions}
              variant="secondary"
            >
              <div className="grid gap-3 lg:grid-cols-2">
                {visibleSegmentSuggestions.map((s) => (
                  <SegmentSuggestionCard
                    key={s.id}
                    suggestion={s}
                    onAccept={() => acceptSegment(s)}
                    onDismiss={() => dismissSegment(s.id)}
                  />
                ))}
              </div>
            </SubSection>
          )}
        </SectionPanel>
      )}

      {/* 2 · Running now — campaign performance + channel performance */}
      <SectionPanel
        accent="emerald"
        eyebrow="Section 2 · Running now"
        title="Live performance"
        sub="Campaigns the agent is executing right now plus channel-level performance across all of them."
        badge={`${totalRunning} active`}
        icon={Activity}
      >
        {/* Sub-section A: Per-campaign performance — primary */}
        <SubSection
          icon={Megaphone}
          title="Campaign performance"
          count={totalRunning}
          variant="primary"
        >
          {runningCampaigns.length === 0 ? (
            <EmptyHint text="No live campaigns. Approve a suggestion above or open Campaigns to launch one." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {runningCampaigns.map((c) => {
                const contactedPct = c.audience.size > 0
                  ? Math.min(100, Math.round((c.metrics.sent / c.audience.size) * 100))
                  : 0;
                const spendPct = c.budget.allocated > 0
                  ? Math.min(100, Math.round((c.budget.spent / c.budget.allocated) * 100))
                  : 0;
                const channelMix = c.channels
                  .map((ch) => CHANNEL_LABEL[ch] ?? ch)
                  .join(' + ');
                return (
                  <Link
                    key={c.id}
                    to={`/campaigns/${c.id}`}
                    className="rounded-xl border border-border-subtle bg-surface p-4 transition-colors hover:border-text-secondary/40"
                  >
                    <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-text-tertiary">
                      <span className="h-1.5 w-1.5 rounded-full bg-text-secondary" />
                      {channelMix}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-text-primary">{c.name}</p>
                    <p className="text-[11px] text-text-tertiary">
                      {c.audience.segmentName}
                    </p>

                    <div className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
                      <div>
                        <p className="text-text-tertiary">Contacted</p>
                        <p className="font-mono text-text-primary">
                          {c.metrics.sent.toLocaleString('en-IN')} / {c.audience.size.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div>
                        <p className="text-text-tertiary">Conversion</p>
                        <p className="font-mono text-text-primary">{c.metrics.conversionRate.toFixed(1)}%</p>
                      </div>
                      <div>
                        <p className="text-text-tertiary">Spend</p>
                        <p className="font-mono text-text-primary">
                          ₹{(c.budget.spent / 1000).toFixed(0)}k / ₹{(c.budget.allocated / 1000).toFixed(0)}k
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-bg-muted">
                      <div className="h-full bg-text-secondary/60" style={{ width: `${contactedPct}%` }} />
                    </div>
                    <p className="mt-1 text-right text-[10px] text-text-tertiary">
                      {contactedPct}% of audience · {spendPct}% of cap
                    </p>
                  </Link>
                );
              })}
            </div>
          )}
        </SubSection>

        {/* Sub-section B: Channel-wise performance — secondary (recessed) */}
        <SubSection
          icon={Radio}
          title="Channel performance"
          subtitle="Last 7 days · across all running campaigns"
          count={CHANNEL_PERFORMANCE.length}
          variant="secondary"
        >
          <Link
            to="/analytics"
            className="block rounded-lg ring-0 transition-shadow hover:ring-1 hover:ring-text-secondary/30"
            aria-label="Open Channel Analytics"
          >
            <ChannelPerformanceTable rows={CHANNEL_PERFORMANCE} />
          </Link>
          <div className="mt-1 flex justify-end">
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-text-primary"
            >
              Open Channel Analytics
              <ArrowRight size={11} />
            </Link>
          </div>
        </SubSection>
      </SectionPanel>

      {/* 3 · Course corrections — split by target. Only renders if any pending. */}
      {showSection3 && (
        <SectionPanel
          accent="amber"
          eyebrow="Section 3 · Opportunities detected"
          title="Course corrections — your sign-off needed"
          sub="Mid-flight changes the agent recommends. Each card shows what's true right now and what changes if you approve."
          badge={`${totalCorrections} need attention`}
          icon={AlertOctagon}
        >
          {/* Sub-section A: Campaign-level changes (Who / When / Channel) — primary */}
          {campaignCorrections.length > 0 && (
            <SubSection
              icon={Megaphone}
              title="Campaign changes"
              subtitle="Audience · Timing · Channel"
              count={campaignCorrections.length}
              variant="primary"
            >
              <div className="flex flex-col gap-3">
                {campaignCorrections.map((c) => (
                  <CourseCorrectionCard
                    key={c.id}
                    correction={c}
                    onApprove={() => resolveCorrection(c.id, true)}
                    onDismiss={() => resolveCorrection(c.id, false)}
                  />
                ))}
              </div>
            </SubSection>
          )}

          {/* Sub-section B: Agent-level changes (Prompt) — secondary */}
          {agentCorrections.length > 0 && (
            <SubSection
              icon={Phone}
              title="Voice & chat agent changes"
              subtitle="Prompt / opening line / handoff rules"
              count={agentCorrections.length}
              variant="secondary"
            >
              <div className="flex flex-col gap-3">
                {agentCorrections.map((c) => (
                  <CourseCorrectionCard
                    key={c.id}
                    correction={c}
                    onApprove={() => resolveCorrection(c.id, true)}
                    onDismiss={() => resolveCorrection(c.id, false)}
                  />
                ))}
              </div>
            </SubSection>
          )}
        </SectionPanel>
      )}
    </div>
  );
}

/* ─── SectionPanel + SubSection — disciplined colour system ───────────────
 * One accent per section (cyan / emerald / amber). The accent shows as:
 *   • a coloured top bar on the panel
 *   • a light-tinted section header background
 *   • the section icon-block tint + badge pill tint
 *   • a coloured left stripe on each sub-section card
 *
 * Sub-sections inside a panel further differentiate by variant:
 *   • variant 'primary' — white card (the headline content of the section)
 *   • variant 'secondary' — sunken (surface-sunken) card, visually recessed
 *
 * Result: each section reads as one coloured zone; the two sub-sections inside
 * are clearly two distinct cards within that zone.
 */

type AccentKey = 'cyan' | 'emerald' | 'amber';

interface AccentTokens {
  topBar: string;
  headerBg: string;
  iconBg: string;
  iconText: string;
  eyebrow: string;
  badgeBg: string;
  badgeText: string;
  ring: string;
  /** The vertical stripe colour painted on the left of each sub-section card. */
  subStripe: string;
  /** Tint for the small sub-section icon block. */
  subIconBg: string;
  subIconText: string;
}

const ACCENT_TOKENS: Record<AccentKey, AccentTokens> = {
  cyan: {
    topBar: 'bg-cyan',
    headerBg: 'bg-cyan/5',
    iconBg: 'bg-cyan/15',
    iconText: 'text-cyan',
    eyebrow: 'text-cyan',
    badgeBg: 'bg-cyan/10',
    badgeText: 'text-cyan',
    ring: 'ring-cyan/30',
    subStripe: 'bg-cyan',
    subIconBg: 'bg-cyan/10',
    subIconText: 'text-cyan',
  },
  emerald: {
    topBar: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/80',
    iconBg: 'bg-emerald-100',
    iconText: 'text-emerald-700',
    eyebrow: 'text-emerald-700',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    ring: 'ring-emerald-300/40',
    subStripe: 'bg-emerald-500',
    subIconBg: 'bg-emerald-50',
    subIconText: 'text-emerald-700',
  },
  amber: {
    topBar: 'bg-amber-500',
    headerBg: 'bg-amber-50/80',
    iconBg: 'bg-amber-100',
    iconText: 'text-amber-700',
    eyebrow: 'text-amber-700',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    ring: 'ring-amber-300/40',
    subStripe: 'bg-amber-500',
    subIconBg: 'bg-amber-50',
    subIconText: 'text-amber-700',
  },
};

const SectionAccentContext = createContext<AccentKey>('cyan');

function SectionPanel({
  accent = 'cyan',
  eyebrow,
  title,
  sub,
  badge,
  icon: Icon,
  children,
}: {
  accent?: AccentKey;
  eyebrow: string;
  title: string;
  sub?: string;
  badge?: string;
  icon: typeof Sparkles;
  children: React.ReactNode;
}) {
  const t = ACCENT_TOKENS[accent];
  return (
    <SectionAccentContext.Provider value={accent}>
      <section
        className={cn(
          'overflow-hidden rounded-2xl bg-surface ring-1 shadow-[0_2px_8px_rgba(0,0,0,0.04)]',
          t.ring,
        )}
      >
        {/* Coloured top accent bar */}
        <div className={cn('h-1.5', t.topBar)} />
        {/* Coloured-tint section header */}
        <div
          className={cn(
            'flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4',
            t.headerBg,
          )}
        >
          <div className="flex items-start gap-3">
            <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-md', t.iconBg, t.iconText)}>
              <Icon size={16} />
            </div>
            <div>
              <p className={cn('text-[10px] font-bold uppercase tracking-[0.1em]', t.eyebrow)}>
                {eyebrow}
              </p>
              <h3 className="mt-0.5 text-base font-semibold text-text-primary">{title}</h3>
              {sub && <p className="mt-0.5 max-w-2xl text-xs text-text-secondary">{sub}</p>}
            </div>
          </div>
          {badge && (
            <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', t.badgeBg, t.badgeText)}>
              {badge}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-4 p-5">{children}</div>
      </section>
    </SectionAccentContext.Provider>
  );
}

/**
 * SubSection card. Inherits the accent from the surrounding SectionPanel.
 *   • variant 'primary'  — white bg, the headline sub-section
 *   • variant 'secondary' — surface-sunken bg, visually recessed
 *
 * Always painted with a 3px left stripe in the section's accent colour so the
 * two sub-sections feel like a paired set within their parent panel.
 */
function SubSection({
  icon: Icon,
  title,
  subtitle,
  count,
  variant = 'primary',
  children,
}: {
  icon: typeof Sparkles;
  title: string;
  subtitle?: string;
  count?: number;
  variant?: 'primary' | 'secondary';
  children: React.ReactNode;
}) {
  const accent = useContext(SectionAccentContext);
  const t = ACCENT_TOKENS[accent];
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-border-subtle pl-4 pr-4 py-3',
        variant === 'primary' ? 'bg-surface' : 'bg-surface-sunken',
      )}
    >
      {/* Coloured left stripe — anchors the card to the parent section */}
      <div className={cn('absolute left-0 top-0 h-full w-1', t.subStripe)} />
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'flex h-5 w-5 shrink-0 items-center justify-center rounded-sm',
              t.subIconBg,
              t.subIconText,
            )}
          >
            <Icon size={11} />
          </span>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
            {title}
          </p>
          {typeof count === 'number' && (
            <span className="rounded-full bg-bg-muted px-1.5 py-0.5 text-[10px] font-mono text-text-tertiary">
              {count}
            </span>
          )}
          {subtitle && <span className="text-[11px] text-text-tertiary">· {subtitle}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

function ProposalCard({
  proposal,
  onReject,
  onTune,
  onApprove,
}: {
  proposal: AgentProposal;
  onReject: () => void;
  onTune: () => void;
  onApprove: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-sunken px-4 py-2.5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-text-secondary">
          <Sparkles size={11} className="text-text-tertiary" />
          <span className="font-semibold text-text-primary">{agentName(proposal.agentId)}</span>
          <span className="text-text-tertiary">· proposed {relTime(proposal.proposedAt)}</span>
          {proposal.recurring && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bg-muted px-1.5 py-0.5 text-[10px] font-medium text-text-secondary">
              <RefreshCw size={9} />
              Recurring
            </span>
          )}
        </div>
      </header>

      <div className="px-4 py-4">
        <h4 className="text-base font-semibold text-text-primary">{proposal.title}</h4>
        <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">{proposal.why}</p>

        {/* Compact stats row */}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Addressable" value={proposal.stats.addressable.toLocaleString('en-IN')} />
          <Stat label="Channels" value={proposal.stats.channels.join(' · ')} />
          <Stat label="Est. spend (max)" value={proposal.stats.estSpendMax} />
          <Stat label="Window" value={proposal.stats.window} />
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface-sunken px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReject}
            className="inline-flex items-center gap-1 rounded-md border border-border-default bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-muted hover:text-text-primary"
          >
            <XIcon size={12} />
            Reject
          </button>
          <button
            type="button"
            onClick={onTune}
            className="inline-flex items-center gap-1 rounded-md border border-border-default bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-muted"
          >
            <Sliders size={12} />
            Edit in wizard
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex items-center gap-1 rounded-md bg-cyan px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Check size={12} />
            {proposal.recurring ? 'Approve as recurring' : 'Approve & launch'}
          </button>
        </div>
      </footer>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-text-tertiary">{label}</p>
      <p className="text-sm font-semibold text-text-primary">{value}</p>
    </div>
  );
}

/**
 * Map a course-correction change-type to its display chip metadata. The four
 * categories the UI surfaces:
 *   • audience  — WHO the campaign reaches
 *   • timing    — WHEN it goes out
 *   • channel   — WHICH channels it uses
 *   • prompt    — voice / chat agent script tweak
 */
function changeTypeMeta(t: CorrectionChangeType): {
  label: string;
  icon: typeof Sparkles;
  chip: string;
} {
  // All change-types share the same neutral chip; only the icon + label differs.
  const chip = 'bg-bg-muted text-text-secondary border-border-subtle';
  switch (t) {
    case 'audience':
      return { label: 'Who · audience', icon: Users, chip };
    case 'timing':
      return { label: 'When · timing', icon: Sparkles, chip };
    case 'channel':
      return { label: 'Channel', icon: Radio, chip };
    case 'prompt':
      return { label: 'Prompt · script', icon: MessageSquare, chip };
  }
}

/* ─── Course-correction card ─────────────────────────────────────────────── */

function CourseCorrectionCard({
  correction,
  onApprove,
  onDismiss,
}: {
  correction: AgentCourseCorrection;
  onApprove: () => void;
  onDismiss: () => void;
}) {
  const changeMeta = changeTypeMeta(correction.changeType);
  const targetMeta = (() => {
    switch (correction.targetKind) {
      case 'campaign':
        return { icon: Megaphone, label: 'Campaign' };
      case 'voice_agent':
        return { icon: Phone, label: 'Voice agent' };
      case 'chat_agent':
        return { icon: MessageSquare, label: 'Chat agent' };
    }
  })();
  const ChangeIcon = changeMeta.icon;
  const TargetIcon = targetMeta.icon;
  const targetHref = correction.targetKind === 'campaign' ? `/campaigns` : `/agents`;

  return (
    <article className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-sunken px-4 py-2.5">
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 uppercase tracking-wide',
              changeMeta.chip,
            )}
          >
            <ChangeIcon size={11} />
            {changeMeta.label}
          </span>
          <span className="text-text-tertiary">·</span>
          <Link
            to={targetHref}
            className="inline-flex items-center gap-1 text-text-secondary hover:text-text-primary"
          >
            <TargetIcon size={11} />
            <span>{targetMeta.label} ·</span>
            <span className="font-semibold text-text-primary">{correction.targetName}</span>
          </Link>
        </div>
      </header>

      <div className="px-4 py-4">
        <h4 className="text-base font-semibold text-text-primary">{correction.title}</h4>
        <p className="mt-1 text-[12px] leading-snug text-text-secondary">{correction.condition}</p>

        {/* Before → After diff — the headline of the card */}
        <div className="mt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
            {correction.diff.field}
          </p>
          <div className="mt-1.5 grid items-stretch gap-0 sm:grid-cols-[1fr_auto_1fr]">
            {/* Current */}
            <div className="rounded-l-lg rounded-r-lg sm:rounded-r-none border border-rose-200 bg-rose-50/60 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Right now
              </p>
              <p className="mt-1 text-[12px] leading-snug text-text-primary">
                {correction.diff.current}
              </p>
            </div>
            {/* Arrow */}
            <div className="flex items-center justify-center px-2 py-1 sm:py-0">
              <ArrowRight size={16} className="text-text-tertiary" />
            </div>
            {/* Proposed */}
            <div className="rounded-l-lg rounded-r-lg sm:rounded-l-none border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                If you approve
              </p>
              <p className="mt-1 text-[12px] leading-snug text-text-primary">
                {correction.diff.proposed}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-emerald-700">
            <span className="font-semibold">Expected impact: </span>
            {correction.expectedImpact}
          </p>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface-sunken px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1 rounded-md border border-border-default bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-muted hover:text-text-primary"
          >
            <XIcon size={12} />
            Dismiss
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex items-center gap-1 rounded-md bg-cyan px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Check size={12} />
            {correction.approveLabel}
          </button>
        </div>
      </footer>
    </article>
  );
}

/* ─── Segment suggestion card (sub-section of Section 1) ─────────────────── */

function SegmentSuggestionCard({
  suggestion,
  onAccept,
  onDismiss,
}: {
  suggestion: SegmentSuggestion;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-bg-muted text-text-secondary">
            <Users size={13} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text-primary">{suggestion.name}</p>
            <p className="text-[10px] text-text-tertiary">From Segment Agent · {relTime(suggestion.proposedAt)}</p>
          </div>
        </div>
        <p className="shrink-0 text-right">
          <span className="text-sm font-semibold text-text-primary">
            {suggestion.estSize.toLocaleString('en-IN')}
          </span>
          <span className="block text-[10px] text-text-tertiary">contacts</span>
        </p>
      </div>
      <p className="text-[12px] leading-snug text-text-secondary">{suggestion.why}</p>
      <p className="rounded-md border border-border-subtle bg-surface-sunken px-2 py-1 font-mono text-[10px] text-text-secondary">
        {suggestion.definitionShort}
      </p>
      <div className="flex flex-wrap gap-1">
        {suggestion.tags.map((t) => (
          <span
            key={t}
            className="rounded-full bg-bg-muted px-1.5 py-0.5 text-[10px] font-medium text-text-secondary"
          >
            {t}
          </span>
        ))}
      </div>
      <div className="mt-1 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center gap-1 rounded-md border border-border-default bg-surface px-2.5 py-1 text-[11px] font-medium text-text-secondary hover:bg-bg-muted hover:text-text-primary"
        >
          <XIcon size={11} />
          Dismiss
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="inline-flex items-center gap-1 rounded-md bg-cyan px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
        >
          <Check size={11} />
          Add to library
        </button>
      </div>
    </article>
  );
}

/* ─── Channel performance table (sub-section of Section 2) ───────────────── */

const CHANNEL_DISPLAY: Record<
  ChannelPerfRow['channel'],
  { label: string; icon: typeof Sparkles; color: string }
> = {
  voice: { label: 'Voice', icon: Volume2, color: 'text-cyan' },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, color: 'text-emerald-600' },
  sms: { label: 'SMS', icon: Smartphone, color: 'text-amber-600' },
  rcs: { label: 'RCS', icon: Radio, color: 'text-violet-600' },
  email: { label: 'Email', icon: Mail, color: 'text-rose-600' },
};

function ChannelPerformanceTable({ rows }: { rows: ChannelPerfRow[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border-subtle">
      <table className="w-full text-[12px]">
        <thead className="bg-surface-sunken">
          <tr className="text-left text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
            <th className="px-3 py-2">Channel</th>
            <th className="px-2 py-2 text-right">Sent</th>
            <th className="px-2 py-2 text-right">Delivered</th>
            <th className="px-2 py-2 text-right">Responded</th>
            <th className="px-2 py-2 text-right">Converted</th>
            <th className="px-2 py-2 text-right">Conv. rate</th>
            <th className="px-2 py-2 text-right">Spend</th>
            <th className="px-3 py-2 text-right">7d Δ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle bg-surface">
          {rows.map((r) => {
            const meta = CHANNEL_DISPLAY[r.channel];
            const Icon = meta.icon;
            const conv = r.sent > 0 ? (r.converted / r.sent) * 100 : 0;
            const positive = r.conversionDeltaPp >= 0;
            return (
              <tr key={r.channel} className="text-text-primary">
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Icon size={13} className={meta.color} />
                    {meta.label}
                  </span>
                </td>
                <td className="px-2 py-2 text-right font-mono">{r.sent.toLocaleString('en-IN')}</td>
                <td className="px-2 py-2 text-right font-mono">{r.delivered.toLocaleString('en-IN')}</td>
                <td className="px-2 py-2 text-right font-mono">{r.responded.toLocaleString('en-IN')}</td>
                <td className="px-2 py-2 text-right font-mono">{r.converted.toLocaleString('en-IN')}</td>
                <td className="px-2 py-2 text-right font-mono font-semibold">{conv.toFixed(1)}%</td>
                <td className="px-2 py-2 text-right font-mono text-text-secondary">
                  ₹{(r.spend / 1000).toFixed(0)}k
                </td>
                <td className="px-3 py-2 text-right">
                  <span
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-mono',
                      positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
                    )}
                  >
                    {positive ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
                    {positive ? '+' : ''}
                    {r.conversionDeltaPp.toFixed(1)}pp
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
