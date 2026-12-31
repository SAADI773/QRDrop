import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, QrCode, Trash2 } from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import {
  formatBytes,
  formatCodeDisplay,
  formatRelativeTime,
  getShortFileExtension,
} from '../lib/format.ts';
import { FileTypeIcon } from './FileTypeIcon.tsx';
import type { HistoryItem, Language } from '../types.ts';

interface Props {
  t: Copy;
  lang: Language;
  items: HistoryItem[];
  onOpenCode: (code: string, direction: 'sent' | 'received', deleteToken?: string) => void;
  onClearHistory: () => void;
}

export function HistoryView({ t, lang, items, onOpenCode, onClearHistory }: Props) {
  const [filter, setFilter] = useState<'all' | 'sent' | 'received'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = items.filter((item) => {
    if (filter === 'all') return true;
    return item.direction === filter;
  });

  return (
    <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {t.historyHeading}
          </h1>
          <p className="mt-1 text-sm text-[#5B6678] dark:text-[#94A3B8]">
            {t.historySubheading}
          </p>
        </div>

        {items.length > 0 && (
          <div className="shrink-0">
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="min-h-[40px] rounded-xl bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#991B1B]"
                >
                  {t.clearHistory}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[40px] rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3 py-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.close}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2 text-xs font-semibold text-[#5B6678] dark:text-[#94A3B8] transition-colors hover:text-[#B91C1C] hover:border-[#FCA5A5] dark:hover:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.clearHistory}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filter tabs */}
      <div className="mt-5 inline-flex items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
        {(['all', 'sent', 'received'] as const).map((key) => {
          const label =
            key === 'all' ? t.filterAll : key === 'sent' ? t.filterSent : t.filterReceived;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-[#5B6678] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#334155] py-14 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1F5F9] dark:bg-[#1E293B] text-[#64748B] dark:text-[#94A3B8]">
            <QrCode className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {t.historyEmptyTitle}
          </h2>
          <p className="mt-1 max-w-xs text-xs text-[#5B6678] dark:text-[#94A3B8]">
            {t.historyEmptyDesc}
          </p>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
          {filtered.map((item) => {
            const isExpired = item.expiresAt ? Date.now() >= item.expiresAt : false;
            const ext = getShortFileExtension(item.fileName, item.mimeType);
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 py-3.5 min-h-[68px]"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <FileTypeIcon mimeType={item.mimeType} fileName={item.fileName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {item.fileName}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {item.direction === 'sent' ? (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                        ) : (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-[#047857] dark:text-[#6EE7B7]" />
                        )}
                        {item.direction === 'sent' ? t.sentLabel : t.receivedLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ext}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(item.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(item.timestamp, lang)}</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {item.direction === 'sent' && !isExpired ? (
                    <button
                      type="button"
                      onClick={() => onOpenCode(item.code, 'sent', item.deleteToken)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F] whitespace-nowrap"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>{t.openQr}</span>
                    </button>
                  ) : (
                    <span dir="ltr" className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                      {formatCodeDisplay(item.code)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
