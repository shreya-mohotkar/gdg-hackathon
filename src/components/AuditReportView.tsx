import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  RefreshCw,
  ArrowUpRight,
  AlertCircle,
} from 'lucide-react';
import type {
  AuditReport,
  LanguageFocus,
  RewrittenHook,
  SavedPlaybookItem,
} from '../types/audit';
import { RetentionCurveChart } from './RetentionCurveChart';

interface AuditReportViewProps {
  report: AuditReport;
  isOnline: boolean;
  onSavePlaybookItem: (item: SavedPlaybookItem) => Promise<void>;
  onNewAudit: () => void;
}

function getScoreTone(score: number): { label: string; textClass: string } {
  if (score >= 78) return { label: 'Strong', textClass: 'text-emerald-700' };
  if (score >= 55) return { label: 'Moderate', textClass: 'text-amber-700' };
  return { label: 'Needs Work', textClass: 'text-red-700' };
}

function formatPlatformName(p: AuditReport['platform']): string {
  if (p === 'youtube_shorts') return 'YouTube Shorts';
  if (p === 'instagram_reels') return 'Instagram Reels';
  return 'LinkedIn';
}

export const AuditReportView: React.FC<AuditReportViewProps> = ({
  report,
  isOnline,
  onSavePlaybookItem,
  onNewAudit,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [hooks, setHooks] = useState<RewrittenHook[]>(report.strongerHooks);
  const [rewriteLang, setRewriteLang] = useState<LanguageFocus>(report.languageFocus);
  const [rewriteTone, setRewriteTone] = useState<string>('Direct & High-Tension');
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSave = async (
    id: string,
    kind: 'hook' | 'caption',
    title: string,
    content: string,
    note: string
  ) => {
    await onSavePlaybookItem({
      id: `${report.id}-${id}`,
      savedAt: new Date().toISOString(),
      platform: report.platform,
      kind,
      title,
      content,
      note,
    });
    setSavedIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleRegenerateHooks = async () => {
    if (!isOnline) {
      setRewriteError('Connect to the internet to regenerate hooks with Gemini 2.5 Flash.');
      return;
    }
    setIsRewriting(true);
    setRewriteError(null);
    try {
      const res = await fetch('/api/rewrite-hook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: report.platform,
          targetLanguage: rewriteLang,
          tone: rewriteTone,
          topicContext: [report.sourceSummary, report.scriptText, report.hookDiagnosis]
            .filter(Boolean)
            .join('\n\n'),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not regenerate hooks.');
      }
      if (Array.isArray(data.hooks) && data.hooks.length > 0) {
        setHooks(data.hooks);
      }
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : 'Hook rewrite failed.');
    } finally {
      setIsRewriting(false);
    }
  };

  const readinessTone = getScoreTone(report.overallReadinessScore);
  const hookTone = getScoreTone(report.hookScore);
  const pacingTone = getScoreTone(report.visualPacingScore);
  const convTone = getScoreTone(report.followerConversionScore);

  return (
    <div className="space-y-8">
      {/* Header summary */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{formatPlatformName(report.platform)}</span>
            <span aria-hidden="true">·</span>
            <span>{report.creatorNiche}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {new Date(report.createdAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            Algorithm Readiness Audit
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{report.sourceSummary}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNewAudit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            Audit Another Asset
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" />
          </button>
        </div>
      </div>

      {/* 4-Column Score Strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Algorithm Readiness</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
              {report.overallReadinessScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </span>
            <span className={`text-xs font-semibold ${readinessTone.textClass}`}>
              {readinessTone.label}
            </span>
          </div>
          <div className="mt-2 text-xs font-medium text-slate-700">
            Tier: {report.predictedViewTier}
          </div>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">3-Second Hook Strength</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
              {report.hookScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </span>
            <span className={`text-xs font-semibold ${hookTone.textClass}`}>
              {hookTone.label}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Opening frame &amp; first-line hold</div>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Visual Pacing &amp; Rhythm</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
              {report.visualPacingScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </span>
            <span className={`text-xs font-semibold ${pacingTone.textClass}`}>
              {pacingTone.label}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Cut cadence &amp; attention pattern</div>
        </div>

        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Follower Conversion</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
              {report.followerConversionScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </span>
            <span className={`text-xs font-semibold ${convTone.textClass}`}>
              {convTone.label}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">Profile intent &amp; subscribe pull</div>
        </div>
      </div>

      {/* Retention Curve + Hook/Pacing Diagnosis */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Predicted Retention Curve
            </h3>
            <span className="text-xs text-slate-500">Click checkpoints to inspect drop-off</span>
          </div>
          <div className="mt-4">
            <RetentionCurveChart points={report.retentionCurve} />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              3-Second Hook &amp; Visual Diagnosis
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {report.hookDiagnosis}
            </p>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <div className="text-xs font-semibold text-slate-800">Visual Pacing Notes</div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {report.visualPacingNotes}
            </p>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <div className="text-xs font-semibold text-slate-800">Follower Conversion</div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {report.followerConversionNotes}
            </p>
          </div>
        </div>
      </div>

      {/* Multilingual Resonance: English / Hindi / Marathi */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-slate-900">
            English, Hindi &amp; Marathi Audience Resonance
          </h3>
          <span className="text-xs text-slate-500">
            Regional fluency, phrasing &amp; colloquial hook fit
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
          {report.languageResonance.map((item, idx) => {
            const tone = getScoreTone(item.score);
            const copyKey = `lang-${item.language}-${idx}`;
            return (
              <div
                key={copyKey}
                className={idx > 0 ? 'pt-5 md:pl-6 md:pt-0' : ''}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-slate-900">
                    {item.language}
                  </span>
                  <span className={`font-mono text-sm font-bold tabular-nums ${tone.textClass}`}>
                    {item.score}/100 · {tone.label}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.verdict}</p>
                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Suggested Native Phrase
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(copyKey, item.suggestedPhrase)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 hover:text-orange-800"
                    >
                      {copiedId === copyKey ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    &ldquo;{item.suggestedPhrase}&rdquo;
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Stronger Hooks Generator */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Stronger 3-Second Hooks (Pre-Publish Rewrites)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Replace your first line and opening frame before shooting or exporting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Target hook language"
              value={rewriteLang}
              onChange={(e) => setRewriteLang(e.target.value as LanguageFocus)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-orange-600 focus:outline-none"
            >
              <option value="hinglish">Hinglish</option>
              <option value="english">English</option>
              <option value="hindi">Hindi</option>
              <option value="marathi">Marathi</option>
            </select>
            <select
              aria-label="Hook tone"
              value={rewriteTone}
              onChange={(e) => setRewriteTone(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-orange-600 focus:outline-none"
            >
              <option value="Direct & High-Tension">Direct &amp; High-Tension</option>
              <option value="Local Relatable Story">Local Relatable Story</option>
              <option value="Contrarian Truth">Contrarian Truth</option>
              <option value="Curiosity Gap">Curiosity Gap</option>
            </select>
            <button
              type="button"
              onClick={handleRegenerateHooks}
              disabled={isRewriting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRewriting ? 'animate-spin' : ''}`} />
              {isRewriting ? 'Rewriting...' : 'Regenerate Hooks'}
            </button>
          </div>
        </div>

        {rewriteError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{rewriteError}</span>
          </div>
        )}

        <div className="mt-5 divide-y divide-slate-100">
          {hooks.map((hook, idx) => {
            const key = `hook-${idx}`;
            return (
              <div key={key} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">0{idx + 1}. {hook.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{hook.languageTag}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-emerald-700">{hook.estimatedLift}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(key, hook.hookText)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === key ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      {copiedId === key ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSave(
                          key,
                          'hook',
                          `${hook.label} (${hook.languageTag})`,
                          hook.hookText,
                          hook.visualCue
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Bookmark className={`h-3 w-3 ${savedIds[key] ? 'fill-orange-600 text-orange-600' : ''}`} />
                      {savedIds[key] ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </div>
                <p className="mt-2 font-display text-base font-semibold text-slate-900">
                  &ldquo;{hook.hookText}&rdquo;
                </p>
                <p className="mt-1.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Visual Cue:</span> {hook.visualCue}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* A/B Captions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {report.abCaptions.map((cap, idx) => {
          const key = `cap-${cap.variant}-${idx}`;
          const fullCopy = `${cap.caption}\n\n${cap.ctaLine}\n\n${cap.hashtags.join(' ')}`.trim();
          return (
            <div key={key} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">Caption Variant {cap.variant}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{cap.angle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(key, fullCopy)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === key ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      {copiedId === key ? 'Copied' : 'Copy All'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSave(key, 'caption', `Variant ${cap.variant} · ${cap.angle}`, fullCopy, cap.ctaLine)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Bookmark className={`h-3 w-3 ${savedIds[key] ? 'fill-orange-600 text-orange-600' : ''}`} />
                      {savedIds[key] ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </div>

                <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {cap.caption}
                </p>
                <p className="mt-3 text-sm font-medium text-slate-900">{cap.ctaLine}</p>
              </div>

              {cap.hashtags.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3 font-mono text-xs text-slate-500">
                  {cap.hashtags.join(' ')}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Comment Triggers & Pre-Publish Checklist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Predicted Comment Triggers
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Pin one of these prompts in the first comment to accelerate engagement signals.
          </p>
          <ul className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
            {report.commentTriggers.map((trigger, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span className="leading-relaxed">{trigger}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(`trig-${i}`, trigger)}
                  className="shrink-0 text-xs font-medium text-orange-700 hover:text-orange-800"
                >
                  {copiedId === `trig-${i}` ? 'Copied' : 'Copy'}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Pre-Publish Edit Checklist
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Final execution checks before uploading to {formatPlatformName(report.platform)}.
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
            {report.prePublishChecklist.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono text-xs font-semibold text-slate-400 tabular-nums">
                  0{i + 1}.
                </span>
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
