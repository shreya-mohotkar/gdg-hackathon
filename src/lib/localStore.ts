import type {
  AuditReport,
  LanguageFocus,
  OfflinePreFlightResult,
  PlatformType,
  QueuedDraft,
  SavedPlaybookItem,
} from '../types/audit';

const DB_NAME = 'algocheck_local_db';
const DB_VERSION = 1;
const STORE_AUDITS = 'audits';
const STORE_QUEUE = 'queue';
const STORE_PLAYBOOK = 'playbook';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_AUDITS)) {
        db.createObjectStore(STORE_AUDITS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYBOOK)) {
        db.createObjectStore(STORE_PLAYBOOK, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function getAllFromStore<T>(storeName: string, lsFallbackKey: string): Promise<T[]> {
  try {
    const db = await openDB();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
}

async function putInStore<T extends { id: string }>(
  storeName: string,
  lsFallbackKey: string,
  item: T
): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await getAllFromStore<T>(storeName, lsFallbackKey);
      const filtered = existing.filter((x) => x.id !== item.id);
      filtered.unshift(item);
      localStorage.setItem(lsFallbackKey, JSON.stringify(filtered.slice(0, 40)));
    } catch {
      // Storage full fallback ignored
    }
  }
}

async function deleteFromStore(storeName: string, lsFallbackKey: string, id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      if (!raw) return;
      const items = (JSON.parse(raw) as Array<{ id: string }>).filter((x) => x.id !== id);
      localStorage.setItem(lsFallbackKey, JSON.stringify(items));
    } catch {
      // Ignore
    }
  }
}

export async function listAudits(): Promise<AuditReport[]> {
  const items = await getAllFromStore<AuditReport>(STORE_AUDITS, 'algocheck_audits_v1');
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAudit(report: AuditReport): Promise<void> {
  await putInStore(STORE_AUDITS, 'algocheck_audits_v1', report);
}

export async function removeAudit(id: string): Promise<void> {
  await deleteFromStore(STORE_AUDITS, 'algocheck_audits_v1', id);
}

export async function listQueuedDrafts(): Promise<QueuedDraft[]> {
  const items = await getAllFromStore<QueuedDraft>(STORE_QUEUE, 'algocheck_queue_v1');
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveQueuedDraft(draft: QueuedDraft): Promise<void> {
  await putInStore(STORE_QUEUE, 'algocheck_queue_v1', draft);
}

export async function removeQueuedDraft(id: string): Promise<void> {
  await deleteFromStore(STORE_QUEUE, 'algocheck_queue_v1', id);
}

export async function listPlaybookItems(): Promise<SavedPlaybookItem[]> {
  const items = await getAllFromStore<SavedPlaybookItem>(STORE_PLAYBOOK, 'algocheck_playbook_v1');
  return items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function savePlaybookItem(item: SavedPlaybookItem): Promise<void> {
  await putInStore(STORE_PLAYBOOK, 'algocheck_playbook_v1', item);
}

export async function removePlaybookItem(id: string): Promise<void> {
  await deleteFromStore(STORE_PLAYBOOK, 'algocheck_playbook_v1', id);
}

/**
 * Instant, 100% offline pre-flight structural analyzer for metro commutes.
 * Evaluates 3-second hook pacing, English/Hindi/Marathi script mix, and CTA triggers locally.
 */
export function runLocalPreFlightCheck(params: {
  platform: PlatformType;
  languageFocus: LanguageFocus;
  scriptText: string;
  captionDraft: string;
  contentUrl: string;
  hasMedia: boolean;
}): OfflinePreFlightResult {
  const combined = `${params.scriptText}\n${params.captionDraft}`.trim();
  const words = combined ? combined.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  // Speaking pace ~2.4 words/sec for Shorts/Reels, ~3.5 words/sec scan speed for LinkedIn
  const wps = params.platform === 'linkedin' ? 3.5 : 2.4;
  const estimatedSeconds = wordCount > 0 ? Math.max(1, Math.round(wordCount / wps)) : 0;

  // First sentence / opening hook line
  const firstLine = (params.scriptText || params.captionDraft || '').split(/[\n.!?।]+/)[0]?.trim() || '';
  const openingWords = firstLine ? firstLine.split(/\s+/).filter(Boolean).length : 0;

  let hookPacingStatus: OfflinePreFlightResult['hookPacingStatus'] = 'Tight (Optimal)';
  if (openingWords === 0) {
    hookPacingStatus = 'Too Short';
  } else if (openingWords > 15) {
    hookPacingStatus = 'Too Slow';
  } else if (openingWords < 4) {
    hookPacingStatus = 'Too Short';
  }

  const detectedScripts: string[] = [];
  const hasLatin = /[a-zA-Z]/.test(combined);
  const hasDevanagari = /[\u0900-\u097F]/.test(combined);
  const marathiTokens = /(आहे|नाही|काय|आपण|पुणे|मुंबई|असं|त्यामुळे|बघा|करा|तुम्ही|माझ्या|kasa|ahe|bhaari|bhava|nakki)/i;
  const hindiTokens = /(है|हैं|नहीं|कैसे|देखो|भाई|यार|क्योंकि|करो|samjhe|bhai|dekho|kyunki|kaise|matlab)/i;

  if (hasLatin) detectedScripts.push('English / Roman');
  if (hasDevanagari || hindiTokens.test(combined)) detectedScripts.push('Hindi');
  if (marathiTokens.test(combined)) detectedScripts.push('Marathi');
  if (detectedScripts.length === 0) detectedScripts.push('Pending Input');

  const hasQuestionTrigger = /[?？]|comment|batao|सांगा|तुमचं मत|agree|disagree|which one/i.test(combined);
  const hasClearCTA = /follow|subscribe|save|share|dm|link in bio|comment|फॉलो|सबस्क्राईब/i.test(combined);

  let score = 42;
  if (params.hasMedia) score += 16;
  if (params.contentUrl.trim()) score += 8;
  if (hookPacingStatus === 'Tight (Optimal)') score += 16;
  else if (openingWords > 0) score += 6;
  if (hasQuestionTrigger) score += 9;
  if (hasClearCTA) score += 9;
  if (params.platform !== 'linkedin' && estimatedSeconds >= 15 && estimatedSeconds <= 58) score += 6;
  if (params.platform === 'linkedin' && wordCount >= 45 && wordCount <= 220) score += 6;
  score = Math.min(96, Math.max(20, score));

  const offlineNotes: string[] = [];
  if (openingWords === 0 && !params.hasMedia && !params.contentUrl) {
    offlineNotes.push('Add an opening script line, URL, or video/thumbnail to run a local pre-flight check.');
  } else {
    if (hookPacingStatus === 'Too Slow') {
      offlineNotes.push(
        `Opening hook has ${openingWords} words (~${Math.round(openingWords / 2.4)}s). Trim below 12 words so the core tension lands inside 3 seconds.`
      );
    } else if (hookPacingStatus === 'Tight (Optimal)') {
      offlineNotes.push(`Opening line is ${openingWords} words—fits comfortably inside the 3-second retention window.`);
    }
    if (!hasQuestionTrigger) {
      offlineNotes.push('No explicit comment trigger detected. Add a binary choice or polarizing question to lift comment velocity.');
    }
    if (!hasClearCTA) {
      offlineNotes.push('Missing save/follow CTA. Add a specific reason to save or follow at the end.');
    }
    if (params.platform !== 'linkedin' && estimatedSeconds > 60) {
      offlineNotes.push(`Estimated runtime is ~${estimatedSeconds}s. Consider tightening middle filler to stay under 55s.`);
    }
  }

  return {
    wordCount,
    estimatedSeconds,
    openingThreeSecondWords: openingWords,
    hookPacingStatus,
    detectedScripts,
    hasQuestionTrigger,
    hasClearCTA,
    localScoreEstimate: score,
    offlineNotes,
  };
}
