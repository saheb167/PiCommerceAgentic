/**
 * Mock data for the agentic surfaces (Agent Home, Activity Feed, Agent Settings).
 * v6 introduces:
 *  - persistent agents that propose, execute, learn and detect
 *  - graduated autonomy (Observe / Propose / Semi / Full)
 *  - workspace-level pause + audit-friendly action taxonomy
 *
 * Everything here is mock. Wire to a real agent-orchestrator service when ready.
 */

export type AgentId =
  | 'campaign_agent'
  | 'watch_agent'
  | 'voice_agent'
  | 'chat_agent'
  | 'content_agent';

export type AutonomyLevel = 'observe' | 'propose' | 'semi' | 'full';

export type ActionKind =
  | 'proposed'
  | 'executed'
  | 'learned'
  | 'detected'
  | 'paused'
  | 'errored';

export interface AgentDefinition {
  id: AgentId;
  name: string;
  /** Short role description shown next to the agent name. */
  role: string;
  defaultLevel: AutonomyLevel;
  /** Recent approval rate (proposals or detections accepted), 0–1. */
  approvalRate: number;
  /** Approvals trajectory points (last 5 weeks) — for the trust-trajectory chart. */
  trajectory: number[];
  /** Hard-coded guardrails the user cannot disable. */
  guardrails: string[];
}

export const AGENTS: AgentDefinition[] = [
  {
    id: 'campaign_agent',
    name: 'Campaign Agent',
    role: 'Designs and proposes campaigns based on goals and detected opportunities',
    defaultLevel: 'propose',
    approvalRate: 0.87,
    trajectory: [0.71, 0.74, 0.79, 0.83, 0.87],
    guardrails: [
      'Cannot exceed ₹10L spend per campaign without approval',
      'Cannot contact premium-tier customers via bot voice',
      'Cannot run during holidays unless explicitly enabled',
      'Cannot bypass TRAI / RBI / IRDAI compliance gates',
      'Cannot launch into use-cases not in your approved playbook',
      'Cannot exceed tenant-set frequency caps',
    ],
  },
  {
    id: 'watch_agent',
    name: 'Watch Agent',
    role: 'Detects patterns, anomalies, and opportunities. Reports without acting.',
    defaultLevel: 'semi',
    approvalRate: 0.94,
    trajectory: [0.88, 0.9, 0.91, 0.93, 0.94],
    guardrails: [
      'Auto-applies fatigue suppressions only',
      'Anomaly alerts only — never launches campaigns',
      'Cannot disable any other agent',
    ],
  },
  {
    id: 'voice_agent',
    name: 'Voice Agent',
    role: 'Handles outbound voice calls within campaigns. Logs disposition.',
    defaultLevel: 'full',
    approvalRate: 0.92,
    trajectory: [0.86, 0.88, 0.9, 0.91, 0.92],
    guardrails: [
      'TRAI 9 AM – 9 PM enforced',
      'RBI Recovery rules enforced (no calls before 8 AM / after 7 PM)',
      'Recording mandatory',
      'Disposition logging required',
    ],
  },
  {
    id: 'chat_agent',
    name: 'Chat Agent',
    role: 'Handles inbound WhatsApp + chat conversations. Branches journey based on intent.',
    defaultLevel: 'semi',
    approvalRate: 0.91,
    trajectory: [0.84, 0.86, 0.88, 0.9, 0.91],
    guardrails: [
      'Standard flows only',
      'Escalates to human for high-value or sensitive interactions',
      'No payment instructions without auth',
    ],
  },
  {
    id: 'content_agent',
    name: 'Content Agent',
    role: 'Generates campaign content with compliance flags. Suggests A/B variants.',
    defaultLevel: 'propose',
    approvalRate: 0.78,
    trajectory: [0.65, 0.7, 0.73, 0.76, 0.78],
    guardrails: [
      'All content compliance-checked before send',
      'Brand voice enforced',
      'No claims without source citation',
    ],
  },
];

/* ─── Proposals (Agent Home headline) ────────────────────────────────────── */

export interface AgentProposal {
  id: string;
  agentId: AgentId;
  /** ISO timestamp. */
  proposedAt: string;
  /** Headline for the card. */
  title: string;
  /** Plain-language reasoning shown under "Why this". */
  why: string;
  /** Cited learnings (small chips that link to the learnings list). */
  citedLearnings?: string[];
  /** Time-sensitivity: hard window the proposal closes. */
  timeSensitivity?: { label: string; expiresAt: string } | { label: 'Standing'; expiresAt: null };
  /** Stats shown in the card grid. */
  stats: {
    addressable: number;
    channels: string[];
    estSpendMax: string;
    window: string;
  };
  /** Halt-trigger — what would make the agent stop mid-flight. */
  haltTrigger: string;
  priority: 'high' | 'standard';
  /** Used to badge recurring vs one-shot proposals. */
  recurring?: boolean;
  /** Multi-agent trace — which agents touched this proposal in what order. */
  trace: Array<{ agentId: AgentId; verb: string }>;
}

export const PENDING_PROPOSALS: AgentProposal[] = [
  {
    id: 'prop-recovery-dpd-60-90',
    agentId: 'campaign_agent',
    proposedAt: new Date(Date.now() - 6 * 60 * 1000).toISOString(),
    title: 'Recovery campaign for DPD 60-90 cohort that escalated this morning',
    why: '3,412 contacts moved from DPD 30-60 to DPD 60-90 overnight (month-end roll). Historically, contacting this cohort within 48h of escalation recovers 2.3× more than waiting. Smart plan ready: 4 sub-cohorts, voice-led for high-value, WA fallback. Predicted recovery ₹38–52L over 7 days.',
    citedLearnings: ['Evening voice +23%', 'Kannada voice for Tier-2 +3.1×'],
    timeSensitivity: {
      label: 'Time-sensitive · expires in 6h',
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
    },
    stats: {
      addressable: 3412,
      channels: ['Voice', 'WA', 'SMS'],
      estSpendMax: '₹2.8L',
      window: 'Today → +7d',
    },
    haltTrigger:
      'Agent will halt automatically if conversion drops below 4% on Day 2 or if DND complaints exceed 0.2%.',
    priority: 'high',
    trace: [
      { agentId: 'watch_agent', verb: 'detected escalation' },
      { agentId: 'campaign_agent', verb: 'designed plan' },
      { agentId: 'content_agent', verb: 'drafted variants' },
      { agentId: 'campaign_agent', verb: 'self-checked compliance' },
    ],
  },
  {
    id: 'prop-kyc-reengagement',
    agentId: 'campaign_agent',
    proposedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    title: 'KYC re-engagement push — pending users active in last 30 days',
    why: '12,440 KYC-pending users showed activity in the last 30 days (login, transaction). Cohort has 4.1× higher KYC completion rate vs. inactive base. WhatsApp-led with video tutorial; SMS fallback. Low-cost campaign optimised for completion, not urgency.',
    timeSensitivity: { label: 'Standing', expiresAt: null },
    stats: {
      addressable: 12440,
      channels: ['WhatsApp', 'SMS'],
      estSpendMax: '₹14k',
      window: 'Today → +14d',
    },
    haltTrigger:
      'Agent will pause if WhatsApp delivery rate drops below 90% or if cost-per-completion exceeds ₹1.50.',
    priority: 'standard',
    trace: [
      { agentId: 'watch_agent', verb: 'identified backlog' },
      { agentId: 'campaign_agent', verb: 'designed plan' },
      { agentId: 'content_agent', verb: 'drafted variants' },
    ],
  },
  {
    id: 'prop-insurance-renewal-may',
    agentId: 'campaign_agent',
    proposedAt: new Date(Date.now() - 22 * 60 * 60 * 1000).toISOString(),
    title: 'Insurance renewal for policies expiring in 30 days',
    why: '8,120 active health insurance policies expiring within 30 days. Standing monthly cadence performed well — last 3 cycles renewed 31–38% of cohort. Same plan structure as before. Auto-runs 1st of each month if approved as recurring.',
    timeSensitivity: { label: 'Standing', expiresAt: null },
    stats: {
      addressable: 8120,
      channels: ['WhatsApp', 'Email', 'Voice'],
      estSpendMax: '₹62k',
      window: 'Recurring · monthly',
    },
    haltTrigger:
      'Agent will halt this cycle if renewal rate drops below 22% (last 3-cycle floor was 31%).',
    priority: 'standard',
    recurring: true,
    trace: [
      { agentId: 'watch_agent', verb: 'detected expiries' },
      { agentId: 'campaign_agent', verb: 'cloned last cycle' },
      { agentId: 'content_agent', verb: 'refreshed copy' },
    ],
  },
];

/* ─── Running campaigns ──────────────────────────────────────────────────── */
// Section 2 on Agent Home now reads the real campaign list from
// `usePhaseData().campaigns` (filtered to status === 'active'), so the same
// campaigns appear on Agent Home, the Campaigns page, and as filter options
// in Channel Analytics. The previous separate `RUNNING_CAMPAIGNS` mock has
// been removed to keep these surfaces in sync.

/* ─── Recent learnings (visible compounding intelligence) ────────────────── */

export interface AgentLearning {
  id: string;
  agentId: AgentId;
  whenRelative: string;
  body: string;
  reverted?: boolean;
  confidence: number; // 0..1
}

export const RECENT_LEARNINGS: AgentLearning[] = [
  {
    id: 'learn-evening-voice',
    agentId: 'campaign_agent',
    whenRelative: 'yesterday',
    body: 'Your DPD 30-60 voice campaigns convert 23% better when called between 6–8 PM than 10 AM–12 PM. Updated the default Recovery scheduling to favour evening windows. You can review or revert this in Agent Settings.',
    confidence: 0.91,
  },
  {
    id: 'learn-kannada-voice',
    agentId: 'campaign_agent',
    whenRelative: '2 days ago',
    body: 'Tier-2 customers in Karnataka respond 3.1× better to Kannada voice than English voice. Switched default voice language for that cohort. Stable across last 4 campaigns — high confidence.',
    confidence: 0.95,
  },
];

/* ─── Course-correction alerts on running things (was "Opportunities") ───── */

/**
 * Course-correction change types.
 * - For campaigns: WHO (audience), WHEN (timing), CHANNEL.
 * - For voice / chat agents: PROMPT (script / instructions tweak).
 */
export type CorrectionChangeType = 'audience' | 'timing' | 'channel' | 'prompt';

export interface AgentCourseCorrection {
  id: string;
  /** Which type of asset this correction applies to. */
  targetKind: 'campaign' | 'voice_agent' | 'chat_agent';
  /** Display name of the asset being corrected. */
  targetName: string;
  /** Optional id we can deep-link into. */
  targetId?: string;
  /** What kind of change this is — drives the chip on the card. */
  changeType: CorrectionChangeType;
  /** Headline for the alert card. */
  title: string;
  /** Detected condition — what the agent saw. */
  condition: string;
  /** Recommended fix — what the agent will do if you approve. */
  recommendation: string;
  /** Estimated outcome if applied. */
  expectedImpact: string;
  /** Side-by-side diff for the before/after view. */
  diff: {
    field: string;
    /** What is true right now. */
    current: string;
    /** What it becomes if approved. */
    proposed: string;
  };
  /** Optional metric snapshot shown alongside the recommendation. */
  metric?: { label: string; value: string; delta?: string };
  /** Single-button action verb the user clicks to approve. */
  approveLabel: string;
}

export const COURSE_CORRECTIONS: AgentCourseCorrection[] = [
  {
    id: 'cc-recovery-voice-answer-drop',
    targetKind: 'campaign',
    targetName: 'High-LTV Re-engagement',
    targetId: 'camp-001',
    changeType: 'channel',
    title: 'Voice answer rate slipping in afternoon window',
    condition:
      'Today between 12 PM – 3 PM, voice answer rate dropped to 41% (vs predicted 58%). 2,140 contacts in the Voice-evening cohort are at risk of being burned without a connect.',
    recommendation:
      'Re-route the 2,140 contacts from Voice (afternoon) → WhatsApp this evening, then attempt Voice again tomorrow 6–8 PM.',
    expectedImpact: '+0.4pp conversion · no spend change · saves ~₹14k in wasted dial cost',
    metric: { label: 'Voice answer rate', value: '41%', delta: '−17pp vs predicted' },
    diff: {
      field: 'Channel for 2,140 contacts (12 PM – 3 PM today)',
      current: 'Voice · 41% answer rate · ₹14k wasted dial cost projected',
      proposed: 'WhatsApp tonight + Voice retry tomorrow 6–8 PM · est. 58% answer',
    },
    approveLabel: 'Approve re-route',
  },
  {
    id: 'cc-kyc-fatigue-conflict',
    targetKind: 'campaign',
    targetName: 'KYC Completion Drive',
    targetId: 'camp-002',
    changeType: 'audience',
    title: '412 contacts will hit frequency cap if today\'s KYC send fires',
    condition:
      '412 of today\'s 8,200 KYC contacts have already received 4 messages from concurrent Recovery this week. Sending will breach your 5/7d tenant cap and may trigger fatigue suppressions.',
    recommendation:
      'Suppress these 412 contacts from today\'s send and queue them for next week\'s cycle.',
    expectedImpact: 'Preserves long-term contactability · saves ~₹260 in WA spend',
    metric: { label: 'At-risk contacts', value: '412' },
    diff: {
      field: '412 contacts in today\'s KYC send',
      current: 'Will send → breaches 5/7d cap · risks fatigue suppression',
      proposed: 'Suppress today · queue for next week\'s cycle (cap resets)',
    },
    approveLabel: 'Approve suppression',
  },
  {
    id: 'cc-voice-agent-hangup',
    targetKind: 'voice_agent',
    targetName: 'Recovery Voice Agent · v3',
    changeType: 'prompt',
    title: 'Voice agent hang-up rate spiking on opening line',
    condition:
      'Last 200 calls show 34% hang-up within first 10 seconds (baseline: 12%). LLM-as-judge flags the opening greeting as too transactional for the recovery use-case.',
    recommendation:
      'Switch the opening line to the empathetic variant ("Hi, this is Priya from Paytm — do you have a quick moment?") and re-evaluate after 100 calls.',
    expectedImpact: 'Expected hang-up reduction to ~14% · +1.8pp answer-completion rate',
    metric: { label: 'Hang-up <10s', value: '34%', delta: '+22pp vs baseline' },
    diff: {
      field: 'Voice agent opening line (first 10 seconds)',
      current: '"This is a call from Paytm regarding your account." · 34% hang-up',
      proposed: '"Hi, this is Priya from Paytm — do you have a quick moment?" · ~14% expected hang-up',
    },
    approveLabel: 'Approve script change',
  },
  {
    id: 'cc-recovery-spend-pace',
    targetKind: 'campaign',
    targetName: 'High-LTV Re-engagement',
    targetId: 'camp-001',
    changeType: 'audience',
    title: 'Spend pace running 8% under cap — capacity to widen audience',
    condition:
      'At Day 3, ₹1.82L spent of ₹4.18L predicted. On current pace you\'ll close ~₹3.85L. Voice-evening cohort is converting above plan (10.4% vs 11.2% target — within bounds).',
    recommendation:
      'Add 4,200 contacts from the adjacent DPD 30-60 medium-outstanding cohort to use the remaining headroom this cycle.',
    expectedImpact: '+₹6.2L recovered (estimate) · stays within original ₹4.18L cap',
    metric: { label: 'Spend used', value: '43%', delta: 'Day 3 of 7' },
    diff: {
      field: 'Audience size for High-LTV Re-engagement',
      current: '46,812 contacts · ₹3.85L projected spend (under ₹4.18L cap)',
      proposed: '51,012 contacts · ₹4.18L projected spend (full cap utilised)',
    },
    approveLabel: 'Approve audience expansion',
  },
  {
    id: 'cc-kyc-shift-window',
    targetKind: 'campaign',
    targetName: 'KYC Completion Drive',
    targetId: 'camp-002',
    changeType: 'timing',
    title: 'WhatsApp opens peak at 10–11 AM — shift today\'s send 2 hours earlier',
    condition:
      'Last 14 days of WA-led KYC sends show open rate peaks at 10–11 AM (28%) versus 1–2 PM (18%) for the same cohort. Today\'s send is scheduled for 1 PM.',
    recommendation:
      'Move today\'s send window from 1 PM → 10 AM. Same audience, same content, different time slot.',
    expectedImpact: '+8–10pp open rate · +1.4pp expected KYC completion',
    diff: {
      field: 'Send time for today\'s KYC batch',
      current: 'Scheduled 1 PM IST · est. 18% open rate',
      proposed: 'Reschedule to 10 AM IST · est. 28% open rate',
    },
    approveLabel: 'Approve time shift',
  },
  {
    id: 'cc-chat-handoff-rule',
    targetKind: 'chat_agent',
    targetName: 'Recovery Chat Agent · v2',
    changeType: 'prompt',
    title: 'Chat agent escalating low-value queries to humans too aggressively',
    condition:
      'Last 500 sessions: 38% escalated to human handoff. 62% of those escalations were resolvable via the standing FAQ — the agent\'s handoff rule is firing too early.',
    recommendation:
      'Tighten the handoff rule to escalate only when sentiment turns negative or the user explicitly asks for a human.',
    expectedImpact: 'Expected handoff drop from 38% → ~12% · saves ~₹38k / month in human-agent capacity',
    diff: {
      field: 'Chat agent handoff rule',
      current: 'Escalates on any unanswered question · 38% sessions hand off',
      proposed: 'Escalates only on negative sentiment or explicit request · ~12% expected handoff',
    },
    approveLabel: 'Approve rule tightening',
  },
];

/* ─── Segment suggestions (Segment Agent proposals — section 1) ─────────── */

export interface SegmentSuggestion {
  id: string;
  proposedAt: string;
  /** Suggested segment name. */
  name: string;
  /** Plain-language reasoning. */
  why: string;
  /** Cohort size after compliance + dedupe. */
  estSize: number;
  /** How the segment is constructed in plain English. */
  definitionShort: string;
  /** Tags surfaced as chips. */
  tags: string[];
}

export const SEGMENT_SUGGESTIONS: SegmentSuggestion[] = [
  {
    id: 'seg-dpd-30-tier2-active',
    proposedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    name: 'DPD 30 · Tier-2 cities · App-active 7d',
    why: 'This cohort has 38% higher promise-to-pay rate vs your average DPD-30 base when contacted within 7 days of last app login. Currently not isolated as a segment.',
    estSize: 4280,
    definitionShort: 'DPD bucket = 30, City tier = 2, last_app_open ≤ 7d, KYC = complete',
    tags: ['Recovery', 'Tier-2', 'High-intent'],
  },
  {
    id: 'seg-pl-eligible-salary-credit',
    proposedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    name: 'PL pre-approved · Salary credit on 1st',
    why: 'Customers receiving salary on the 1st of the month show 2.4× higher loan acceptance when offered between the 2nd and 5th. This cohort isn\'t in your existing segments.',
    estSize: 12640,
    definitionShort: 'Pre-approved limit ≥ ₹2L, salary_credit_day = 1, no active loan',
    tags: ['Cross-sell', 'Pre-approved', 'Time-window'],
  },
];

/* ─── Channel performance for the running-now strip (section 2) ──────────── */

export interface ChannelPerfRow {
  channel: 'voice' | 'whatsapp' | 'sms' | 'rcs' | 'email';
  sent: number;
  delivered: number;
  responded: number;
  converted: number;
  spend: number;
  /** Rolling 7-day delta in conversion pp. */
  conversionDeltaPp: number;
}

export const CHANNEL_PERFORMANCE: ChannelPerfRow[] = [
  { channel: 'voice',    sent: 18420, delivered: 10680, responded: 4280, converted: 1420, spend: 178000, conversionDeltaPp: +0.6 },
  { channel: 'whatsapp', sent: 22640, delivered: 21950, responded: 6420, converted:  980, spend:  21800, conversionDeltaPp: +0.2 },
  { channel: 'sms',      sent: 14820, delivered: 13780, responded:  890, converted:  240, spend:   2960, conversionDeltaPp: -0.1 },
  { channel: 'rcs',      sent:  5240, delivered:  4810, responded:  640, converted:  120, spend:    520, conversionDeltaPp: +0.4 },
];

/* ─── "Currently watching" strip (continuous-loop framing) ───────────────── */

export const CURRENTLY_WATCHING: string[] = [
  'DPD escalations',
  'Insurance expiries within 30d',
  'KYC backlog activity',
  'Wallet activation funnel',
  'WhatsApp delivery health',
];

/* ─── Activity feed ──────────────────────────────────────────────────────── */

export interface AgentActivityEntry {
  id: string;
  agentId: AgentId;
  kind: ActionKind;
  at: string; // ISO
  title: string;
  body: string;
  deepLink?: { label: string; href: string };
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60 * 1000).toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();

export const ACTIVITY_FEED: AgentActivityEntry[] = [
  {
    id: 'act-1',
    agentId: 'campaign_agent',
    kind: 'proposed',
    at: minutesAgo(6),
    title:
      'Proposed Recovery campaign for DPD 60-90 escalation cohort (3,412 contacts) — awaiting approval',
    body: 'Detected overnight roll from DPD 30-60 → 60-90. Predicted recovery ₹38–52L. Plan ready.',
    deepLink: { label: 'Review proposal', href: '/' },
  },
  {
    id: 'act-2',
    agentId: 'campaign_agent',
    kind: 'executed',
    at: minutesAgo(72),
    title:
      'Sent 4,820 voice calls scheduled for 6–8 PM yesterday in Recovery DPD 30-60 campaign',
    body: 'Disposition: 58% answered · 19% promise-to-pay · 3% paid same-day. Within predicted range.',
    deepLink: { label: 'View dispositions', href: '/campaigns' },
  },
  {
    id: 'act-3',
    agentId: 'watch_agent',
    kind: 'detected',
    at: hoursAgo(3),
    title:
      'Detected unusual spike in Pune branch recovery (2.4× baseline this week, no campaign change)',
    body: 'Flagged for investigation. No proposed action — anomaly may be exogenous.',
    deepLink: { label: 'View anomaly', href: '/' },
  },
  {
    id: 'act-4',
    agentId: 'campaign_agent',
    kind: 'learned',
    at: hoursAgo(7),
    title: 'Updated default Recovery scheduling to favour evening windows (6–8 PM)',
    body: 'Based on last 12 Recovery DPD 30-60 campaigns: 23% conversion lift in evenings vs mornings. Stable across cohorts. Applied as default for Recovery use-case; existing campaigns unchanged.',
    deepLink: { label: 'View details', href: '/activity' },
  },
  {
    id: 'act-5',
    agentId: 'campaign_agent',
    kind: 'executed',
    at: hoursAgo(11),
    title:
      'Mid-campaign re-routing in Recovery DPD 30-60 — switched 2,140 contacts from Voice to WhatsApp',
    body: 'Voice answer rate dropped to 41% in afternoon window (vs predicted 58%). Re-routed to WA to preserve cost-per-conversion. Predicted impact: +0.4pp conversion, no spend change.',
    deepLink: { label: 'View decision', href: '/campaigns' },
  },
  {
    id: 'act-6',
    agentId: 'campaign_agent',
    kind: 'paused',
    at: hoursAgo(16),
    title:
      'Paused KYC re-engagement send to 1,420 contacts — frequency cap conflict with concurrent Recovery',
    body: 'Tenant rule: max 5 contacts per 7d. Recovery campaign already used 3 contacts for these users. KYC paused to next cycle. Resumes in 4 days.',
    deepLink: { label: 'View details', href: '/activity' },
  },
  {
    id: 'act-7',
    agentId: 'voice_agent',
    kind: 'errored',
    at: hoursAgo(19),
    title: 'Carrier API timeout on 312 voice calls in Recovery batch (2:14–2:18 PM)',
    body: 'Carrier returned HTTP 504 on Airtel route. Calls re-queued with 30-min backoff; 280 succeeded on retry. 32 still queued — will fall back to SMS if not connected by 4 PM today.',
    deepLink: { label: 'View error trace', href: '/activity' },
  },
  {
    id: 'act-8',
    agentId: 'campaign_agent',
    kind: 'proposed',
    at: hoursAgo(20),
    title:
      'Proposed KYC long-tail re-engagement (12,440 contacts) — approved by you 14 minutes later',
    body: 'Plan: WhatsApp-led with SMS fallback, 14-day window, ₹1.2L cap. Now running.',
    deepLink: { label: 'View campaign', href: '/campaigns' },
  },
  {
    id: 'act-9',
    agentId: 'campaign_agent',
    kind: 'learned',
    at: daysAgo(2),
    title:
      'Learned: Tier-2 Karnataka customers respond 3.1× better to Kannada voice than English voice',
    body: 'Cross-validated across 4 recent Recovery campaigns. Switched default voice language for that cohort. High confidence — applied without intervention required.',
    deepLink: { label: 'View details', href: '/activity' },
  },
  {
    id: 'act-10',
    agentId: 'watch_agent',
    kind: 'detected',
    at: daysAgo(2),
    title: 'Detected fatigue pattern: 1,842 contacts saturated with no engagement (5+ touches, 0 response)',
    body: 'Recommended 30-day cooldown across all campaigns. Awaiting your direction.',
    deepLink: { label: 'Apply suppression', href: '/' },
  },
];

/* ─── Workspace-level state ──────────────────────────────────────────────── */

export interface WorkspaceAgentState {
  /** Global pause — when true all autonomous + proposing agents are halted. */
  pausedUntil: string | null;
}

export const INITIAL_WORKSPACE_STATE: WorkspaceAgentState = {
  pausedUntil: null,
};
