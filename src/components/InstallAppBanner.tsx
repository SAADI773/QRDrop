import { useState } from 'react';
import { Download, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import type { Language } from '../types.ts';

interface Props {
  lang: Language;
}

export function InstallAppBanner({ lang }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const isUr = lang === 'ur';

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) setDismissed(true);
      return;
    }
    setShowInstructions(true);
  };

  return (
    <>
      <div className="fixed bottom-[72px] lg:bottom-5 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-[#CBD5E1] dark:border-[#232D3F] bg-white/95 dark:bg-[#131926]/95 p-3 shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="QR Drop"
              className="h-10 w-10 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {isUr ? 'کیو آر ڈراپ ایپ انسٹال کریں' : 'Install QR Drop App'}
              </div>
              <div className="text-[11px] text-[#5B6678] dark:text-[#94A3B8] truncate">
                {isUr ? 'ہوم اسکرین سے تیز رسائی' : 'Add to home screen for instant access'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isUr ? 'انسٹال' : 'Install'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Dismiss install banner"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {showInstructions && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#131926] p-6 border border-[#E4E7EC] dark:border-[#232D3F] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {isIOS
                ? isUr ? 'آئی فون پر انسٹال کریں' : 'Install on iPhone / iPad'
                : isUr ? 'اینڈرائیڈ یا براؤزر میں انسٹال کریں' : 'Add QR Drop to Home Screen'}
            </h3>
            <ol className="mt-4 space-y-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
              <li className="flex items-start gap-2.5">
                {isIOS ? (
                  <Share className="h-4 w-4 mt-0.5 shrink-0 text-[#1D4ED8]" />
                ) : (
                  <MoreVertical className="h-4 w-4 mt-0.5 shrink-0 text-[#1D4ED8]" />
                )}
                <span>
                  {isIOS
                    ? isUr
                      ? 'سفاری کے شیئر بٹن پر ٹیپ کریں۔'
                      : 'Tap the Share icon in Safari.'
                    : isUr
                      ? 'براؤزر کے مینو (⋮) پر ٹیپ کریں۔'
                      : 'Tap your browser menu (⋮) in the top corner.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Download className="h-4 w-4 mt-0.5 shrink-0 text-[#1D4ED8]" />
                <span>
                  {isUr
                    ? '"Install app" یا "Add to Home screen" پر ٹیپ کریں۔'
                    : 'Select "Install app" or "Add to Home screen".'}
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF]"
            >
              {isUr ? 'ٹھیک ہے' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
