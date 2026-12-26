import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalDialog } from './ModalDialog';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4A446] text-[#14110F] font-semibold transition-colors hover:bg-[#ECC36B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A446] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4A446]/50 text-[#ECC36B] font-medium transition-colors hover:bg-[#D4A446]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A446] whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
          }`}
        >
          <Share className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Install</span>
        </button>

        <ModalDialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          labelledBy="ios-install-title"
        >
          <div className="flex items-start justify-between gap-4">
            <h1 id="ios-install-title" className="font-display text-lg font-semibold text-[#F1EAE0]">
              Install on iPhone or iPad
            </h1>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              aria-label="Close installation guide"
              className="p-1.5 rounded-lg text-[#B4A796] hover:text-[#F1EAE0] hover:bg-[#2A231E] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <ol className="mt-4 space-y-2.5 text-sm text-[#D6CBB9] leading-relaxed list-decimal list-inside">
            <li>
              Tap the <span className="font-semibold text-[#F1EAE0]">Share</span> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and select <span className="font-semibold text-[#F1EAE0]">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-semibold text-[#F1EAE0]">Add</span> to launch Royal Game of Ur offline.
            </li>
          </ol>
          <button
            type="button"
            autoFocus
            onClick={() => setShowIOSGuide(false)}
            className="mt-6 w-full min-h-[44px] rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </ModalDialog>
      </>
    );
  }

  return null;
};
