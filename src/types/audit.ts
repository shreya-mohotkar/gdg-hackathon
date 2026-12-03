export type PlatformType = 'youtube_shorts' | 'instagram_reels' | 'linkedin';

export type LanguageFocus = 'english' | 'hindi' | 'marathi' | 'hinglish';

export type ViewTier =
  | 'Breakout (50K–250K+)'
  | 'High Reach (10K–50K)'
  | 'Steady Growth (2K–10K)'
  | 'Needs Hook Rework (<2K)';

export interface RetentionPoint {
  second: string;
  retentionPct: number;
  note: string;
}

export interface LanguageResonanceItem {
  language: 'English' | 'Hindi' | 'Marathi';
  score: number;
  verdict: string;
  suggestedPhrase: string;
}

export interface RewrittenHook {
  label: string;
  hookText: string;
  visualCue: string;
  languageTag: string;
  estimatedLift: string;
}

export interface CaptionVariant {
  variant: 'A' | 'B';
  angle: string;
  caption: string;
  hashtags: string[];
  ctaLine: string;
}

export interface AuditReport {
  id: string;
  createdAt: string;
  platform: PlatformType;
  languageFocus: LanguageFocus;
  creatorNiche: string;
  sourceSummary: string;
  contentUrl?: string;
  scriptText?: string;
  captionDraft?: string;
  mediaName?: string;
  mediaType?: string;
  overallReadinessScore: number;
  predictedViewTier: ViewTier | string;
  hookScore: number;
  hookDiagnosis: string;
  visualPacingScore: number;
  visualPacingNotes: string;
  followerConversionScore: number;
  followerConversionNotes: string;
  retentionCurve: RetentionPoint[];
  languageResonance: LanguageResonanceItem[];
  commentTriggers: string[];
  strongerHooks: RewrittenHook[];
  abCaptions: CaptionVariant[];
  prePublishChecklist: string[];
  analyzedModel: string;
}

export interface OfflinePreFlightResult {
  wordCount: number;
  estimatedSeconds: number;
  openingThreeSecondWords: number;
  hookPacingStatus: 'Tight (Optimal)' | 'Too Slow' | 'Too Short';
  detectedScripts: string[];
  hasQuestionTrigger: boolean;
  hasClearCTA: boolean;
  localScoreEstimate: number;
  offlineNotes: string[];
}

export interface QueuedDraft {
  id: string;
  createdAt: string;
  platform: PlatformType;
  languageFocus: LanguageFocus;
  creatorNiche: string;
  contentUrl: string;
  scriptText: string;
  captionDraft: string;
  mediaName?: string;
  mediaType?: string;
  mediaBase64?: string;
  preFlight: OfflinePreFlightResult;
  status: 'queued' | 'syncing' | 'error';
  lastError?: string;
}

export interface SavedPlaybookItem {
  id: string;
  savedAt: string;
  platform: PlatformType;
  kind: 'hook' | 'caption';
  title: string;
  content: string;
  note: string;
}
