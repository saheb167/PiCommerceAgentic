import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  RefreshCcw,
  Sparkles,
  Pencil,
  CheckCircle2,
  Check,
  X,
  Workflow,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { CampaignWizard, INITIAL_DATA, type CampaignData } from '@/components/campaign/CampaignWizard';
import { CampaignPathPicker } from '@/components/campaign/CampaignPathPicker';
import type { CampaignTemplateKind } from '@/data/mock/campaignTemplates';
import type { ChannelType } from '@/types';
import { Button, cn, useToast } from '@/components/ui';
import { useCampaignStore } from '@/store/campaignStore';
import { usePhaseStore } from '@/store/phaseStore';
import { createJourneyNode } from '@/components/campaign/journey/journeyConstants';
import type {
  JourneyFlowEdge,
  JourneyFlowNode,
  JourneyNodeKind,
  CampaignJourneyState,
} from '@/components/campaign/journey/journeyTypes';
import { JourneyBuilderStep } from '@/components/campaign/journey/JourneyBuilderStep';

/**
 * /campaigns/new — agentic NL inlet (default) → agent design review →
 * wizard, with a manual-wizard escape hatch.
 *
 * Stages:
 *   1. natural   — Who / What / When / How brief.
 *   2. review    — Agent-designed plan (audience, channel mix, why, cohort table).
 *                  User can approve, tweak intent, or open the wizard for
 *                  full manual edits.
 *   3. pick      — Quick run vs Automated journey (manual escape hatch).
 *   4. wizard    — Multi-step builder, opens with seeded data.
 *
 * Drafts via location.state skip everything and jump straight to the wizard.
 */

export interface CreateCampaignLocationState {
  campaignDraft?: Partial<CampaignData>;
}

/** Carried in router state when navigating from review → /campaigns/:id/flow. */
export interface CampaignFlowLocationState {
  agentPlan?: AgentPlan;
  fromAgent?: boolean;
}

type Stage =
  | { kind: 'natural'; brief?: NaturalBrief }
  | { kind: 'review'; brief: NaturalBrief; plan: AgentPlan }
  | {
      /** Agent-mode journey canvas — no wizard chrome (no stepper, no wizard
       *  footer). The plan KPI strip stays at the top and our own action bar
       *  sits at the bottom (Back to plan + Approve & launch). */
      kind: 'agentJourney';
      brief: NaturalBrief;
      plan: AgentPlan;
      campaignData: CampaignData;
    }
  | { kind: 'pick' }
  | {
      kind: 'wizard';
      initialData: Partial<CampaignData>;
      from: 'natural' | 'pick' | 'state';
      /** Open the wizard on this 1-based step. Used when entering from
       *  "Edit in journey builder" so the user lands on Build Flow. */
      initialStep?: number;
    };

export function CreateCampaign() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const createCampaign = useCampaignStore((s) => s.createCampaign);
  const updateStatus = useCampaignStore((s) => s.updateStatus);

  const draftFromState = useMemo(() => {
    const st = location.state as CreateCampaignLocationState | null;
    return st?.campaignDraft;
  }, [location.state]);

  const [stage, setStage] = useState<Stage>(() => {
    if (draftFromState) {
      return { kind: 'wizard', initialData: draftFromState, from: 'state' };
    }
    return { kind: 'natural' };
  });

  function pickPath(kind: CampaignTemplateKind) {
    setStage({
      kind: 'wizard',
      initialData: {
        campaignType: kind === 'journey' ? 'journey' : 'simple_send',
      },
      from: 'pick',
    });
  }

  function startFromNaturalLanguage(brief: NaturalBrief) {
    const plan = mockPlanFromBrief(brief);
    setStage({ kind: 'review', brief, plan });
  }

  /**
   * Approve & launch — creates the campaign in the store, marks it active,
   * surfaces a toast, and navigates to the new campaign's detail page.
   */
  function approveAndLaunch(brief: NaturalBrief, plan: AgentPlan) {
    const campaign = createCampaign(buildCreateInputFromPlan(brief, plan));
    updateStatus(campaign.id, 'active');
    toast.toast({
      kind: 'success',
      title: 'Campaign launched',
      body: `${campaign.name} is now active. Agent will report progress on Agent Home.`,
    });
    navigate(`/campaigns/${campaign.id}`);
  }

  /**
   * Open in journey builder — opens the agent-mode canvas (no wizard chrome).
   * The plan KPI strip stays at the top, the agent\u2019s cohorts are loaded
   * as journey nodes, and the bottom action bar lets the user revert to the
   * review screen or approve & launch.
   */
  function openInJourneyBuilder(brief: NaturalBrief, plan: AgentPlan) {
    const journey = buildJourneyFromPlan(plan);
    const seed = inferCampaignDraft(brief, plan);
    const campaignData: CampaignData = {
      ...INITIAL_DATA,
      ...seed,
      campaignType: 'journey',
      name: plan.headerLabel.split(' \u00b7 ').slice(0, 2).join(' \u00b7 '),
      segmentId: plan.audience.segment.id,
      goal: { ...INITIAL_DATA.goal, ...(seed.goal ?? {}) },
      journey,
    };
    setStage({ kind: 'agentJourney', brief, plan, campaignData });
  }

  if (stage.kind === 'natural') {
    return (
      <NaturalLanguageInlet
        initialBrief={stage.brief}
        onSubmit={startFromNaturalLanguage}
        onUseManualWizard={() => setStage({ kind: 'pick' })}
      />
    );
  }

  if (stage.kind === 'review') {
    return (
      <AgentDesignReview
        brief={stage.brief}
        plan={stage.plan}
        onTweakIntent={() => setStage({ kind: 'natural', brief: stage.brief })}
        onApprove={() => approveAndLaunch(stage.brief, stage.plan)}
        onEditInJourneyBuilder={() => openInJourneyBuilder(stage.brief, stage.plan)}
      />
    );
  }

  if (stage.kind === 'agentJourney') {
    return (
      <AgentJourneyShell
        plan={stage.plan}
        campaignData={stage.campaignData}
        onCampaignDataChange={(updates) =>
          setStage({
            ...stage,
            campaignData: {
              ...stage.campaignData,
              ...updates,
              journey: updates.journey ?? stage.campaignData.journey,
            },
          })
        }
        onBackToPlan={() =>
          setStage({ kind: 'review', brief: stage.brief, plan: stage.plan })
        }
        onApprove={() => approveAndLaunch(stage.brief, stage.plan)}
      />
    );
  }

  if (stage.kind === 'pick') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Create campaign"
          subtitle="Pick how this campaign should run. You can start from a template once you're inside."
        />
        <Button
          variant="ghost"
          size="sm"
          iconLeft={<ArrowLeft size={14} />}
          onClick={() => setStage({ kind: 'natural' })}
          className="self-start"
        >
          Back to agent inlet
        </Button>
        <CampaignPathPicker onPick={pickPath} />
      </div>
    );
  }

  // wizard stage
  const backLabel =
    stage.from === 'pick'
      ? 'Switch path'
      : stage.from === 'natural'
        ? 'Back to agent plan'
        : 'Back';

  const backTarget: Stage =
    stage.from === 'pick' ? { kind: 'pick' } : { kind: 'natural' };

  return (
    <div className="flex flex-col gap-4">
      {stage.from !== 'state' && (
        <Button
          variant="ghost"
          size="sm"
          iconLeft={<ArrowLeft size={14} />}
          onClick={() => setStage(backTarget)}
          className="self-start"
        >
          {backLabel}
        </Button>
      )}
      <CampaignWizard initialData={stage.initialData} initialStep={stage.initialStep} />
    </div>
  );
}

// ===========================================================================
// Natural language inlet
// ===========================================================================

interface NaturalBrief {
  what: string;
  who: string;
  when: string;
  how: string;
}

const EMPTY_BRIEF: NaturalBrief = { what: '', who: '', when: '', how: '' };

interface SuggestedIntent {
  label: string;
  brief: NaturalBrief;
}

const SUGGESTED_INTENTS: SuggestedIntent[] = [
  {
    label: 'Recover DPD 30-60',
    brief: {
      what: 'Recover dues from DPD 30-60 personal-loan customers with outstanding above ₹50k.',
      who: 'Personal-loan customers in DPD 30-60 bucket, outstanding > ₹50k.',
      when: 'By 5 May (month-end). Voice attempts only between 10:00 and 19:00 IST.',
      how: 'Voice-first if it works for the cohort; fall back to WhatsApp, then SMS for non-responders. Max ₹5L spend.',
    },
  },
  {
    label: 'Push KYC completion',
    brief: {
      what: 'Get pending-KYC users to complete Video KYC.',
      who: 'Users who started but didn’t complete KYC in the last 30 days.',
      when: 'By Sunday end-of-day. Send between 09:00 and 21:00 IST.',
      how: 'WhatsApp template with deep link to KYC; SMS fallback after 24h.',
    },
  },
  {
    label: 'Insurance renewal',
    brief: {
      what: 'Drive renewal payments before policy lapse.',
      who: 'Health and motor insurance policies expiring in the next 30 days.',
      when: 'Start today. 3-touch sequence over 14 days, ending 3 days before expiry.',
      how: 'WhatsApp first with renewal link; AI voice on day 7 for non-clickers; SMS on day 12.',
    },
  },
  {
    label: 'PL top-up cross-sell',
    brief: {
      what: 'Offer a pre-approved personal-loan top-up.',
      who: 'Existing PL customers eligible for top-up, no DPD in last 6 months.',
      when: 'One-time send, this Friday 11:00 IST.',
      how: 'WhatsApp template with offer card; RCS fallback where supported.',
    },
  },
  {
    label: 'Reactivate dormant wallets',
    brief: {
      what: 'Reactivate dormant wallet users with a ₹50 cashback on next bill payment.',
      who: 'Wallet users in Maharashtra with no transaction in the last 90 days.',
      when: 'One-time broadcast, Saturday 10:00 IST.',
      how: 'RCS first; SMS fallback. Cap at 50,000 sends.',
    },
  },
];

interface NaturalLanguageInletProps {
  onSubmit: (brief: NaturalBrief) => void;
  onUseManualWizard: () => void;
  /** Re-hydrate the form when the user clicks "Tweak intent" on the review
   *  screen so they don\u2019t lose what they typed. */
  initialBrief?: NaturalBrief;
}

const FIELD_MIN: Record<keyof NaturalBrief, number> = {
  what: 8,
  who: 6,
  when: 4,
  how: 4,
};

function isFieldCaptured(key: keyof NaturalBrief, value: string): boolean {
  return value.trim().length >= FIELD_MIN[key];
}

function NaturalLanguageInlet({ onSubmit, onUseManualWizard, initialBrief }: NaturalLanguageInletProps) {
  const [brief, setBrief] = useState<NaturalBrief>(initialBrief ?? EMPTY_BRIEF);
  const [activeSuggestion, setActiveSuggestion] = useState<string | null>(null);

  const captured: Record<keyof NaturalBrief, boolean> = {
    what: isFieldCaptured('what', brief.what),
    who: isFieldCaptured('who', brief.who),
    when: isFieldCaptured('when', brief.when),
    how: isFieldCaptured('how', brief.how),
  };
  const capturedCount = Object.values(captured).filter(Boolean).length;
  const canSubmit = captured.what && capturedCount >= 3;

  function applySuggestion(s: SuggestedIntent) {
    setBrief(s.brief);
    setActiveSuggestion(s.label);
  }

  function updateField(key: keyof NaturalBrief, value: string) {
    setBrief((prev) => ({ ...prev, [key]: value }));
    if (activeSuggestion) setActiveSuggestion(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">
            What do you need to do?
          </h1>
          <Sparkles size={16} className="text-brand-500" />
        </div>
        <p className="text-[13px] leading-5 text-text-secondary">
          Describe the campaign in your own words. The agent designs it; you review and approve.
        </p>
      </div>

      {/* Suggestions — above the fields so user sees presets first */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] uppercase font-semibold tracking-[0.06em] text-text-tertiary mr-1">
          Suggested by agent
        </span>
        {SUGGESTED_INTENTS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => applySuggestion(s)}
            className={cn(
              'rounded-full px-2.5 h-7 inline-flex items-center text-[12px] transition-colors border',
              activeSuggestion === s.label
                ? 'bg-brand-500/10 text-brand-500 border-brand-500/40'
                : 'bg-surface-sunken text-text-secondary border-border-subtle hover:border-accent hover:text-text-primary',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Main intent card */}
      <div className="rounded-md border-2 border-text-primary/80 bg-surface p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] uppercase font-semibold tracking-[0.08em] text-brand-500">
            <Sparkles size={12} />
            Your intent
          </div>
          <CapturedBadge count={capturedCount} total={4} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <BriefField
            label="What"
            hint="Outcome"
            placeholder="e.g. Recover DPD 30-60 customers with outstanding > ₹50k by 5 May."
            value={brief.what}
            onChange={(v) => updateField('what', v)}
            captured={captured.what}
          />
          <BriefField
            label="Who"
            hint="Audience"
            placeholder="e.g. PL customers in DPD 30-60 with outstanding > ₹50k."
            value={brief.who}
            onChange={(v) => updateField('who', v)}
            captured={captured.who}
          />
          <BriefField
            label="When"
            hint="Timing"
            placeholder="e.g. By month-end. Voice 10:00–19:00 IST only."
            value={brief.when}
            onChange={(v) => updateField('when', v)}
            captured={captured.when}
          />
          <BriefField
            label="How"
            hint="Channels, fallbacks, budget"
            placeholder="e.g. Voice-first; WA fallback; max ₹5L."
            value={brief.how}
            onChange={(v) => updateField('how', v)}
            captured={captured.how}
          />
        </div>

        {/* CTA bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase font-semibold tracking-[0.06em] text-text-tertiary">
              Agent will infer
            </span>
            {['Audience', 'Channels', 'Timing', 'Compliance', 'Cost'].map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-surface-sunken px-2 h-5 inline-flex items-center text-[11px] text-text-secondary border border-border-subtle"
              >
                {chip}
              </span>
            ))}
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => onSubmit(brief)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-md px-4 text-[14px] font-semibold transition-colors',
              canSubmit
                ? 'bg-amber-400 text-[#1a1300] hover:bg-amber-300 shadow-[0_1px_0_rgba(0,0,0,0.04),0_1px_3px_rgba(202,138,4,0.35)]'
                : 'bg-amber-200/60 text-amber-900/50 cursor-not-allowed',
            )}
          >
            <Sparkles size={14} />
            Design my campaign
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* How-it-works — full 4-column block at the bottom */}
      <div className="rounded-md bg-surface-sunken border border-border-subtle p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <HowItWorksStep
            kind="you"
            stepLabel="Step 1 (you)"
            title="Declare intent"
            sub="~30 seconds in plain language"
          />
          <HowItWorksStep
            kind="agent"
            stepLabel="Agent works"
            title="Designs full plan"
            sub="~10 seconds — segments, channels, timing, fallbacks, content"
          />
          <HowItWorksStep
            kind="you"
            stepLabel="Step 2 (you)"
            title="Review & approve"
            sub="~3 minutes to read reasoning, tune if needed"
          />
          <HowItWorksStep
            kind="agent"
            stepLabel="Agent runs"
            title="Executes & reports"
            sub="Mid-campaign updates back to your home"
          />
        </div>
      </div>

      {/* Manual wizard escape hatch */}
      <div className="flex items-center justify-center gap-1.5 text-[13px] text-text-secondary">
        Need full manual control?
        <button
          type="button"
          onClick={onUseManualWizard}
          className="text-brand-500 font-medium hover:underline inline-flex items-center gap-1"
        >
          Use the manual wizard
          <ArrowRight size={13} />
        </button>
        <span className="text-text-tertiary">(6-step flow with all configuration exposed)</span>
      </div>
    </div>
  );
}

function CapturedBadge({ count, total }: { count: number; total: number }) {
  const complete = count === total;
  const enough = count >= 3;
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 h-6 text-[11px] font-medium border',
        complete
          ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30'
          : enough
            ? 'bg-amber-500/10 text-amber-700 border-amber-500/30'
            : 'bg-surface-sunken text-text-tertiary border-border-subtle',
      )}
    >
      {(complete || enough) && <Check size={11} />}
      <span className="tabular-nums">
        {count} of {total} captured
      </span>
    </div>
  );
}

function HowItWorksStep({
  kind,
  stepLabel,
  title,
  sub,
}: {
  kind: 'you' | 'agent';
  stepLabel: string;
  title: string;
  sub: string;
}) {
  const accent = kind === 'agent' ? 'text-brand-500' : 'text-text-secondary';
  return (
    <div className="flex flex-col gap-1">
      <div className={cn('font-mono text-[11px] uppercase tracking-[0.04em]', accent)}>
        → {stepLabel}
      </div>
      <div className="text-[13px] font-semibold text-text-primary">{title}</div>
      <div className="text-[12px] leading-5 text-text-secondary">{sub}</div>
    </div>
  );
}

interface BriefFieldProps {
  label: string;
  hint: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  captured: boolean;
}

function BriefField({ label, hint, placeholder, value, onChange, captured }: BriefFieldProps) {
  return (
    <label className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <span className="text-[11px] uppercase font-semibold tracking-[0.06em] text-text-primary">
          {label}
        </span>
        <span className="text-[11px] text-text-tertiary">{hint}</span>
        {captured && (
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-emerald-600">
            <Check size={11} />
            Captured
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        className={cn(
          'w-full rounded-md px-3 py-1.5 border',
          'text-[13px] leading-5 text-text-primary placeholder:text-text-tertiary',
          'focus:outline-none focus:ring-2',
          'resize-y min-h-[60px]',
          captured
            ? 'bg-emerald-500/[0.04] border-emerald-500/40 focus:border-emerald-500 focus:ring-emerald-500/20'
            : 'bg-surface-sunken border-border-default focus:border-brand-500 focus:ring-[color:var(--brand-100)]',
        )}
      />
    </label>
  );
}

// ===========================================================================
// Agent design review
// ===========================================================================

export interface AgentPlan {
  headerLabel: string; // "Recovery campaign · DPD 30-60 · ₹5L cap · until 5 May"
  audience: { value: string; sub: string; segment: { id: string; name: string } };
  subCohorts: { value: string; sub: string };
  channelMix: { value: string; sub: string };
  predicted: { value: string; sub: string };
  reasoning: { headline: string; detail: string }[];
  cohorts: PlanCohort[];
}

export type ChannelTint = 'voice' | 'wa' | 'sms' | 'rcs' | 'push';
export type FallbackTint = ChannelTint | 'none';

export interface PlanCohort {
  name: string;
  size: number;
  primary: { label: string; tint: ChannelTint };
  timing: string;
  fallbackChannel: { label: string; tint: FallbackTint };
  fallbackWindow: string; // e.g. '+24h', '+48h', '—'
  predConv: number | null; // null = not enough data
  conv: 'high' | 'mid' | 'low' | 'unknown';
}

interface AgentDesignReviewProps {
  brief: NaturalBrief;
  plan: AgentPlan;
  onTweakIntent: () => void;
  onApprove: () => void;
  onEditInJourneyBuilder: () => void;
}

type EditableField = 'primary' | 'timing' | 'fallbackChannel' | 'fallbackWindow';
type EditedRow = Partial<Pick<PlanCohort, EditableField>>;

const PRIMARY_OPTIONS: { tint: ChannelTint; label: string }[] = [
  { tint: 'voice', label: 'Voice' },
  { tint: 'wa', label: 'WhatsApp' },
  { tint: 'sms', label: 'SMS' },
  { tint: 'rcs', label: 'RCS' },
  { tint: 'push', label: 'Push' },
];

const FALLBACK_OPTIONS: { tint: FallbackTint; label: string }[] = [
  { tint: 'none', label: 'None' },
  { tint: 'voice', label: 'Voice' },
  { tint: 'wa', label: 'WhatsApp' },
  { tint: 'sms', label: 'SMS' },
  { tint: 'rcs', label: 'RCS' },
];

const TIMING_OPTIONS = ['9–11 AM', '12–2 PM', '4–6 PM', '6–8 PM', 'Spread'];
const WINDOW_OPTIONS = ['+6h', '+24h', '+48h', '+72h', '—'];

/**
 * Read-only attachment shown next to a channel select in edit mode.
 * - Voice → bound to a specific Voice Agent
 * - SMS / WhatsApp / RCS / Push → bound to a specific approved template
 * The user can change the channel here but NOT the template/agent (those
 * live in the Agents and Content Library pages).
 */
function assetForChannel(
  tint: ChannelTint,
): { kind: 'agent' | 'template'; label: string } {
  switch (tint) {
    case 'voice':
      return { kind: 'agent', label: 'Recovery Voice Agent · Hindi/Kannada' };
    case 'wa':
      return { kind: 'template', label: 'wa_recovery_premium_v2' };
    case 'sms':
      return { kind: 'template', label: 'sms_recovery_basic_v1' };
    case 'rcs':
      return { kind: 'template', label: 'rcs_recovery_card_v1' };
    case 'push':
      return { kind: 'template', label: 'push_recovery_v1' };
  }
}

function ChannelAssetLabel({ tint }: { tint: ChannelTint }) {
  const asset = assetForChannel(tint);
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] text-text-tertiary"
      title="Locked here. Change templates in Content Library; change agents in Agents."
    >
      <span className="font-mono uppercase tracking-[0.04em]">
        {asset.kind === 'agent' ? 'Agent' : 'Template'}:
      </span>
      <span className="text-text-secondary">{asset.label}</span>
    </span>
  );
}

function AgentDesignReview({
  brief: _brief,
  plan,
  onTweakIntent,
  onApprove,
  onEditInJourneyBuilder,
}: AgentDesignReviewProps) {
  const [editMode, setEditMode] = useState(false);
  const [edits, setEdits] = useState<Record<string, EditedRow>>({});
  const sidebarCollapsed = usePhaseStore((s) => s.sidebarCollapsed);
  const sidebarWidth = sidebarCollapsed ? 64 : 240;

  function patchEdit(name: string, patch: EditedRow) {
    setEdits((prev) => ({ ...prev, [name]: { ...(prev[name] ?? {}), ...patch } }));
  }

  function isModified(name: string): boolean {
    const e = edits[name];
    return !!e && Object.keys(e).length > 0;
  }

  function effective(c: PlanCohort): PlanCohort {
    const e = edits[c.name];
    if (!e) return c;
    return {
      ...c,
      primary: e.primary ?? c.primary,
      timing: e.timing ?? c.timing,
      fallbackChannel: e.fallbackChannel ?? c.fallbackChannel,
      fallbackWindow: e.fallbackWindow ?? c.fallbackWindow,
    };
  }

  const modifiedCount = plan.cohorts.filter((c) => isModified(c.name)).length;

  return (
    <div className="flex flex-col gap-5 pb-32">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">
            Here&apos;s what I&apos;ve designed for you
          </h1>
          <button
            type="button"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-brand-500 hover:bg-brand-500/10"
            title="Regenerate plan"
          >
            <RefreshCcw size={13} />
          </button>
        </div>
        <p className="text-[13px] leading-5 text-text-secondary">
          {plan.headerLabel}. Plan based on your tenant data and recent learnings.
        </p>
      </div>

      {/* KPI tile row */}
      <div className="rounded-md border border-border-subtle bg-surface p-3">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-2">
          <KpiTile
            label="Audience"
            value={plan.audience.value}
            sub={plan.audience.sub}
            link={{
              label: plan.audience.segment.name,
              to: `/audiences?segment=${plan.audience.segment.id}`,
            }}
          />
          <ArrowSep />
          <KpiTile label="Sub-cohorts" value={plan.subCohorts.value} sub={plan.subCohorts.sub} />
          <ArrowSep />
          <KpiTile
            label="Channel mix"
            value={plan.channelMix.value}
            sub={plan.channelMix.sub}
            highlight
          />
          <ArrowSep />
          <KpiTile label="Predicted" value={plan.predicted.value} sub={plan.predicted.sub} />
        </div>
      </div>

      {/* Why this plan */}
      <div
        className="rounded-md border bg-brand-500/5 p-5 flex flex-col gap-3"
        style={{ borderColor: 'rgba(124, 92, 255, 0.35)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-brand-500" />
            <span className="text-[14px] font-semibold text-text-primary">Why this plan</span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-text-tertiary">
            Reasoning surfaced · always visible
          </span>
        </div>
        <ul className="flex flex-col gap-2.5">
          {plan.reasoning.map((r) => (
            <li key={r.headline} className="flex gap-2 text-[13px] leading-5">
              <span className="text-brand-500 mt-0.5">→</span>
              <div className="text-text-secondary">
                <span className="font-semibold text-brand-500">{r.headline}</span> {r.detail}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* The cohort plan table */}
      <div className="rounded-md border border-border-subtle bg-surface flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border-subtle">
          <div>
            <div className="text-[14px] font-semibold text-text-primary">
              The {plan.cohorts.length}-cohort plan
            </div>
            <div className="text-[12px] text-text-secondary mt-0.5">
              {editMode
                ? 'Editing — change channel, timing, or fallback inline. Predicted conversion is hidden for edited rows until the agent re-runs.'
                : 'Click Edit to override channel, timing, or fallback for any row.'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {editMode && modifiedCount > 0 && (
              <span className="text-[11px] text-amber-700 bg-amber-500/10 border border-amber-500/30 rounded-full px-2 h-6 inline-flex items-center font-medium">
                {modifiedCount} row{modifiedCount === 1 ? '' : 's'} edited
              </span>
            )}
            {editMode ? (
              <>
                {modifiedCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    iconLeft={<X size={12} />}
                    onClick={() => setEdits({})}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  iconLeft={<Check size={12} />}
                  onClick={() => setEditMode(false)}
                >
                  Done
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                iconLeft={<Pencil size={12} />}
                onClick={() => setEditMode(true)}
              >
                Edit
              </Button>
            )}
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
                <th className="px-5 py-2.5">Fallback window</th>
                <th className="px-5 py-2.5 text-right">Pred. conv.</th>
              </tr>
            </thead>
            <tbody>
              {plan.cohorts.map((c) => {
                const eff = effective(c);
                const modified = isModified(c.name);
                return (
                  <tr
                    key={c.name}
                    className={cn(
                      'border-t border-border-subtle',
                      modified ? 'bg-amber-500/[0.04]' : 'hover:bg-surface-sunken/60',
                    )}
                  >
                    <td className="px-5 py-3 text-[13px] font-medium text-text-primary">
                      <div className="flex items-center gap-1.5">
                        {c.name}
                        {modified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 text-amber-700 text-[10px] font-semibold uppercase tracking-[0.04em] px-1.5 py-0.5">
                            Edited
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-[13px] text-text-secondary tabular-nums">
                      {c.size.toLocaleString('en-IN')}
                    </td>

                    {/* Primary */}
                    <td className="px-5 py-3">
                      {editMode ? (
                        <div className="flex flex-col gap-1">
                          <ChannelSelect
                            value={eff.primary.tint}
                            options={PRIMARY_OPTIONS}
                            onChange={(opt) =>
                              patchEdit(c.name, {
                                primary: { tint: opt.tint as ChannelTint, label: opt.label },
                              })
                            }
                          />
                          <ChannelAssetLabel tint={eff.primary.tint} />
                        </div>
                      ) : (
                        <ChannelPill label={eff.primary.label} tint={eff.primary.tint} />
                      )}
                    </td>

                    {/* Timing */}
                    <td className="px-5 py-3 text-[13px] text-text-secondary">
                      {editMode ? (
                        <InlineSelect
                          value={eff.timing}
                          options={TIMING_OPTIONS}
                          onChange={(v) => patchEdit(c.name, { timing: v })}
                        />
                      ) : (
                        eff.timing
                      )}
                    </td>

                    {/* Fallback channel */}
                    <td className="px-5 py-3">
                      {editMode ? (
                        <div className="flex flex-col gap-1">
                          <ChannelSelect
                            value={eff.fallbackChannel.tint}
                            options={FALLBACK_OPTIONS}
                            onChange={(opt) =>
                              patchEdit(c.name, {
                                fallbackChannel: {
                                  tint: opt.tint as FallbackTint,
                                  label: opt.label,
                                },
                              })
                            }
                          />
                          {eff.fallbackChannel.tint !== 'none' && (
                            <ChannelAssetLabel tint={eff.fallbackChannel.tint as ChannelTint} />
                          )}
                        </div>
                      ) : eff.fallbackChannel.tint === 'none' ? (
                        <span className="text-[13px] text-text-tertiary">None</span>
                      ) : (
                        <ChannelPill
                          label={eff.fallbackChannel.label}
                          tint={eff.fallbackChannel.tint as ChannelTint}
                        />
                      )}
                    </td>

                    {/* Fallback window */}
                    <td className="px-5 py-3 text-[13px] text-text-secondary">
                      {editMode ? (
                        <InlineSelect
                          value={eff.fallbackWindow}
                          options={WINDOW_OPTIONS}
                          onChange={(v) => patchEdit(c.name, { fallbackWindow: v })}
                          disabled={eff.fallbackChannel.tint === 'none'}
                        />
                      ) : eff.fallbackChannel.tint === 'none' ? (
                        <span className="text-text-tertiary">—</span>
                      ) : (
                        eff.fallbackWindow
                      )}
                    </td>

                    {/* Predicted conversion */}
                    <td className="px-5 py-3 text-right">
                      {modified ? (
                        <span
                          className="inline-flex items-center gap-1 text-[12px] text-amber-700"
                          title="Edited — re-run the agent to recompute"
                        >
                          <RefreshCcw size={11} />
                          Pending re-run
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'text-[13px] font-semibold tabular-nums',
                            c.conv === 'high' && 'text-emerald-600',
                            c.conv === 'mid' && 'text-amber-600',
                            c.conv === 'low' && 'text-rose-600',
                            c.conv === 'unknown' && 'text-text-tertiary',
                          )}
                        >
                          {c.predConv == null ? '— *' : `${c.predConv.toFixed(1)}%`}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action bar — fixed to the viewport bottom, offset by the sidebar width */}
      <div
        className="fixed bottom-0 right-0 z-30 px-4 py-3 bg-gradient-to-t from-bg via-bg/95 to-bg/0 transition-[left] duration-200"
        style={{ left: sidebarWidth }}
      >
        <div
          className={cn(
            'mx-auto max-w-full rounded-md border border-border-default bg-surface px-5 py-3',
            'flex flex-wrap items-center justify-between gap-3',
            'shadow-[0_-2px_12px_rgba(0,0,0,0.08),0_4px_16px_rgba(0,0,0,0.06)]',
            'backdrop-blur supports-[backdrop-filter]:bg-surface/95',
          )}
        >
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              iconLeft={<ArrowLeft size={14} />}
              onClick={onTweakIntent}
            >
              Tweak intent
            </Button>
            {modifiedCount > 0 && (
              <span className="text-[12px] text-amber-700">
                {modifiedCount} cohort{modifiedCount === 1 ? '' : 's'} edited — predictions will
                refresh after launch
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              iconLeft={<Workflow size={14} />}
              onClick={onEditInJourneyBuilder}
            >
              Edit in journey builder
            </Button>
            <Button
              variant="primary"
              size="lg"
              iconLeft={<CheckCircle2 size={16} />}
              onClick={onApprove}
            >
              Approve &amp; launch
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ===========================================================================
// Agent journey shell — replaces wizard chrome with the plan KPI strip on top
// and a custom action bar at the bottom.
// ===========================================================================

interface AgentJourneyShellProps {
  plan: AgentPlan;
  campaignData: CampaignData;
  onCampaignDataChange: (updates: Partial<CampaignData>) => void;
  onBackToPlan: () => void;
  onApprove: () => void;
}

function AgentJourneyShell({
  plan,
  campaignData,
  onCampaignDataChange,
  onBackToPlan,
  onApprove,
}: AgentJourneyShellProps) {
  const sidebarCollapsed = usePhaseStore((s) => s.sidebarCollapsed);
  const sidebarWidth = sidebarCollapsed ? 64 : 240;

  return (
    // Fill the main scroll container's height (px-8 py-5) so the KPI strip
    // stays pinned and only the canvas takes the remaining vertical space.
    <div className="flex flex-col gap-3 -my-1 h-[calc(100vh-2.5rem)] pb-20">
      {/* Header — keeps consistency with the review screen */}
      <div className="flex flex-col gap-0.5 shrink-0">
        <div className="flex items-center gap-2">
          <h1 className="text-[20px] font-semibold tracking-tight text-text-primary">
            {plan.headerLabel}
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-2 h-5 text-[10px] font-semibold uppercase tracking-[0.06em] text-brand-500">
            <Sparkles size={10} />
            Agent-designed
          </span>
        </div>
        <p className="text-[12px] text-text-secondary">
          Edit the journey on the canvas. Add nodes from the rail; click any node to configure it.
          Use Back to plan to return to the agent’s designed view.
        </p>
      </div>

      {/* KPI strip — same tiles as the review screen, no stepper */}
      <div className="rounded-md border border-border-subtle bg-surface p-2 shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-2">
          <KpiTile
            label="Audience"
            value={plan.audience.value}
            sub={plan.audience.sub}
            link={{
              label: plan.audience.segment.name,
              to: `/audiences?segment=${plan.audience.segment.id}`,
            }}
          />
          <ArrowSep />
          <KpiTile label="Sub-cohorts" value={plan.subCohorts.value} sub={plan.subCohorts.sub} />
          <ArrowSep />
          <KpiTile
            label="Channel mix"
            value={plan.channelMix.value}
            sub={plan.channelMix.sub}
            highlight
          />
          <ArrowSep />
          <KpiTile label="Predicted" value={plan.predicted.value} sub={plan.predicted.sub} />
        </div>
      </div>

      {/* Canvas — fills remaining height. Wizard footer is hidden; our own
          action bar at the viewport bottom replaces it. */}
      <div className="rounded-md border border-border-subtle bg-surface overflow-hidden flex-1 min-h-0">
        <JourneyBuilderStep
          campaignData={campaignData}
          onUpdate={onCampaignDataChange}
          hideFooter
        />
      </div>

      {/* Persistent action bar — fixed to viewport bottom, sidebar-aware */}
      <div
        className="fixed bottom-0 right-0 z-30 px-4 py-3 bg-gradient-to-t from-bg via-bg/95 to-bg/0 transition-[left] duration-200"
        style={{ left: sidebarWidth }}
      >
        <div
          className={cn(
            'mx-auto max-w-full rounded-md border border-border-default bg-surface px-5 py-3',
            'flex flex-wrap items-center justify-between gap-3',
            'shadow-[0_-2px_12px_rgba(0,0,0,0.08),0_4px_16px_rgba(0,0,0,0.06)]',
            'backdrop-blur supports-[backdrop-filter]:bg-surface/95',
          )}
        >
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              iconLeft={<ArrowLeft size={14} />}
              onClick={onBackToPlan}
            >
              Back to plan
            </Button>
            <span className="inline-flex items-center gap-1.5 text-[12px] text-text-secondary">
              <Sparkles size={12} className="text-brand-500" />
              Editing the agent’s journey
            </span>
          </div>
          <Button
            variant="primary"
            size="lg"
            iconLeft={<CheckCircle2 size={16} />}
            onClick={onApprove}
          >
            Approve &amp; launch
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChannelSelect<T extends { tint: string; label: string }>({
  value,
  options,
  onChange,
}: {
  value: string;
  options: T[];
  onChange: (opt: T) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => {
        const opt = options.find((o) => o.tint === e.target.value);
        if (opt) onChange(opt);
      }}
      className={cn(
        'h-7 rounded-md border border-border-default bg-surface px-2 text-[12px] text-text-primary',
        'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-100)]',
      )}
    >
      {options.map((o) => (
        <option key={o.tint} value={o.tint}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function InlineSelect({
  value,
  options,
  onChange,
  disabled,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-7 rounded-md border border-border-default bg-surface px-2 text-[12px] text-text-primary',
        'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-100)]',
        'disabled:opacity-50 disabled:cursor-not-allowed',
      )}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function KpiTile({
  label,
  value,
  sub,
  highlight,
  link,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
  link?: { label: string; to: string };
}) {
  return (
    <div className="flex flex-col gap-1.5 px-3 py-2">
      <span
        className={cn(
          'text-[10px] uppercase font-semibold tracking-[0.08em]',
          highlight
            ? 'inline-flex w-fit items-center rounded-sm bg-brand-500/15 text-brand-500 px-1.5 py-0.5'
            : 'text-text-tertiary',
        )}
      >
        {label}
      </span>
      <span className="text-[15px] font-semibold leading-5 text-text-primary">{value}</span>
      <span className="text-[12px] leading-4 text-text-secondary">{sub}</span>
      {link && (
        <Link
          to={link.to}
          className="mt-0.5 inline-flex w-fit items-center gap-1 text-[12px] font-medium text-brand-500 hover:underline"
          title="Open this segment in Audiences"
        >
          <span className="truncate max-w-[220px]">{link.label}</span>
          <ArrowRight size={11} />
        </Link>
      )}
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

const CHANNEL_TINT: Record<PlanCohort['primary']['tint'], string> = {
  voice: 'bg-brand-500/10 text-brand-500',
  wa: 'bg-emerald-500/10 text-emerald-700',
  sms: 'bg-cyan-500/10 text-cyan-700',
  rcs: 'bg-blue-500/10 text-blue-700',
  push: 'bg-amber-500/10 text-amber-700',
};

function ChannelPill({ label, tint }: { label: string; tint: PlanCohort['primary']['tint'] }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 h-6 text-[12px] font-medium',
        CHANNEL_TINT[tint],
      )}
    >
      {label}
    </span>
  );
}

// ===========================================================================
// Plan → CampaignStore input
// ===========================================================================

const TINT_TO_CHANNEL: Record<ChannelTint, ChannelType> = {
  voice: 'ai_voice',
  wa: 'whatsapp',
  sms: 'sms',
  rcs: 'rcs',
  push: 'push_notification',
};

/**
 * Build a CreateCampaignInput from the agent plan + brief. Used by both
 * "Approve & launch" and "Edit in journey builder" paths.
 */
function buildCreateInputFromPlan(brief: NaturalBrief, plan: AgentPlan) {
  // Total audience — sum of cohort sizes (more accurate than parsing the label).
  const segmentSize = plan.cohorts.reduce((acc, c) => acc + c.size, 0);
  const segmentReachable = Math.round(segmentSize * 0.94);

  // Dedupe primary channels across cohorts → ChannelType[].
  const channels: ChannelType[] = Array.from(
    new Set(plan.cohorts.map((c) => TINT_TO_CHANNEL[c.primary.tint])),
  );

  // Budget — try to read "₹5L" / "₹2.5L" from the brief, else default to ₹3L.
  const capMatch = brief.how.match(/₹\s?(\d+(?:\.\d+)?)\s?l/i);
  const budgetAllocated = capMatch ? Math.round(Number(capMatch[1]) * 100_000) : 300_000;

  // Strip any trailing schedule fragment from the header for a cleaner name.
  const name = plan.headerLabel.split(' · ').slice(0, 2).join(' · ');

  return {
    name,
    segmentId: plan.audience.segment.id,
    segmentName: plan.audience.segment.name,
    segmentSize,
    segmentReachable,
    channels,
    budgetAllocated,
  };
}

// ===========================================================================
// Plan → Journey canvas (nodes + edges)
// ===========================================================================

const TINT_TO_NODE_KIND: Record<ChannelTint, JourneyNodeKind> = {
  voice: 'voice_agent',
  wa: 'whatsapp_message',
  sms: 'sms',
  rcs: 'rcs_message',
  push: 'push',
};

function makeEdge(
  source: string,
  target: string,
  sourceHandle?: string,
): JourneyFlowEdge {
  return {
    id: `je_${source}_${target}_${sourceHandle ?? 'd'}`,
    source,
    target,
    sourceHandle,
    type: 'journeyBezier',
    animated: true,
    style: { stroke: '#94A3B8', strokeWidth: 1.5 },
  };
}

function withConfigured(node: JourneyFlowNode, label?: string): JourneyFlowNode {
  return {
    ...node,
    data: {
      ...node.data,
      ...(label ? { label } : {}),
      configured: false,
      needsConfig: true,
    },
  };
}

/**
 * Build a journey canvas from the agent\u2019s plan.
 * Layout (left → right):
 *   Entry trigger → AB split (one branch per cohort) →
 *   per cohort: Primary channel → Wait → Fallback channel → Exit
 */
function buildJourneyFromPlan(plan: AgentPlan): CampaignJourneyState {
  const nodes: JourneyFlowNode[] = [];
  const edges: JourneyFlowEdge[] = [];

  const colX = (i: number) => 100 + i * 240;
  const rowY = (i: number) => 80 + i * 200;
  const midY = rowY(Math.max(0, Math.floor((plan.cohorts.length - 1) / 2)));

  // Entry trigger
  const entry = createJourneyNode('entry_trigger', { x: colX(0), y: midY });
  nodes.push(entry);

  // Traffic split — one variant per cohort. Marked readOnly so the config
  // panel renders sub-segment details (name + size + description) instead of
  // editable variant inputs. The agent owns this routing; users edit cohorts
  // on the review screen.
  const split = createJourneyNode('ab_split', { x: colX(1), y: midY });
  const totalSize = plan.cohorts.reduce((s, x) => s + x.size, 0) || 1;
  const splitVariants = plan.cohorts.map((c, i) => ({
    label: c.name,
    percent: Math.max(1, Math.round((c.size / totalSize) * 100)),
    handle: `variant_${i}`,
  }));
  const cohortDetails = plan.cohorts.map((c, i) => ({
    name: c.name,
    size: c.size,
    percent: splitVariants[i].percent,
    description:
      c.fallbackChannel.tint === 'none'
        ? `${c.primary.label} at ${c.timing}. No fallback.`
        : `${c.primary.label} at ${c.timing}, falls back to ${c.fallbackChannel.label} after ${c.fallbackWindow}.`,
  }));
  split.data = {
    ...split.data,
    label: 'Traffic split',
    typeLabel: 'Traffic split',
    variantCount: 'custom',
    customCount: plan.cohorts.length,
    variants: splitVariants.map(({ label, percent }) => ({ label, percent })),
    cohortDetails,
    readOnly: true,
    configured: true,
    needsConfig: false,
  };
  nodes.push(split);
  edges.push(makeEdge(entry.id, split.id));

  // Per-cohort lane
  plan.cohorts.forEach((cohort, i) => {
    const y = rowY(i);

    const primary = withConfigured(
      createJourneyNode(TINT_TO_NODE_KIND[cohort.primary.tint], { x: colX(2), y }),
      `${cohort.primary.label} \u2014 ${cohort.timing}`,
    );
    nodes.push(primary);
    edges.push(makeEdge(split.id, primary.id, splitVariants[i].handle));

    if (cohort.fallbackChannel.tint === 'none') {
      const exit = createJourneyNode('exit', { x: colX(3), y });
      nodes.push(exit);
      edges.push(makeEdge(primary.id, exit.id));
      return;
    }

    const wait = withConfigured(
      createJourneyNode('wait', { x: colX(3), y }),
      `Wait ${cohort.fallbackWindow}`,
    );
    wait.data = {
      ...wait.data,
      waitType: 'duration',
      durationValue: parseInt(cohort.fallbackWindow.replace(/[^0-9]/g, ''), 10) || 24,
      durationUnit: 'hours',
    };
    nodes.push(wait);
    edges.push(makeEdge(primary.id, wait.id));

    const fallback = withConfigured(
      createJourneyNode(TINT_TO_NODE_KIND[cohort.fallbackChannel.tint as ChannelTint], {
        x: colX(4),
        y,
      }),
      `${cohort.fallbackChannel.label} \u2014 fallback`,
    );
    nodes.push(fallback);
    edges.push(makeEdge(wait.id, fallback.id));

    const exit = createJourneyNode('exit', { x: colX(5), y });
    nodes.push(exit);
    edges.push(makeEdge(fallback.id, exit.id));
  });

  return { nodes, edges };
}

// ===========================================================================
// Mock plan generation
// ===========================================================================

/**
 * Pure heuristic mock — no LLM call. Inspect the brief, tweak the audience
 * size, headline, and channel mix to feel responsive to what the user typed.
 * The cohort table itself is mostly fixed; we only re-skin labels and
 * channel selection so the demo feels alive.
 */
function mockPlanFromBrief(brief: NaturalBrief): AgentPlan {
  const composed = composeIntent(brief).toLowerCase();
  const channels = detectChannels(composed);

  const isRecovery = /\bdpd\b|recover|overdue|repay|collection/.test(composed);
  const isRenewal = /renew|expire|expiry|policy|insurance/.test(composed);
  const isReactivation = /reactivat|dormant|lapsed|inactive|wallet/.test(composed);
  const isOnboarding = /onboard|kyc|activation|first transaction|new user/.test(composed);
  const isCrossSell = /cross[\s-]*sell|top[\s-]*up|upsell|offer|cashback|pre[\s-]*approved/.test(
    composed,
  );

  const themeLabel = isRecovery
    ? 'Recovery campaign'
    : isRenewal
      ? 'Renewal campaign'
      : isReactivation
        ? 'Reactivation campaign'
        : isOnboarding
          ? 'Onboarding campaign'
          : isCrossSell
            ? 'Cross-sell campaign'
            : 'Outreach campaign';

  const audienceSize = isRecovery
    ? 46812
    : isRenewal
      ? 38450
      : isReactivation
        ? 64210
        : isOnboarding
          ? 21870
          : 33150;

  const segment = isRecovery
    ? { id: 'seg-pl-dpd-30-60', name: 'PL · DPD 30-60 · OS > ₹50k' }
    : isRenewal
      ? { id: 'seg-policy-expiring-30d', name: 'Policies expiring in 30 days' }
      : isReactivation
        ? { id: 'seg-wallet-dormant-90d', name: 'Wallet · dormant 90+ days' }
        : isOnboarding
          ? { id: 'seg-kyc-pending-30d', name: 'KYC pending · last 30 days' }
          : isCrossSell
            ? { id: 'seg-pl-eligible-topup', name: 'PL · top-up eligible · clean 6mo' }
            : { id: 'seg-active-base', name: 'Active base · custom filter' };

  // Channel mix percentages — bias toward what the user asked for, but always
  // surface a multi-channel split because the agent's job is to pick the best.
  const mix = buildChannelMix(channels);

  const headerBits: string[] = [themeLabel];
  if (isRecovery) headerBits.push('DPD 30-60');
  if (brief.how.toLowerCase().includes('₹')) {
    const cap = brief.how.match(/₹\s?(\d+(?:\.\d+)?)\s?l/i);
    if (cap) headerBits.push(`₹${cap[1]}L cap`);
  }
  if (brief.when.toLowerCase().includes('month-end')) headerBits.push('until 5 May');
  else if (brief.when.toLowerCase().includes('friday')) headerBits.push('this Friday');
  else if (brief.when.toLowerCase().includes('saturday')) headerBits.push('this Saturday');

  return {
    headerLabel: headerBits.join(' · '),
    audience: {
      value: `${audienceSize.toLocaleString('en-IN')} contacts`,
      sub: 'From 1M base · filtered by your intent + compliance',
      segment,
    },
    subCohorts: {
      value: '4 cohorts identified',
      sub: 'Behavioural + value + geographic clustering',
    },
    channelMix: {
      value: mix.label,
      sub: 'Optimised cost-per-conversion per cohort',
    },
    predicted: {
      value: `${(isRecovery ? 8.7 : isRenewal ? 11.4 : isReactivation ? 6.2 : 9.1).toFixed(1)}% conversion · ₹${
        isRecovery ? '4.18' : isRenewal ? '3.62' : isReactivation ? '2.95' : '3.41'
      }L spend`,
      sub: 'Within your cap · 7-day window',
    },
    reasoning: buildReasoning({ isRecovery, isRenewal, isReactivation, isOnboarding, isCrossSell }),
    cohorts: buildCohorts(audienceSize, channels),
  };
}

function buildChannelMix(channels: ChannelType[]): { label: string } {
  // If user mentioned voice → bias high
  if (channels.includes('ai_voice')) {
    return { label: 'Voice 39% · WA 30% · SMS 28% · RCS 3%' };
  }
  if (channels.includes('whatsapp') && channels.includes('rcs')) {
    return { label: 'WA 48% · RCS 32% · SMS 20%' };
  }
  if (channels.includes('whatsapp')) {
    return { label: 'WA 56% · SMS 32% · Voice 12%' };
  }
  if (channels.includes('rcs')) {
    return { label: 'RCS 50% · WA 30% · SMS 20%' };
  }
  if (channels.includes('sms')) {
    return { label: 'SMS 60% · WA 30% · Voice 10%' };
  }
  return { label: 'WA 45% · SMS 30% · Voice 25%' };
}

function buildReasoning(flags: {
  isRecovery: boolean;
  isRenewal: boolean;
  isReactivation: boolean;
  isOnboarding: boolean;
  isCrossSell: boolean;
}): { headline: string; detail: string }[] {
  const out: { headline: string; detail: string }[] = [];

  if (flags.isRecovery) {
    out.push({
      headline: 'Voice gets 39% of contacts, not 100%.',
      detail:
        "Voice converts well in this DPD bucket but costs 25× more than SMS. I've sent voice only to the 18,340 cohort where voice converts at 11.2% — earning its cost. Cheaper channels handle the rest where SMS/WA convert at 4–7%.",
    });
  } else if (flags.isReactivation) {
    out.push({
      headline: 'Skipped voice for this audience.',
      detail:
        'Dormant wallet users have 0.4% answer rate on voice. SMS+RCS converts 3.1× cheaper for the same outcome.',
    });
  } else if (flags.isRenewal) {
    out.push({
      headline: 'WhatsApp template carries day-1.',
      detail:
        'Renewal click-through is 4.6× higher when the template links directly to the policy page. Voice only triggers on day 7 for non-clickers.',
    });
  } else if (flags.isOnboarding) {
    out.push({
      headline: 'WhatsApp deep-link beats SMS by 3.1×.',
      detail:
        'Recent onboarding cohorts (last 30d) show CTR of 18% on WA template vs 5.8% on SMS. SMS reserved as a 24h fallback.',
    });
  } else {
    out.push({
      headline: 'WhatsApp picked as the hero channel.',
      detail:
        'Highest engagement for this segment in the last 14 days. Voice held back to control cost.',
    });
  }

  out.push({
    headline: 'Tier-2/3 cohort gets Kannada voice based on a learning from 4 days ago.',
    detail:
      'Last campaign showed 3.1× better response in regional language for this geography. Stable across the last 4 campaigns — applying with confidence.',
  });

  out.push({
    headline: 'Evening windows for voice (6–8 PM) per your week-old learning.',
    detail: '23% conversion lift over morning windows in your DPD 30-60 voice campaigns.',
  });

  out.push({
    headline: 'Excluded 47k contacts who failed compliance / fatigue gates.',
    detail:
      '22k by frequency cap, 15k by DND/consent, 10k by other rules. Full breakdown available.',
  });

  out.push({
    headline: 'Held back 5% as control group.',
    detail: 'No contact, used to measure incremental lift attributable to the campaign.',
  });

  return out;
}

function buildCohorts(totalAudience: number, channels: ChannelType[]): PlanCohort[] {
  const useVoice = channels.includes('ai_voice') || channels.length === 0;
  const useWA = channels.includes('whatsapp') || channels.length === 0;

  // Distribute audience across 4 cohorts
  const high = Math.round(totalAudience * 0.39);
  const mid = Math.round(totalAudience * 0.27);
  const low = Math.round(totalAudience * 0.305);
  const new_ = Math.max(totalAudience - high - mid - low, 0);

  return [
    {
      name: 'High-value · evening-active',
      size: high,
      primary: useVoice
        ? { label: 'Voice (Kannada/HI)', tint: 'voice' }
        : { label: 'WhatsApp', tint: 'wa' },
      timing: '6–8 PM',
      fallbackChannel: useVoice
        ? { label: 'WhatsApp', tint: 'wa' }
        : { label: 'SMS', tint: 'sms' },
      fallbackWindow: '+24h',
      predConv: 11.2,
      conv: 'high',
    },
    {
      name: 'WA-engaged · morning-active',
      size: mid,
      primary: useWA ? { label: 'WhatsApp', tint: 'wa' } : { label: 'RCS', tint: 'rcs' },
      timing: '9–11 AM',
      fallbackChannel: { label: 'Voice', tint: 'voice' },
      fallbackWindow: '+24h',
      predConv: 8.4,
      conv: 'mid',
    },
    {
      name: 'Low engagement · all-day',
      size: low,
      primary: { label: 'SMS', tint: 'sms' },
      timing: 'Spread',
      fallbackChannel: { label: 'Voice', tint: 'voice' },
      fallbackWindow: '+48h',
      predConv: 4.1,
      conv: 'low',
    },
    {
      name: 'New contacts · no history',
      size: new_,
      primary: useVoice ? { label: 'Voice', tint: 'voice' } : { label: 'WhatsApp', tint: 'wa' },
      timing: '9–11 AM',
      fallbackChannel: { label: 'WhatsApp', tint: 'wa' },
      fallbackWindow: '+24h',
      predConv: null,
      conv: 'unknown',
    },
  ];
}

// ===========================================================================
// Lightweight intent → wizard draft inference
// ===========================================================================

function inferCampaignDraft(brief: NaturalBrief, plan: AgentPlan): Partial<CampaignData> {
  const composed = composeIntent(brief);
  const lower = composed.toLowerCase();

  const journeySignals = [
    'journey',
    'sequence',
    'ladder',
    'after ',
    'then ',
    'fall back',
    'fallback',
    'retry',
    'step',
    'multi-step',
    'multi step',
    'drop the',
    'drop them',
    'abandon',
    'onboard',
    'onboarding',
    'reminder',
    'nudge sequence',
    'follow up',
    'follow-up',
    '3-touch',
    '4-touch',
    'day 7',
    'day 12',
  ];
  // If the agent designed a 4-cohort plan with fallbacks, that's a journey.
  const isJourney =
    journeySignals.some((kw) => lower.includes(kw)) ||
    plan.cohorts.some((c) => c.fallbackChannel.tint !== 'none');

  const channels = detectChannels(lower);
  const draft: Partial<CampaignData> = {
    campaignType: isJourney ? 'journey' : 'simple_send',
    goal: {
      description: composed,
      goals: [],
      goalsOperator: 'and',
      tentativeBudget: '',
    },
  };

  if (channels.length > 0) draft.channels = channels;
  return draft;
}

function detectChannels(lower: string): ChannelType[] {
  const channels: ChannelType[] = [];
  if (/\bsms\b/.test(lower)) channels.push('sms');
  if (/whats\s*app|wa\b/.test(lower)) channels.push('whatsapp');
  if (/\brcs\b/.test(lower)) channels.push('rcs');
  if (/\bvoice\b|\bcall\b|\bivr\b/.test(lower)) channels.push('ai_voice');
  if (/push\s*notification|in[-\s]?app/.test(lower)) channels.push('push_notification');
  return channels;
}

function composeIntent(brief: NaturalBrief): string {
  const parts: string[] = [];
  if (brief.what.trim()) parts.push(brief.what.trim());
  if (brief.who.trim()) parts.push(`Audience: ${brief.who.trim()}`);
  if (brief.when.trim()) parts.push(`Timing: ${brief.when.trim()}`);
  if (brief.how.trim()) parts.push(`Approach: ${brief.how.trim()}`);
  return parts.join('\n\n');
}
