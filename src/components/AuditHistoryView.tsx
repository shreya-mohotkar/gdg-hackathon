import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, Trash2, ArrowRight, WifiOff } from 'lucide-react';
import type { AuditReport, PlatformType, QueuedDraft } from '../types/audit';

interface AuditHistoryViewProps {
  audits: AuditReport[];
  queue: QueuedDraft[];
  isOnline: boolean;
  isSyncingQueue: boolean;
  onSelectAudit: (report: AuditReport) => void;
  onDeleteAudit: (id: string) => Promise<void>;
  onSyncQueue: () => Promise<void>;
  onDeleteQueued: (id: string) => Promise<void>;
  onNewAudit: () => void;
}

function platformShort(p: PlatformType): string {
  if (p === 'youtube_shorts') return 'YouTube Shorts';
  if (p === 'instagram_reels') return 'Instagram Reels';
  return 'LinkedIn';
}

export const AuditHistoryView: React.FC<AuditHistoryViewProps> = ({
  audits,
  queue,
  isOnline,
  isSyncingQueue,
  onSelectAudit,
  onDeleteAudit,
  onSyncQueue,
  onDeleteQueued,
  onNewAudit,
}) => {
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAudits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return audits.filter((a) => {
      if (platformFilter !== 'all' && a.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        a.sourceSummary.toLowerCase().includes(q) ||
        a.creatorNiche.toLowerCase().includes(q) ||
        (a.scriptText || '').toLowerCase().includes(q)
      );
    });
  }, [audits, platformFilter, searchQuery]);

  return (
    <div className="space-y-8">
      {/* Offline Commute Queue */}
      {queue.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Offline Commute Queue ({queue.length})
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Drafts captured offline with instant local pre-flight checks. Sync to run Gemini 2.5 Flash audits.
              </p>
            </div>
            <button
              type="button"
              onClick={onSyncQueue}
              disabled={!isOnline || isSyncingQueue}
              className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
            >
              {isOnline ? (
                <>
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                  {isSyncingQueue ? 'Syncing Queue...' : 'Sync All with Gemini'}
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  Waiting for Connection
                </>
              )}
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {queue.map((draft) => (
              <div
                key={draft.id}
                className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{platformShort(draft.platform)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{draft.creatorNiche}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Local Estimate {draft.preFlight.localScoreEstimate}/100
                    </span>
                    {draft.status === 'error' && draft.lastError && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-red-600">{draft.lastError}</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-800">
                    {draft.scriptText || draft.contentUrl || draft.mediaName || 'Untitled queued draft'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDeleteQueued(draft.id)}
                    aria-label="Remove queued draft"
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Saved Audits Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-6 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Saved Local Audits
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Stored locally in your browser so past predictions and rewrites stay readable offline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'instagram_reels', label: 'Reels' },
                  { id: 'youtube_shorts', label: 'Shorts' },
                  { id: 'linkedin', label: 'LinkedIn' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlatformFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    platformFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search audits..."
                className="w-48 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredAudits.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              {audits.length === 0 ? 'No saved audits yet' : 'No audits match this filter'}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              {audits.length === 0
                ? 'Run your first multimodal audit on a video, thumbnail, URL, or script to store predictions offline.'
                : 'Try clearing the search query or switching back to All platforms.'}
            </p>
            {audits.length === 0 && (
              <button
                type="button"
                onClick={onNewAudit}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Start First Audit
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Content Brief</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3 text-right">Readiness</th>
                  <th className="px-4 py-3 text-right">3s Hook</th>
                  <th className="px-4 py-3">Predicted Tier</th>
                  <th className="px-4 py-3 text-right">Date</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudits.map((audit) => (
                  <tr
                    key={audit.id}
                    className="group transition-colors hover:bg-slate-50/80"
                  >
                    <td className="max-w-sm px-6 py-3.5">
                      <button
                        type="button"
                        onClick={() => onSelectAudit(audit)}
                        className="text-left"
                      >
                        <div className="line-clamp-1 font-medium text-slate-900 group-hover:text-orange-700">
                          {audit.sourceSummary}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {audit.creatorNiche} · {audit.languageFocus}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {platformShort(audit.platform)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {audit.overallReadinessScore}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums text-slate-700">
                      {audit.hookScore}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {audit.predictedViewTier}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(audit.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAudit(audit)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAudit(audit.id)}
                          aria-label="Delete saved audit"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
