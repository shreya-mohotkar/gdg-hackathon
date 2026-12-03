import React, { useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import type { SavedPlaybookItem } from '../types/audit';

interface PlaybookViewProps {
  items: SavedPlaybookItem[];
  onDeleteItem: (id: string) => Promise<void>;
  onNewAudit: () => void;
}

export const PlaybookView: React.FC<PlaybookViewProps> = ({
  items,
  onDeleteItem,
  onNewAudit,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'hook' | 'caption'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visible = items.filter((item) => filterKind === 'all' || item.kind === filterKind);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Hook &amp; Caption Playbook
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Your saved high-converting openers and captions—available offline anytime during shoots or commutes.
          </p>
        </div>

        <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'All Saved' },
              { id: 'hook', label: 'Hooks' },
              { id: 'caption', label: 'Captions' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filterKind === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            Your playbook is empty
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            Save any generated 3-second hook or A/B caption from an audit report to keep your best templates accessible offline.
          </p>
          <button
            type="button"
            onClick={onNewAudit}
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Open Audit Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{item.title}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="capitalize">{item.kind}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.content)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label="Remove from playbook"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {item.content}
                </p>
              </div>
              {item.note && (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  {item.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
