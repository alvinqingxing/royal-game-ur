import React, { useId, useState } from 'react';
import { Download, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalDialog } from './ModalDialog';

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'header' | 'boardBar';
  showMobileFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  variant = 'header',
  showMobileFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, browser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const titleId = useId();

  if (isInstalled) return null;

  const canShowGuide = isIOS || showMobileFallback;
  if (!isInstallable && !canShowGuide) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === 'boardBar'
      ? 'inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-[#D4A446] text-[#14110F] text-[11px] font-semibold transition-colors hover:bg-[#ECC36B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] whitespace-nowrap shrink-0 cursor-pointer'
      : `inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4A446] text-[#14110F] font-semibold transition-colors hover:bg-[#ECC36B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A446] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`;

  const iconClass = variant === 'boardBar' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  const modalTitle = isIOS ? 'Install on iPhone or iPad' : 'Install Royal Game of Ur';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install Royal Game of Ur app"
        className={buttonClass}
      >
        <Download className={iconClass} aria-hidden="true" />
        <span>Install</span>
      </button>

      {!isInstallable && (
        <ModalDialog open={showGuide} onClose={() => setShowGuide(false)} labelledBy={titleId}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 id={titleId} className="font-display text-lg font-semibold text-[#F1EAE0]">
                {modalTitle}
              </h1>
              <p className="mt-1 text-xs text-[#B4A796]">
                Play full-screen and offline from your Home Screen.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close installation guide"
              className="p-1.5 rounded-lg text-[#B4A796] hover:text-[#F1EAE0] hover:bg-[#2A231E] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {isIOS ? (
            <ol className="mt-4 space-y-2.5 text-sm text-[#D6CBB9] leading-relaxed list-decimal list-inside">
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-[#F1EAE0]">
                  <Share className="w-3.5 h-3.5 inline text-[#ECC36B]" aria-hidden="true" />
                  Share
                </span>{' '}
                button in {browser === 'chrome' ? "Chrome’s address bar" : "Safari’s toolbar"}.
              </li>
              <li>
                Scroll down and select{' '}
                <span className="font-semibold text-[#F1EAE0]">Add to Home Screen</span>.
              </li>
              <li>
                Tap <span className="font-semibold text-[#F1EAE0]">Add</span> to launch Royal Game
                of Ur like an app.
              </li>
            </ol>
          ) : isAndroid && browser === 'firefox' ? (
            <ol className="mt-4 space-y-2.5 text-sm text-[#D6CBB9] leading-relaxed list-decimal list-inside">
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#F1EAE0]">
                  <MoreVertical className="w-3.5 h-3.5 inline text-[#ECC36B]" aria-hidden="true" />
                  Menu
                </span>{' '}
                button in Firefox&apos;s toolbar.
              </li>
              <li>
                Select <span className="font-semibold text-[#F1EAE0]">Install</span>.
              </li>
              <li>
                Confirm to add Royal Game of Ur to your Home Screen.
              </li>
            </ol>
          ) : (
            <ol className="mt-4 space-y-2.5 text-sm text-[#D6CBB9] leading-relaxed list-decimal list-inside">
              <li>
                Tap your browser&apos;s{' '}
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#F1EAE0]">
                  <MoreVertical className="w-3.5 h-3.5 inline text-[#ECC36B]" aria-hidden="true" />
                  Menu
                </span>{' '}
                or <span className="font-semibold text-[#F1EAE0]">Share</span> button.
              </li>
              <li>
                Choose <span className="font-semibold text-[#F1EAE0]">Install app</span> or{' '}
                <span className="font-semibold text-[#F1EAE0]">Add to Home screen</span>.
              </li>
              <li>
                Confirm to launch Royal Game of Ur full-screen and offline.
              </li>
            </ol>
          )}

          <p className="mt-4 text-xs text-[#9C9080] leading-relaxed">
            If you opened this inside an in-app browser, open it in Safari or Chrome first to
            install.
          </p>

          <button
            type="button"
            autoFocus
            onClick={() => setShowGuide(false)}
            className="mt-5 w-full min-h-[44px] rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </ModalDialog>
      )}
    </>
  );
};
