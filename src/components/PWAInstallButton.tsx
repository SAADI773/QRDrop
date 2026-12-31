import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import type { Copy } from '../lib/i18n.ts';

interface Props {
  t: Copy;
  lang?: 'ur' | 'en';
}

export function PWAInstallButton({ t, lang = 'en' }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide only once actually running inside the installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const isUr = lang === 'ur';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{isIOS ? t.installIOS : t.installApp}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#131926] p-6 shadow-2xl border border-[#E4E7EC] dark:border-[#232D3F]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shrink-0">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {isIOS ? t.iosTitle : isUr ? 'موبائل میں بطور ایپ انسٹال کریں' : 'Install QR Drop as App'}
                  </h3>
                  <p className="text-xs text-[#5B6678] dark:text-[#94A3B8]">
                    {isUr ? 'ہوم اسکرین سے فوراً کھولیں' : 'Launch straight from your home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#5B6678] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-3 text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#60A5FA]">
                    <Share className="h-3.5 w-3.5" />
                  </span>
                  <span>{t.iosStep1}</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#60A5FA] text-xs font-bold">
                    2
                  </span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-5 space-y-3 text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#60A5FA]">
                    <MoreVertical className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    {isUr
                      ? 'براؤزر کے اوپر کونے میں مینو (⋮) کھولیں۔'
                      : 'Tap the browser menu button (⋮) or address bar install icon.'}
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#60A5FA]">
                    <Download className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    {isUr
                      ? '"Install app" یا "Add to Home screen" منتخب کریں۔'
                      : 'Choose "Install app" or "Add to Home screen" to finish.'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
