import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock,
  FileVideo,
  History,
  Image as ImageIcon,
  Link as LinkIcon,
  Menu,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { AuditHistoryView } from './components/AuditHistoryView';
import { AuditReportView } from './components/AuditReportView';
import { PlaybookView } from './components/PlaybookView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  listAudits,
  listPlaybookItems,
  listQueuedDrafts,
  removeAudit,
  removePlaybookItem,
  removeQueuedDraft,
  runLocalPreFlightCheck,
  saveAudit,
  savePlaybookItem,
  saveQueuedDraft,
} from './lib/localStore';
import type {
  AuditReport,
  LanguageFocus,
  PlatformType,
  QueuedDraft,
  SavedPlaybookItem,
} from './types/audit';

type WorkspaceView = 'studio' | 'report' | 'history' | 'playbook';

const SAMPLE_THUMBNAIL_PATH = '/src/assets/images/sample_cafe_reel_1796315708618.jpg';

const SAMPLE_CREATOR_BRIEF = {
  platform: 'instagram_reels' as PlatformType,
  languageFocus: 'hinglish' as LanguageFocus,
  creatorNiche: 'Local Neighborhood Cafe · Mumbai',
  contentUrl: '',
  scriptText: `Most people think ₹40 filter coffee can't beat a ₹350 cafe latte—watch what happens at 7 AM in Dadar!
Humne 18 saal purani brass davara technique rakhi, par beans Coorg ke fresh roast use kiye.
Aaj Vidya's Kaapi House pe roz 400+ log queue lagate hain. Tumhara morning order kya hota hai—strong kaapi ya cold brew? Comment madhe nakki sanga!`,
  captionDraft:
    'Morning rush at Vidya’s Kaapi House, Dadar. Brass filter coffee meets fresh Coorg roast. Drop your go-to coffee order below!',
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [view, setView] = useState<WorkspaceView>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Studio form state
  const [platform, setPlatform] = useState<PlatformType>('instagram_reels');
  const [languageFocus, setLanguageFocus] = useState<LanguageFocus>('hinglish');
  const [creatorNiche, setCreatorNiche] = useState('Local Business / Creator');
  const [contentUrl, setContentUrl] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);

  // Operational state
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  // Local-first persisted collections
  const [audits, setAudits] = useState<AuditReport[]>([]);
  const [queue, setQueue] = useState<QueuedDraft[]>([]);
  const [playbook, setPlaybook] = useState<SavedPlaybookItem[]>([]);
  const [activeReport, setActiveReport] = useState<AuditReport | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshLocalData = useCallback(async () => {
    const [a, q, p] = await Promise.all([
      listAudits(),
      listQueuedDrafts(),
      listPlaybookItems(),
    ]);
    setAudits(a);
    setQueue(q);
    setPlaybook(p);
  }, []);

  useEffect(() => {
    refreshLocalData();
  }, [refreshLocalData]);

  // Manage object URL cleanup
  useEffect(() => {
    return () => {
      if (mediaPreviewUrl && mediaPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(mediaPreviewUrl);
      }
    };
  }, [mediaPreviewUrl]);

  const preFlight = useMemo(
    () =>
      runLocalPreFlightCheck({
        platform,
        languageFocus,
        scriptText,
        captionDraft,
        contentUrl,
        hasMedia: !!mediaFile,
      }),
    [platform, languageFocus, scriptText, captionDraft, contentUrl, mediaFile]
  );

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    const validTypes = [
      'video/mp4',
      'video/quicktime',
      'video/webm',
      'image/png',
      'image/jpeg',
      'image/webp',
    ];
    if (!validTypes.includes(file.type)) {
      setAuditError('Unsupported file format. Please upload MP4, MOV, WebM, PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setAuditError('File exceeds 20 MB limit. Trim the clip or upload a key thumbnail frame.');
      return;
    }
    setAuditError(null);
    if (mediaPreviewUrl && mediaPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
  };

  const handleClearMedia = () => {
    if (mediaPreviewUrl && mediaPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }
    setMediaFile(null);
    setMediaPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSampleBrief = async () => {
    setAuditError(null);
    setStatusNotice(null);
    setPlatform(SAMPLE_CREATOR_BRIEF.platform);
    setLanguageFocus(SAMPLE_CREATOR_BRIEF.languageFocus);
    setCreatorNiche(SAMPLE_CREATOR_BRIEF.creatorNiche);
    setContentUrl(SAMPLE_CREATOR_BRIEF.contentUrl);
    setScriptText(SAMPLE_CREATOR_BRIEF.scriptText);
    setCaptionDraft(SAMPLE_CREATOR_BRIEF.captionDraft);

    try {
      const resp = await fetch(SAMPLE_THUMBNAIL_PATH);
      if (resp.ok) {
        const blob = await resp.blob();
        const file = new File([blob], 'vidyas_kaapi_house_frame.jpg', { type: 'image/jpeg' });
        handleSelectFile(file);
      }
    } catch {
      // Sample works with script alone even if offline before image cached
    }
  };

  const handleResetStudio = () => {
    setContentUrl('');
    setScriptText('');
    setCaptionDraft('');
    handleClearMedia();
    setAuditError(null);
    setStatusNotice(null);
    setView('studio');
  };

  const handleQueueOfflineDraft = async () => {
    setAuditError(null);
    setStatusNotice(null);

    if (!contentUrl.trim() && !scriptText.trim() && !mediaFile) {
      setAuditError('Add a URL, script draft, or video/thumbnail before saving to your commute queue.');
      return;
    }

    let mediaBase64: string | undefined;
    if (mediaFile) {
      if (mediaFile.size > 4 * 1024 * 1024) {
        setAuditError(
          'Videos over 4 MB cannot be cached inside offline browser storage. Save your script/thumbnail now and attach the video once online.'
        );
        return;
      }
      mediaBase64 = await fileToBase64(mediaFile);
    }

    const draft: QueuedDraft = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      platform,
      languageFocus,
      creatorNiche: creatorNiche.trim() || 'Solo Creator',
      contentUrl: contentUrl.trim(),
      scriptText: scriptText.trim(),
      captionDraft: captionDraft.trim(),
      mediaName: mediaFile?.name,
      mediaType: mediaFile?.type,
      mediaBase64,
      preFlight,
      status: 'queued',
    };

    await saveQueuedDraft(draft);
    await refreshLocalData();
    setStatusNotice('Saved to Offline Commute Queue with local pre-flight diagnostics.');
  };

  const handleRunGeminiAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditError(null);
    setStatusNotice(null);

    if (!contentUrl.trim() && !scriptText.trim() && !mediaFile) {
      setAuditError('Paste a content URL, write a script/caption, or upload a video or thumbnail.');
      return;
    }

    if (!isOnline) {
      await handleQueueOfflineDraft();
      return;
    }

    setIsAuditing(true);
    try {
      const formData = new FormData();
      formData.append('platform', platform);
      formData.append('languageFocus', languageFocus);
      formData.append('creatorNiche', creatorNiche.trim() || 'Solo Creator');
      if (contentUrl.trim()) formData.append('contentUrl', contentUrl.trim());
      if (scriptText.trim()) formData.append('scriptText', scriptText.trim());
      if (captionDraft.trim()) formData.append('captionDraft', captionDraft.trim());
      if (mediaFile) formData.append('mediaFile', mediaFile);

      const res = await fetch('/api/audit', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Audit request failed.');
      }

      const report = data.report as AuditReport;
      await saveAudit(report);
      await refreshLocalData();
      setActiveReport(report);
      setView('report');
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to complete audit.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSyncQueue = async () => {
    if (!isOnline || queue.length === 0) return;
    setIsSyncingQueue(true);
    let syncedCount = 0;

    for (const draft of queue) {
      try {
        const res = await fetch('/api/audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform: draft.platform,
            languageFocus: draft.languageFocus,
            creatorNiche: draft.creatorNiche,
            contentUrl: draft.contentUrl,
            scriptText: draft.scriptText,
            captionDraft: draft.captionDraft,
            mediaBase64: draft.mediaBase64,
            mediaMimeType: draft.mediaType,
            mediaName: draft.mediaName,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Sync failed.');
        }
        await saveAudit(data.report as AuditReport);
        await removeQueuedDraft(draft.id);
        syncedCount += 1;
      } catch (err) {
        await saveQueuedDraft({
          ...draft,
          status: 'error',
          lastError: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    await refreshLocalData();
    setIsSyncingQueue(false);
    if (syncedCount > 0) {
      setStatusNotice(`Synced ${syncedCount} queued ${syncedCount === 1 ? 'draft' : 'drafts'} with Gemini 2.5 Flash.`);
    }
  };

  const breadcrumbLabel =
    view === 'studio'
      ? 'Audit Studio'
      : view === 'report'
      ? 'Algorithm Audit Report'
      : view === 'history'
      ? 'Saved Audits & Queue'
      : 'Hook & Caption Playbook';

  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { id: 'studio', label: 'Audit Studio', icon: <SlidersHorizontal className="h-4 w-4" /> },
    {
      id: 'history',
      label: 'Saved Audits',
      icon: <History className="h-4 w-4" />,
      count: audits.length + queue.length,
    },
    {
      id: 'playbook',
      label: 'Hook Playbook',
      icon: <Bookmark className="h-4 w-4" />,
      count: playbook.length,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
            <a
              href="#studio"
              onClick={(e) => {
                e.preventDefault();
                setView('studio');
                setMobileMenuOpen(false);
              }}
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              AlgoCheck AI
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="space-y-1 p-4" aria-label="Primary studio navigation">
            {navItems.map((item) => {
              const isActive =
                view === item.id || (view === 'report' && item.id === 'studio');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Local-first & Connectivity Footer */}
        <div className="border-t border-slate-200 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
              <span>{isOnline ? 'Online Sync Ready' : 'Offline Commute Mode'}</span>
              {!isOnline && <WifiOff className="h-3.5 w-3.5 text-amber-600" />}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {isOnline
                ? 'Gemini 2.5 Flash multimodal audits & local IndexedDB storage active.'
                : 'No network needed for local 3s pacing checks, saved audits, and commute queuing.'}
            </p>
            {queue.length > 0 && isOnline && (
              <button
                type="button"
                onClick={handleSyncQueue}
                disabled={isSyncingQueue}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                Sync {queue.length} Queued
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center gap-3 px-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-display text-xs font-bold text-white">
              SC
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900">Solo Creator Studio</div>
              <div className="truncate text-[11px] text-slate-500">Local-First Workspace</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 truncate text-sm">
              <span className="hidden text-slate-400 sm:inline">Creator Studio</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleResetStudio}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Audit
            </button>
          </div>
        </header>

        {/* Non-intrusive Offline Banner when disconnected */}
        {!isOnline && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium">
                <WifiOff className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                Offline Commute Mode — Local 3-second hook pacing checks, saved reports, and draft queuing work without signal.
              </span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {statusNotice && (
            <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>{statusNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                aria-label="Dismiss notice"
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {view === 'studio' && (
            <div className="space-y-8">
              {/* Studio Header */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
                <div className="max-w-2xl">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Pre-Publish Algorithm Predictor
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Audit any YouTube Short, Instagram Reel, LinkedIn draft, raw video, thumbnail, or script for 3-second hook strength, visual pacing, and English, Hindi &amp; Marathi resonance before you publish.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSampleBrief}
                  className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5 text-orange-600" />
                  Load Sample Creator Brief
                </button>
              </div>

              <form onSubmit={handleRunGeminiAudit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {/* Left Column: Multimodal Inputs */}
                <div className="space-y-6 lg:col-span-7">
                  {/* Platform & Language Controls */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Target Platform
                      </label>
                      <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                        {(
                          [
                            { id: 'instagram_reels', label: 'Instagram Reels' },
                            { id: 'youtube_shorts', label: 'YouTube Shorts' },
                            { id: 'linkedin', label: 'LinkedIn' },
                          ] as const
                        ).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPlatform(p.id)}
                            className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                              platform === p.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="language-focus"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Audience Language Focus
                        </label>
                        <select
                          id="language-focus"
                          value={languageFocus}
                          onChange={(e) => setLanguageFocus(e.target.value as LanguageFocus)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-orange-600 focus:outline-none"
                        >
                          <option value="hinglish">Hinglish / Code-Mixed</option>
                          <option value="english">English</option>
                          <option value="hindi">Hindi (हिन्दी)</option>
                          <option value="marathi">Marathi (मराठी)</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="creator-niche"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Creator or Local Brand Niche
                        </label>
                        <input
                          id="creator-niche"
                          type="text"
                          value={creatorNiche}
                          onChange={(e) => setCreatorNiche(e.target.value)}
                          placeholder="e.g. Pune Bakery, Fitness Coach, B2B SaaS"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* URL + Video/Thumbnail + Script */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                    <div>
                      <label
                        htmlFor="content-url"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                      >
                        <LinkIcon className="h-3.5 w-3.5 text-slate-400" />
                        Content URL (Optional — YouTube Shorts, Reels, LinkedIn)
                      </label>
                      <input
                        id="content-url"
                        type="url"
                        value={contentUrl}
                        onChange={(e) => setContentUrl(e.target.value)}
                        placeholder="https://youtube.com/shorts/... or https://www.linkedin.com/posts/..."
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none"
                      />
                    </div>

                    {/* Multimodal Media Upload */}
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Raw Video or Thumbnail Upload (Optional, max 20 MB)
                        </span>
                        {mediaFile && (
                          <button
                            type="button"
                            onClick={handleClearMedia}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        )}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="video/mp4,video/quicktime,video/webm,image/png,image/jpeg,image/webp"
                        onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />

                      {!mediaFile ? (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="mt-1.5 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-7 text-center transition-colors hover:border-orange-400 hover:bg-orange-50/30"
                        >
                          <Upload className="h-5 w-5 text-slate-500" />
                          <span className="mt-2 text-sm font-medium text-slate-800">
                            Upload raw video cut or thumbnail frame
                          </span>
                          <span className="mt-1 text-xs text-slate-500">
                            MP4, MOV, WebM, PNG, JPG, or WebP · Audited frame-by-frame by Gemini 2.5 Flash
                          </span>
                        </button>
                      ) : (
                        <div className="mt-2 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                            {mediaFile.type.startsWith('image/') && mediaPreviewUrl ? (
                              <img
                                src={mediaPreviewUrl}
                                alt="Uploaded thumbnail preview"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : mediaPreviewUrl ? (
                              <video
                                src={mediaPreviewUrl}
                                className="h-full w-full object-cover"
                                muted
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <FileVideo className="h-6 w-6" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                              {mediaFile.type.startsWith('image/') ? (
                                <ImageIcon className="h-4 w-4 text-orange-600 shrink-0" />
                              ) : (
                                <FileVideo className="h-4 w-4 text-orange-600 shrink-0" />
                              )}
                              <span className="truncate">{mediaFile.name}</span>
                            </div>
                            <div className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                              {(mediaFile.size / (1024 * 1024)).toFixed(2)} MB · {mediaFile.type}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Script / Post Draft */}
                    <div>
                      <label
                        htmlFor="script-text"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Script, Spoken Hook, or LinkedIn Post Draft
                      </label>
                      <textarea
                        id="script-text"
                        rows={5}
                        value={scriptText}
                        onChange={(e) => setScriptText(e.target.value)}
                        placeholder="Paste your opening 3-second hook, spoken script (English, Hindi, Marathi, or Hinglish), or full LinkedIn post..."
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none"
                      />
                    </div>

                    {/* Caption Draft */}
                    <div>
                      <label
                        htmlFor="caption-draft"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Current Caption Draft (Optional)
                      </label>
                      <textarea
                        id="caption-draft"
                        rows={2}
                        value={captionDraft}
                        onChange={(e) => setCaptionDraft(e.target.value)}
                        placeholder="Paste your draft caption so Gemini can generate stronger A/B variants..."
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none"
                      />
                    </div>

                    {auditError && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <span>{auditError}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={handleQueueOfflineDraft}
                        disabled={isAuditing}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                        Save to Commute Queue
                      </button>

                      <button
                        type="submit"
                        disabled={isAuditing}
                        className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {isAuditing ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            Auditing with Gemini 2.5 Flash...
                          </>
                        ) : isOnline ? (
                          'Run Multimodal Audit'
                        ) : (
                          'Queue for Gemini Sync'
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Instant Offline Pre-Flight Analyzer */}
                <div className="space-y-6 lg:col-span-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-slate-900">
                          Instant Offline Pre-Flight
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Runs 100% locally in-browser—no network needed
                        </p>
                      </div>
                      <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                        {preFlight.localScoreEstimate}
                        <span className="text-xs font-normal text-slate-400">/100</span>
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-4">
                      <div className="rounded-lg bg-slate-50 p-3.5">
                        <div className="text-[11px] font-medium text-slate-500">
                          3-Second Opening
                        </div>
                        <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                          {preFlight.openingThreeSecondWords} words
                        </div>
                        <div
                          className={`mt-0.5 text-xs font-semibold ${
                            preFlight.hookPacingStatus === 'Tight (Optimal)'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {preFlight.hookPacingStatus}
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3.5">
                        <div className="text-[11px] font-medium text-slate-500">
                          Est. Runtime &amp; Length
                        </div>
                        <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                          {preFlight.estimatedSeconds}s
                        </div>
                        <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                          {preFlight.wordCount} total words
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-slate-100 text-xs">
                      <div className="flex items-center justify-between py-2.5">
                        <span className="text-slate-600">Detected Languages</span>
                        <span className="font-medium text-slate-900">
                          {preFlight.detectedScripts.join(' · ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <span className="text-slate-600">Comment Question Trigger</span>
                        <span
                          className={`font-semibold ${
                            preFlight.hasQuestionTrigger ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {preFlight.hasQuestionTrigger ? 'Detected' : 'Missing'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <span className="text-slate-600">Follow / Save CTA</span>
                        <span
                          className={`font-semibold ${
                            preFlight.hasClearCTA ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {preFlight.hasClearCTA ? 'Detected' : 'Missing'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <div className="text-xs font-semibold text-slate-800">
                        Pre-Flight Observations
                      </div>
                      <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-600">
                        {preFlight.offlineNotes.map((note, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="font-mono text-slate-400">0{idx + 1}.</span>
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Quick Recent Audits Card */}
                  {audits.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-6">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-semibold text-slate-900">
                          Recent Local Audits
                        </h3>
                        <button
                          type="button"
                          onClick={() => setView('history')}
                          className="text-xs font-semibold text-orange-700 hover:text-orange-800"
                        >
                          View All
                        </button>
                      </div>
                      <div className="mt-3 divide-y divide-slate-100">
                        {audits.slice(0, 3).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveReport(item);
                              setView('report');
                            }}
                            className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-orange-700"
                          >
                            <span className="line-clamp-1 text-xs font-medium text-slate-800">
                              {item.sourceSummary}
                            </span>
                            <span className="font-mono text-xs font-bold tabular-nums text-slate-900 shrink-0">
                              {item.overallReadinessScore}/100
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </form>
            </div>
          )}

          {view === 'report' && activeReport && (
            <AuditReportView
              report={activeReport}
              isOnline={isOnline}
              onSavePlaybookItem={async (item) => {
                await savePlaybookItem(item);
                await refreshLocalData();
              }}
              onNewAudit={handleResetStudio}
            />
          )}

          {view === 'history' && (
            <AuditHistoryView
              audits={audits}
              queue={queue}
              isOnline={isOnline}
              isSyncingQueue={isSyncingQueue}
              onSelectAudit={(report) => {
                setActiveReport(report);
                setView('report');
              }}
              onDeleteAudit={async (id) => {
                await removeAudit(id);
                await refreshLocalData();
              }}
              onSyncQueue={handleSyncQueue}
              onDeleteQueued={async (id) => {
                await removeQueuedDraft(id);
                await refreshLocalData();
              }}
              onNewAudit={handleResetStudio}
            />
          )}

          {view === 'playbook' && (
            <PlaybookView
              items={playbook}
              onDeleteItem={async (id) => {
                await removePlaybookItem(id);
                await refreshLocalData();
              }}
              onNewAudit={handleResetStudio}
            />
          )}
        </main>
      </div>
    </div>
  );
}
