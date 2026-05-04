import { Navigate, Routes, Route } from 'react-router-dom';

import { AgentHome } from '@/pages/AgentHome';
import { AgentActivity } from '@/pages/AgentActivity';

import { Campaigns } from '@/pages/Campaigns';
import { CreateCampaign } from '@/pages/CreateCampaign';
import { CampaignDetail } from '@/pages/CampaignDetail';
import { CampaignFlow } from '@/pages/CampaignFlow';
import { EditCampaign } from '@/pages/EditCampaign';

import { Agents } from '@/pages/Agents';
import { AgentBuilder } from '@/pages/AgentBuilder';
import { ChatAgentBuilder } from '@/pages/ChatAgentBuilder';
import { AgentDetail } from '@/pages/AgentDetail';

import { Tools } from '@/pages/Tools';

import { Audiences } from '@/pages/Audiences';
import { CreateSegmentSource } from '@/pages/CreateSegmentSource';
import { CreateSegmentFilters } from '@/pages/CreateSegmentFilters';
import { CreateSegmentCsv } from '@/pages/CreateSegmentCsv';

import { ContentLibrary } from '@/pages/ContentLibrary';
import { CreateContentTemplate } from '@/pages/CreateContentTemplate';

import { Monitoring } from '@/pages/Monitoring';
import { Analytics } from '@/pages/Analytics';

import { ChannelConfig } from '@/pages/ChannelConfig';
import { Integrations } from '@/pages/Integrations';
import { Settings } from '@/pages/Settings';

/**
 * Routing tree — Phase 1.
 * Source of truth: docs/IA.md §3.
 *
 * Old paths (/settings, /settings/integrations, /channels, /templates) are
 * redirected to their new homes during the transition. The /templates stub
 * page has been deleted; /templates redirects to /content-library.
 */
export function AppRoutes() {
  return (
    <Routes>
      {/* AGENTIC v6 — Agent Home is the landing surface */}
      <Route path="/" element={<AgentHome />} />
      <Route path="/activity" element={<AgentActivity />} />
      <Route path="/agent-settings" element={<Navigate to="/" replace />} />

      {/* BUILD — Campaigns (first per ADR 0002) */}
      <Route path="/campaigns" element={<Campaigns />} />
      <Route path="/campaigns/new" element={<CreateCampaign />} />
      <Route path="/campaigns/:id" element={<CampaignDetail />} />
      <Route path="/campaigns/:id/flow" element={<CampaignFlow />} />
      <Route path="/campaigns/:id/edit" element={<EditCampaign />} />

      {/* BUILD — Agents */}
      <Route path="/agents" element={<Agents />} />
      <Route path="/agents/new" element={<AgentBuilder />} />
      <Route path="/agents/new/chat" element={<ChatAgentBuilder />} />
      <Route path="/agents/:id/edit" element={<AgentBuilder mode="edit" />} />
      <Route path="/agents/:id" element={<AgentDetail />} />

      {/* BUILD — Tools (Knowledge Bases now scoped to agent configuration only) */}
      <Route path="/tools" element={<Tools />} />

      {/* BUILD — Audiences */}
      <Route path="/audiences" element={<Audiences />} />
      <Route path="/audiences/segments/new" element={<CreateSegmentSource />} />
      <Route path="/audiences/segments/new/filters" element={<CreateSegmentFilters />} />
      <Route path="/audiences/segments/new/csv" element={<CreateSegmentCsv />} />

      {/* BUILD — Content Library */}
      <Route path="/content-library" element={<ContentLibrary />} />
      <Route path="/content-library/templates/new" element={<CreateContentTemplate />} />
      {/* /content-ideas folded into the Ideas tab — Phase 3.6 */}
      <Route path="/content-ideas" element={<Navigate to="/content-library?tab=ideas" replace />} />

      {/* OBSERVE */}
      <Route path="/monitoring" element={<Monitoring />} />
      <Route path="/analytics" element={<Analytics />} />

      {/* CONFIGURE */}
      <Route path="/configure/channels" element={<ChannelConfig />} />
      <Route path="/configure/integrations" element={<Integrations />} />
      <Route path="/configure/workspace" element={<Settings />} />

      {/* Legacy redirects — keep one phase, then remove */}
      <Route path="/settings" element={<Navigate to="/configure/workspace" replace />} />
      <Route path="/settings/integrations" element={<Navigate to="/configure/integrations" replace />} />
      <Route path="/channels" element={<Navigate to="/configure/channels" replace />} />
      <Route path="/templates" element={<Navigate to="/content-library" replace />} />
      {/* Removed sections (sent home for now) */}
      <Route path="/dashboard" element={<Navigate to="/" replace />} />
      <Route path="/knowledge-bases" element={<Navigate to="/" replace />} />
      <Route path="/knowledge-bases/:id" element={<Navigate to="/" replace />} />
      <Route path="/monitoring/calls" element={<Navigate to="/monitoring" replace />} />
      <Route path="/monitoring/calls/:id" element={<Navigate to="/monitoring" replace />} />
      <Route path="/reports" element={<Navigate to="/analytics" replace />} />
      <Route path="/configure/team" element={<Navigate to="/configure/workspace" replace />} />
      <Route path="/configure/audit-log" element={<Navigate to="/activity" replace />} />

      {/* Catch-all → Agent Home */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
