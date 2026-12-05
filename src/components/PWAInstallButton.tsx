import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, isInAppBrowser, install} =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // Trigger native beforeinstallprompt directly when available (outside in-app WebViews)
    if (isInstallable && !isInAppBrowser) {
      const outcome = await install();
      if (outcome === 'accepted' || outcome === 'dismissed') {
        return;
      }
    }
    // Otherwise open a permanent, clear modal popup with Telugu + English steps
    setShowGuide(true);
  };

  const modalNode = showGuide ? (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#15803D] text-white font-extrabold text-base flex items-center justify-center shrink-0">
              TK
            </div>
            <div className="min-w-0">
              <h3
                id="pwa-install-guide-title"
                className="text-sm sm:text-base font-extrabold text-stone-900 leading-snug"
              >
                యాప్ ఇన్‌స్టాల్ చేయండి · Install App
              </h3>
              <p className="text-xs font-semibold text-[#15803D] mt-0.5 truncate">
                శ్రీ తల్లం కృష్ణయ్య కిరాణం &amp; జనరల్ స్టోర్
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="min-w-[40px] min-h-[40px] -mr-1.5 -mt-1.5 flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer shrink-0"
            aria-label="Close install instructions"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isIOS ? (
          <div className="mt-4 space-y-3.5 text-sm text-stone-700">
            <p className="text-xs font-semibold text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
              iPhone / iPad లో యాప్ ఇన్‌స్టాల్ చేయడానికి కింది స్టెప్స్ పాటించండి (Follow these steps in Safari):
            </p>
            <ol className="space-y-3 text-xs sm:text-sm text-stone-700">
              {isInAppBrowser && (
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="leading-relaxed">
                    <strong className="text-stone-900">Open in Safari:</strong>{' '}
                    ముందుగా ఈ పేజీని <strong className="text-stone-900">Safari</strong> బ్రౌజర్‌లో తెరవండి.
                  </span>
                </li>
              )}
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {isInAppBrowser ? '2' : '1'}
                </span>
                <span className="leading-relaxed">
                  Safari లో <Share className="inline w-4 h-4 mx-0.5 text-[#15803D]" />{' '}
                  <strong className="text-stone-900">Share</strong> బటన్ పై నొక్కండి (Tap the Share button).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {isInAppBrowser ? '3' : '2'}
                </span>
                <span className="leading-relaxed">
                  కిందకు స్క్రోల్ చేసి{' '}
                  <strong className="text-stone-900">&quot;Add to Home Screen&quot;</strong>{' '}
                  ఎంచుకుని <strong className="text-stone-900">Add</strong> నొక్కండి.
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5 text-sm text-stone-700">
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Google Lens / WhatsApp / In-App Browser లో తెరిచారా?
                </span>
              </p>
              <p className="mt-1 text-amber-900/90">
                యాప్ ఇన్‌స్టాల్ అవ్వడానికి ముందుగా Chrome లో తెరిచి, కింది స్టెప్స్ పాటించండి:
              </p>
            </div>

            <ol className="space-y-3 text-xs sm:text-sm text-stone-700">
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  పై-కుడివైపు ఉన్న{' '}
                  <strong className="text-stone-900 inline-flex items-center align-middle px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-xs mx-0.5">
                    <MoreVertical className="w-3.5 h-3.5" /> 3 dots (⋮)
                  </strong>{' '}
                  పై నొక్కండి.
                  <span className="block text-[11px] sm:text-xs text-stone-500 mt-0.5">
                    Tap the top-right 3 dots (⋮) menu.
                  </span>
                </span>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  <strong className="text-stone-900 inline-flex items-center gap-1">
                    &quot;Open in Chrome&quot;
                    <ExternalLink className="w-3.5 h-3.5 text-[#15803D]" />
                  </strong>{' '}
                  (క్రోమ్‌లో తెరవండి) ఎంచుకోండి.
                  <span className="block text-[11px] sm:text-xs text-stone-500 mt-0.5">
                    Select &quot;Open in Chrome&quot; (skip if already in Chrome).
                  </span>
                </span>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803D] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  Chrome లో మళ్ళీ పై-కుడివైపు ఉన్న{' '}
                  <strong className="text-stone-900">3 dots (⋮)</strong> నొక్కి{' '}
                  <strong className="text-stone-900">&quot;Add to Home screen&quot;</strong>{' '}
                  లేదా{' '}
                  <strong className="text-stone-900">&quot;Install app&quot;</strong>{' '}
                  పై నొక్కండి.
                  <span className="block text-[11px] sm:text-xs text-stone-500 mt-0.5">
                    In Chrome, tap 3 dots (⋮) → &quot;Add to Home screen&quot; / &quot;Install app&quot;.
                  </span>
                </span>
              </li>
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="mt-5 w-full min-h-[46px] rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] active:scale-[0.99] transition-all cursor-pointer"
        >
          సరే / Got it
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-emerald-700/25 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 active:scale-[0.98] transition-all text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        title="Install App (యాప్ ఇన్‌స్టాల్ చేయండి)"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install App (యాప్ ఇన్‌స్టాల్)</span>
        <span className="sm:hidden">Install App</span>
      </button>

      {modalNode && typeof document !== 'undefined'
        ? createPortal(modalNode, document.body)
        : null}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline Mode — Viewing saved store catalog</span>
    </div>
  );
};
