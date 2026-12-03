import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import multer from 'multer';
import type { AuditReport, LanguageFocus, PlatformType, RewrittenHook } from './src/types/audit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-2.5-flash';

const ALLOWED_PLATFORMS = new Set<PlatformType>(['youtube_shorts', 'instagram_reels', 'linkedin']);
const ALLOWED_LANGUAGES = new Set<LanguageFocus>(['english', 'hindi', 'marathi', 'hinglish']);
const ALLOWED_MIME_TYPES = new Set<string>([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Upload MP4, MOV, WebM video or PNG, JPG, WebP image.'));
      return;
    }
    cb(null, true);
  },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateSafePublicUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { valid: true, normalized: '' };
  if (trimmed.length > 2048) {
    return { valid: false, error: 'Content URL exceeds 2048 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a valid http:// or https:// content URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^\[?(fc|fd|fe80)/i.test(host)
  ) {
    return { valid: false, error: 'Private or local network URLs are not permitted.' };
  }

  return { valid: true, normalized: parsed.toString() };
}

function platformLabel(platform: PlatformType): string {
  switch (platform) {
    case 'youtube_shorts':
      return 'YouTube Shorts (vertical 9:16, 15–60s, swipe-away velocity & loop retention)';
    case 'instagram_reels':
      return 'Instagram Reels (vertical 9:16, shares/sends per reach, watch time & audio/visual hook)';
    case 'linkedin':
      return 'LinkedIn (feed dwell time, "See more" hook fold, saves & insightful B2B/creator comments)';
  }
}

function languageLabel(lang: LanguageFocus): string {
  switch (lang) {
    case 'english':
      return 'English (global + urban Indian creator tone)';
    case 'hindi':
      return 'Hindi (conversational Hindi in Devanagari or natural Hinglish)';
    case 'marathi':
      return 'Marathi (authentic Pune/Mumbai/Maharashtra conversational Marathi + natural colloquialism)';
    case 'hinglish':
      return 'Hinglish / Code-Mixed (English + Hindi/Marathi urban creator voice)';
  }
}

const AUDIT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sourceSummary: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence summary of the audited video, thumbnail, URL, or script.',
    },
    overallReadinessScore: {
      type: Type.INTEGER,
      description: 'Algorithm readiness score from 0 to 100.',
    },
    predictedViewTier: {
      type: Type.STRING,
      description:
        'Must be one of: "Breakout (50K–250K+)", "High Reach (10K–50K)", "Steady Growth (2K–10K)", or "Needs Hook Rework (<2K)".',
    },
    hookScore: {
      type: Type.INTEGER,
      description: '3-second hook strength score from 0 to 100.',
    },
    hookDiagnosis: {
      type: Type.STRING,
      description: 'Specific diagnosis of the first 3 seconds (visual + verbal/text hook) and why viewers stay or scroll.',
    },
    visualPacingScore: {
      type: Type.INTEGER,
      description: 'Visual pacing, framing, cut rhythm, and layout readability score from 0 to 100.',
    },
    visualPacingNotes: {
      type: Type.STRING,
      description: 'Concrete notes on visual pacing, pattern interrupts, framing, or post structure.',
    },
    followerConversionScore: {
      type: Type.INTEGER,
      description: 'Predicted follower conversion and profile-visit likelihood score from 0 to 100.',
    },
    followerConversionNotes: {
      type: Type.STRING,
      description: 'Why this piece will or will not convert casual viewers into followers, plus CTA advice.',
    },
    retentionCurve: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          second: { type: Type.STRING, description: 'Checkpoint label like "0s", "3s", "10s", "20s", "30s".' },
          retentionPct: { type: Type.INTEGER, description: 'Estimated audience retention percentage (0-100).' },
          note: { type: Type.STRING, description: 'Short explanation for retention hold or drop at this point.' },
        },
        required: ['second', 'retentionPct', 'note'],
      },
    },
    languageResonance: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          language: { type: Type.STRING, description: '"English", "Hindi", or "Marathi"' },
          score: { type: Type.INTEGER, description: 'Resonance score 0-100 for this audience segment.' },
          verdict: { type: Type.STRING, description: '1-sentence cultural and linguistic fit diagnosis.' },
          suggestedPhrase: {
            type: Type.STRING,
            description: 'A natural, high-performing opening or transition phrase in this language.',
          },
        },
        required: ['language', 'score', 'verdict', 'suggestedPhrase'],
      },
    },
    commentTriggers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 specific comment/debate triggers tailored to this topic to boost algorithmic velocity.',
    },
    strongerHooks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING, description: 'Short hook style label like "Curiosity Gap" or "Contrarian".' },
          hookText: { type: Type.STRING, description: 'Ready-to-speak or first-line hook rewrite.' },
          visualCue: { type: Type.STRING, description: 'Exact first 3-second visual/camera/text-on-screen instruction.' },
          languageTag: { type: Type.STRING, description: 'Language used, e.g. "Hinglish", "Marathi", "English".' },
          estimatedLift: { type: Type.STRING, description: 'Expected hook lift e.g. "+18% 3s hold".' },
        },
        required: ['label', 'hookText', 'visualCue', 'languageTag', 'estimatedLift'],
      },
    },
    abCaptions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          variant: { type: Type.STRING, description: '"A" or "B"' },
          angle: { type: Type.STRING, description: 'Angle name like "Story + Save Bait" or "Punchy Direct".' },
          caption: { type: Type.STRING, description: 'Full ready-to-paste caption body.' },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          ctaLine: { type: Type.STRING, description: 'Closing CTA line driving comments, shares, or follows.' },
        },
        required: ['variant', 'angle', 'caption', 'hashtags', 'ctaLine'],
      },
    },
    prePublishChecklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '4 concrete edits the creator should make before publishing.',
    },
  },
  required: [
    'sourceSummary',
    'overallReadinessScore',
    'predictedViewTier',
    'hookScore',
    'hookDiagnosis',
    'visualPacingScore',
    'visualPacingNotes',
    'followerConversionScore',
    'followerConversionNotes',
    'retentionCurve',
    'languageResonance',
    'commentTriggers',
    'strongerHooks',
    'abCaptions',
    'prePublishChecklist',
  ],
};

function clampScore(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 50;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 400, message: msg, code: 'API_KEY_MISSING' };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
      code: 'PERMISSION_DENIED',
    };
  }
  if (msg.includes('400') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      message: 'Invalid request or API key. Check your inputs and Settings > Secrets.',
      code: 'BAD_REQUEST',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Wait a moment or check your billing quota in Settings > Secrets.',
      code: 'RESOURCE_EXHAUSTED',
    };
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: `Model ${GEMINI_MODEL} could not be accessed with this API key.`,
      code: 'NOT_FOUND',
    };
  }
  return {
    status: 500,
    message: msg || 'Failed to run multimodal audit.',
    code: 'INTERNAL_ERROR',
  };
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '28mb' }));
  app.use(express.urlencoded({ extended: true, limit: '28mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: GEMINI_MODEL, timestamp: new Date().toISOString() });
  });

  app.post('/api/audit', (req, res, next) => {
    upload.single('mediaFile')(req, res, (err) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload failed.';
        res.status(400).json({ error: message, code: 'UPLOAD_ERROR' });
        return;
      }
      next();
    });
  }, async (req, res) => {
    try {
      const rawPlatform = String(req.body?.platform || 'instagram_reels') as PlatformType;
      const rawLang = String(req.body?.languageFocus || 'hinglish') as LanguageFocus;
      const creatorNiche = String(req.body?.creatorNiche || 'Local Business / Creator').trim().slice(0, 140);
      const rawUrl = String(req.body?.contentUrl || '').trim();
      const scriptText = String(req.body?.scriptText || '').trim().slice(0, 12000);
      const captionDraft = String(req.body?.captionDraft || '').trim().slice(0, 4000);

      if (!ALLOWED_PLATFORMS.has(rawPlatform)) {
        res.status(400).json({ error: 'Invalid target platform selected.', code: 'INVALID_PLATFORM' });
        return;
      }
      if (!ALLOWED_LANGUAGES.has(rawLang)) {
        res.status(400).json({ error: 'Invalid language focus selected.', code: 'INVALID_LANGUAGE' });
        return;
      }

      const urlCheck = validateSafePublicUrl(rawUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.error, code: 'INVALID_URL' });
        return;
      }
      const contentUrl = urlCheck.normalized || '';

      let inlineMedia: { mimeType: string; data: string; name: string } | null = null;
      if (req.file) {
        inlineMedia = {
          mimeType: req.file.mimetype,
          data: req.file.buffer.toString('base64'),
          name: req.file.originalname,
        };
      } else if (req.body?.mediaBase64 && req.body?.mediaMimeType) {
        const mime = String(req.body.mediaMimeType);
        const b64 = String(req.body.mediaBase64);
        if (!ALLOWED_MIME_TYPES.has(mime)) {
          res.status(400).json({ error: 'Unsupported cached media MIME type.', code: 'INVALID_MEDIA' });
          return;
        }
        const approxBytes = Math.ceil((b64.length * 3) / 4);
        if (approxBytes > MAX_FILE_BYTES) {
          res.status(400).json({ error: 'Media exceeds 20 MB limit.', code: 'MEDIA_TOO_LARGE' });
          return;
        }
        inlineMedia = {
          mimeType: mime,
          data: b64,
          name: String(req.body.mediaName || 'uploaded-asset').slice(0, 120),
        };
      }

      if (!contentUrl && !scriptText && !inlineMedia) {
        res.status(400).json({
          error: 'Provide a content URL, a script/post draft, or upload a video/thumbnail to run an audit.',
          code: 'EMPTY_INPUT',
        });
        return;
      }

      const ai = getGeminiClient();

      let urlExtractedNotes = '';
      if (contentUrl) {
        try {
          const urlRes = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Inspect this creator/brand content URL and extract any observable title, hook, description, format, pacing clues, language, and audience angle: ${contentUrl}`,
            config: {
              tools: [{ urlContext: {} }],
            },
          });
          urlExtractedNotes = urlRes.text?.trim() || '';
        } catch {
          urlExtractedNotes = `URL provided by creator (direct page fetch limited, evaluate URL structure and accompanying brief): ${contentUrl}`;
        }
      }

      const systemInstruction = `You are AlgoCheck AI, an elite social media growth strategist and multimodal algorithm auditor for solo creators and local businesses.
You evaluate content strictly and realistically for ${platformLabel(rawPlatform)} with primary audience resonance focus on ${languageLabel(rawLang)}.
Always return grounded, non-generic critiques:
- Audit the first 3 seconds ruthlessly (visual framing, text-on-screen contrast, opening line tension).
- Evaluate visual pacing (cut cadence, dead air, composition, thumbnail clarity) if video or image is provided, or structural pacing if text/URL.
- Score English, Hindi, and Marathi resonance individually with authentic, natural colloquial phrases (never stiff textbook translations; use real Mumbai/Pune/urban Indian creator phrasing when appropriate for Hindi/Marathi).
- Output 5 retention curve checkpoints: "0s", "3s", "10s", "20s", "30s" (monotonically realistic).
- Generate 3 markedly stronger 3-second hooks with concrete visual cues, and 2 distinct A/B captions ready to copy-paste.`;

      const promptLines = [
        `Target Platform: ${platformLabel(rawPlatform)}`,
        `Primary Language Focus: ${languageLabel(rawLang)}`,
        `Creator / Business Niche: ${creatorNiche}`,
        contentUrl ? `Content URL: ${contentUrl}` : '',
        urlExtractedNotes ? `URL Context Notes:\n${urlExtractedNotes}` : '',
        scriptText ? `Script / Post Draft:\n${scriptText}` : '',
        captionDraft ? `Current Caption Draft:\n${captionDraft}` : '',
        inlineMedia ? `Attached Multimodal Asset: ${inlineMedia.name} (${inlineMedia.mimeType})` : '',
        'Perform a complete pre-publish multimodal algorithm audit and return structured JSON matching the schema.',
      ].filter(Boolean);

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (inlineMedia) {
        parts.push({
          inlineData: {
            mimeType: inlineMedia.mimeType,
            data: inlineMedia.data,
          },
        });
      }
      parts.push({ text: promptLines.join('\n\n') });

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: AUDIT_RESPONSE_SCHEMA,
        },
      });

      const rawJson = (response.text || '').trim();
      if (!rawJson) {
        throw new Error('Gemini returned an empty audit response.');
      }

      const parsed = JSON.parse(rawJson);

      const report: AuditReport = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        platform: rawPlatform,
        languageFocus: rawLang,
        creatorNiche,
        sourceSummary: String(parsed.sourceSummary || 'Multimodal content audit completed.'),
        contentUrl: contentUrl || undefined,
        scriptText: scriptText || undefined,
        captionDraft: captionDraft || undefined,
        mediaName: inlineMedia?.name,
        mediaType: inlineMedia?.mimeType,
        overallReadinessScore: clampScore(parsed.overallReadinessScore),
        predictedViewTier: String(parsed.predictedViewTier || 'Steady Growth (2K–10K)'),
        hookScore: clampScore(parsed.hookScore),
        hookDiagnosis: String(parsed.hookDiagnosis || ''),
        visualPacingScore: clampScore(parsed.visualPacingScore),
        visualPacingNotes: String(parsed.visualPacingNotes || ''),
        followerConversionScore: clampScore(parsed.followerConversionScore),
        followerConversionNotes: String(parsed.followerConversionNotes || ''),
        retentionCurve: Array.isArray(parsed.retentionCurve)
          ? parsed.retentionCurve.map((pt: Record<string, unknown>) => ({
              second: String(pt.second || '0s'),
              retentionPct: clampScore(pt.retentionPct),
              note: String(pt.note || ''),
            }))
          : [],
        languageResonance: Array.isArray(parsed.languageResonance)
          ? parsed.languageResonance.map((lr: Record<string, unknown>) => ({
              language: (lr.language === 'Hindi' || lr.language === 'Marathi' ? lr.language : 'English') as
                | 'English'
                | 'Hindi'
                | 'Marathi',
              score: clampScore(lr.score),
              verdict: String(lr.verdict || ''),
              suggestedPhrase: String(lr.suggestedPhrase || ''),
            }))
          : [],
        commentTriggers: Array.isArray(parsed.commentTriggers)
          ? parsed.commentTriggers.map((c: unknown) => String(c))
          : [],
        strongerHooks: Array.isArray(parsed.strongerHooks)
          ? parsed.strongerHooks.map((h: Record<string, unknown>) => ({
              label: String(h.label || 'Hook'),
              hookText: String(h.hookText || ''),
              visualCue: String(h.visualCue || ''),
              languageTag: String(h.languageTag || 'English'),
              estimatedLift: String(h.estimatedLift || '+15% 3s hold'),
            }))
          : [],
        abCaptions: Array.isArray(parsed.abCaptions)
          ? parsed.abCaptions.map((c: Record<string, unknown>, idx: number) => ({
              variant: c.variant === 'B' || idx === 1 ? 'B' : 'A',
              angle: String(c.angle || `Variant ${idx === 1 ? 'B' : 'A'}`),
              caption: String(c.caption || ''),
              hashtags: Array.isArray(c.hashtags) ? c.hashtags.map((t: unknown) => String(t)) : [],
              ctaLine: String(c.ctaLine || ''),
            }))
          : [],
        prePublishChecklist: Array.isArray(parsed.prePublishChecklist)
          ? parsed.prePublishChecklist.map((item: unknown) => String(item))
          : [],
        analyzedModel: GEMINI_MODEL,
      };

      res.json({ report });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/rewrite-hook', async (req, res) => {
    try {
      const platform = String(req.body?.platform || 'instagram_reels') as PlatformType;
      const targetLanguage = String(req.body?.targetLanguage || 'hinglish') as LanguageFocus;
      const tone = String(req.body?.tone || 'Direct & High-Tension').trim().slice(0, 80);
      const topicContext = String(req.body?.topicContext || '').trim().slice(0, 4000);

      if (!ALLOWED_PLATFORMS.has(platform) || !ALLOWED_LANGUAGES.has(targetLanguage)) {
        res.status(400).json({ error: 'Invalid platform or language selection.', code: 'BAD_REQUEST' });
        return;
      }
      if (!topicContext) {
        res.status(400).json({ error: 'Missing topic or script context for hook rewrite.', code: 'EMPTY_INPUT' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Rewrite 3 scroll-stopping 3-second opening hooks for ${platformLabel(platform)} in ${languageLabel(
          targetLanguage
        )} with a "${tone}" style.\n\nContent Context:\n${topicContext}`,
        config: {
          systemInstruction:
            'You write punchy, authentic, spoken-word social media hooks in English, Hindi, Marathi, or Hinglish. Never sound robotic or textbook.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hooks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    hookText: { type: Type.STRING },
                    visualCue: { type: Type.STRING },
                    languageTag: { type: Type.STRING },
                    estimatedLift: { type: Type.STRING },
                  },
                  required: ['label', 'hookText', 'visualCue', 'languageTag', 'estimatedLift'],
                },
              },
            },
            required: ['hooks'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{"hooks":[]}').trim());
      const hooks: RewrittenHook[] = Array.isArray(parsed.hooks) ? parsed.hooks : [];
      res.json({ hooks });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patchedCode = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled in preview environment */'
            )
            .replace(
              'wsTransport.send(data);',
              'return Promise.resolve();'
            );
          res.type('application/javascript').send(patchedCode);
        } catch {
          next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AlgoCheck AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
