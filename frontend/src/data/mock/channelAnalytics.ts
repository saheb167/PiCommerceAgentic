/**
 * Mock data backing the /analytics page (renamed "Channel Analytics").
 * Five channels with sent / delivered / opened / converted / cost / revenue
 * so the page can render KPI tiles, two bar charts, and a breakdown table.
 */

export type AnalyticsChannelId = 'sms' | 'whatsapp' | 'rcs' | 'ai_voice' | 'email';

export interface AnalyticsChannelRow {
  id: AnalyticsChannelId;
  name: string;
  sent: number;
  delivered: number;
  opened: number;
  converted: number;
  cost: number; // ₹
  revenue: number; // ₹
}

export const CHANNEL_ANALYTICS: AnalyticsChannelRow[] = [
  {
    id: 'sms',
    name: 'SMS',
    sent: 142810,
    delivered: 132240,
    opened: 28640,
    converted: 2856,
    cost: 28480,
    revenue: 268100,
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    sent: 98420,
    delivered: 95210,
    opened: 64320,
    converted: 3543,
    cost: 102100,
    revenue: 879000,
  },
  {
    id: 'rcs',
    name: 'RCS',
    sent: 21640,
    delivered: 19810,
    opened: 12420,
    converted: 757,
    cost: 4280,
    revenue: 40620,
  },
  {
    id: 'ai_voice',
    name: 'AI Voice',
    sent: 41320,
    delivered: 23840,
    opened: 23840, // for voice, "opened" = answered
    converted: 1611,
    cost: 372000,
    revenue: 1004400,
  },
  {
    id: 'email',
    name: 'Email',
    sent: 64210,
    delivered: 61420,
    opened: 24580,
    converted: 1862,
    cost: 6420,
    revenue: 73800,
  },
];

/**
 * Compute derived metrics for a row.
 */
export function rowMetrics(r: AnalyticsChannelRow) {
  const convRate = r.sent > 0 ? (r.converted / r.sent) * 100 : 0;
  const roi = r.cost > 0 ? r.revenue / r.cost : 0;
  const deliveryRate = r.sent > 0 ? (r.delivered / r.sent) * 100 : 0;
  const openRate = r.delivered > 0 ? (r.opened / r.delivered) * 100 : 0;
  return { convRate, roi, deliveryRate, openRate };
}
