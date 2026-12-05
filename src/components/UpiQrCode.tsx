import React, {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {Check, Copy, ExternalLink, Smartphone} from 'lucide-react';
import {buildUpiIntentUrl, formatINR} from '../utils/storage';

interface UpiQrCodeProps {
  upiId: string;
  merchantName: string;
  amount: number;
  orderId?: string;
}

export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  upiId,
  merchantName,
  amount,
  orderId,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const upiUri = buildUpiIntentUrl({
    upiId,
    merchantName,
    amount,
    orderId,
  });

  useEffect(() => {
    let active = true;
    if (!upiId.trim()) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: {
        dark: '#14532d',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [upiUri, upiId]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!upiId.trim()) {
    return (
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
        Store Merchant UPI ID is not configured yet. Please choose UPI on Delivery or Cash on Delivery.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-emerald-700/20 bg-emerald-50/45 p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row items-center gap-4">
        {/* Dynamic Exact-Amount QR Code */}
        <div className="w-40 h-40 rounded-xl bg-white border border-stone-200 p-2 flex items-center justify-center shrink-0 shadow-xs">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`UPI QR code for ${formatINR(amount)} to ${merchantName}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-[11px] font-medium text-stone-400 text-center">
              Generating QR...
            </div>
          )}
        </div>

        {/* Payment Details & Direct UPI Intent CTA */}
        <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
          <div>
            <p className="text-xs font-bold text-emerald-950">
              Scan &amp; Pay Exact Amount · స్కాన్ చేసి చెల్లించండి
            </p>
            <p className="text-xl font-extrabold text-[#15803D] tabular-nums mt-0.5">
              {formatINR(amount)}
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5 truncate">
              {merchantName}
            </p>
          </div>

          <div className="flex items-center justify-center sm:justify-start gap-1.5">
            <code className="text-[11px] font-semibold bg-white border border-stone-200 rounded-lg px-2 py-1 text-stone-800 truncate max-w-[205px]">
              {upiId}
            </code>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="min-h-[30px] px-2 rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              aria-label="Copy Merchant UPI ID"
            >
              {copiedUpi ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <a
            href={upiUri}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-bold hover:bg-[#166534] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 shadow-xs"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>Pay {formatINR(amount)} via PhonePe / GPay / UPI</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>

      <p className="text-[11px] font-medium text-emerald-900/90 leading-relaxed border-t border-emerald-700/15 pt-2.5">
        Note: చెల్లింపు చేసిన తర్వాత పేమెంట్ స్క్రీన్‌షాట్‌ను వాట్సాప్‌లో పంపండి · Please share your UPI payment screenshot on WhatsApp for quick verification.
      </p>
    </div>
  );
};
