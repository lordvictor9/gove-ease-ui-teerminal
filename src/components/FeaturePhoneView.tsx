import React, { useState } from 'react';
import { GENERATED_IMAGES } from '../data/goveaseData';

type UssdNode =
  | 'dial'
  | 'home'
  | 'docs'
  | 'docs-ews'
  | 'docs-caste'
  | 'docs-income'
  | 'roster'
  | 'token'
  | 'fee'
  | 'sos';

interface UssdScreen {
  title: string;
  lines: string[];
  options: Record<string, UssdNode>;
}

const USSD_SCREENS: Record<UssdNode, UssdScreen> = {
  dial: {
    title: 'IDLE SCREEN',
    lines: [
      'BSNL 2G  [||||]',
      '',
      'Dial *99*14# to launch',
      'GovEase Bharat USSD',
      '(Zero Internet Required)',
    ],
    options: {},
  },
  home: {
    title: 'GovEase *99*14#',
    lines: [
      '1. Cert Docs Checklist',
      '2. Today Officer Roster',
      '3. Book Offline e-Token',
      '4. Official Fee Check',
      '5. Report Bribe (1064)',
    ],
    options: {
      '1': 'docs',
      '2': 'roster',
      '3': 'token',
      '4': 'fee',
      '5': 'sos',
    },
  },
  docs: {
    title: 'SELECT CERT DOCS',
    lines: [
      '1. EWS Cert (Rs.30)',
      '2. Caste Cert (Rs.30)',
      '3. Income Cert (Rs.30)',
      '',
      '0. Back to Main Menu',
    ],
    options: {
      '1': 'docs-ews',
      '2': 'docs-caste',
      '3': 'docs-income',
      '0': 'home',
    },
  },
  'docs-ews': {
    title: 'EWS DOCS (4 COPIES)',
    lines: [
      '- Orig Aadhaar',
      '- Ration / Samagra ID',
      '- 2x Self-signed copy',
      '- 2x Photos + Rs.10 Stamp',
      'Room 04 | 0. Back',
    ],
    options: { '0': 'docs' },
  },
  'docs-caste': {
    title: 'CASTE DOCS (5 COPIES)',
    lines: [
      '- Orig Aadhaar/Voter ID',
      '- Father Caste Record',
      '- Form II Self-Decl',
      '- Utility Bill + 2 Photo',
      'Room 04 | 0. Back',
    ],
    options: { '0': 'docs' },
  },
  'docs-income': {
    title: 'INCOME DOCS (3 COPY)',
    lines: [
      '- Orig Aadhaar Card',
      '- Free Self-Affidavit',
      '- Samagra Family ID',
      '- 1x Passport Photo',
      'Room 07 | 0. Back',
    ],
    options: { '0': 'docs' },
  },
  roster: {
    title: 'BAS ROSTER TODAY',
    lines: [
      'SDM R.K. Das: PRESENT',
      'Room 04 | Queue: 6',
      'Teh. S. Verma: PRESENT',
      'Room 07 | Queue: 4',
      '0. Back to Main Menu',
    ],
    options: { '0': 'home' },
  },
  token: {
    title: 'TOKEN CONFIRMED!',
    lines: [
      'Token No: #F-72',
      'Room 04 (Desk 12)',
      'Wait: ~16 mins',
      'Show SMS at Gate 2.',
      '0. Back to Main Menu',
    ],
    options: { '0': 'home' },
  },
  fee: {
    title: 'STATUTORY FEE',
    lines: [
      'Govt Fee: Rs.30 ONLY',
      'Xerox Fair: Rs.2/page',
      'Extra demand = ILLEGAL',
      'Helpline: 1915',
      '0. Back to Main Menu',
    ],
    options: { '0': 'home' },
  },
  sos: {
    title: 'ACB 1064 SOS ALERT',
    lines: [
      'Case #ACB-7741 LOGGED',
      'Confidential callback',
      'within 5 minutes.',
      'Stay near CCTV zone.',
      '0. Back to Main Menu',
    ],
    options: { '0': 'home' },
  },
};

export const FeaturePhoneView: React.FC = () => {
  const [node, setNode] = useState<UssdNode>('home');
  const [dialBuffer, setDialBuffer] = useState('*99*14#');

  const screen = USSD_SCREENS[node];

  const handleKey = (key: string) => {
    if (node === 'dial') {
      setDialBuffer((prev) => (prev.length < 12 ? prev + key : prev));
      return;
    }
    const next = screen.options[key];
    if (next) {
      setNode(next);
    }
  };

  const handleCall = () => {
    if (node === 'dial') {
      setNode('home');
    } else if (screen.options['1']) {
      setNode(screen.options['1']);
    }
  };

  const handleBack = () => {
    if (node === 'dial') {
      setDialBuffer((prev) => prev.slice(0, -1));
    } else if (screen.options['0']) {
      setNode(screen.options['0']);
    } else {
      setNode('dial');
      setDialBuffer('*99*14#');
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

  return (
    <section className="w-full py-8 lg:py-12">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        <div className="bg-surface-card rounded-2xl shadow-lg overflow-hidden border border-border-subtle grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-label-sm text-emerald-active uppercase tracking-wider mb-1">
                <span className="material-symbols-outlined text-[16px]">dialpad</span>
                <span>Inclusive Rural Access • 350M+ Feature Phone Citizens</span>
              </div>
              <h1 className="text-headline-md lg:text-headline-lg font-headline-lg text-primary">
                SMS Fallback &amp; Feature Phone Mode (*99*14#)
              </h1>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Every core GovEase feature works on basic ₹999 keypad phones via USSD menus and Voice IVR (1915) — zero smartphone or data plan required.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-label-md flex items-center gap-2 w-fit no-print cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">print</span>
              <span>Print Panchayat Poster</span>
            </button>
          </div>
          <div className="lg:col-span-4 relative min-h-[175px] bg-ashoka-navy">
            <img
              src={GENERATED_IMAGES.ruralPanchayatKiosk}
              alt="Solar Gram Panchayat kiosk assisting feature phone citizen"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy/90 via-ashoka-navy/40 to-transparent p-3.5 text-white">
              <div className="text-[11px] font-bold uppercase tracking-wider text-marigold-gold">
                Gram Panchayat Solar Kiosk Ready
              </div>
              <div className="text-xs text-white/90">
                USSD *99*14# runs across BSNL, Jio, Airtel &amp; Vi 2G voice networks
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Interactive Feature Phone Handset Simulator */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-[280px] bg-primary rounded-[38px] p-5 shadow-2xl border-4 border-ashoka-navy text-on-primary">
              {/* Speaker notch */}
              <div className="w-14 h-1.5 bg-on-primary/25 rounded-full mx-auto mb-3" />
              <div className="text-center text-[10px] tracking-[0.25em] text-primary-fixed-dim uppercase mb-2 font-semibold">
                BHARAT GSM
              </div>

              {/* Monochrome LCD Screen */}
              <div className="bg-[#c9e4c5] text-[#102815] rounded-xl p-3 font-mono text-[11.5px] leading-snug h-[170px] flex flex-col justify-between shadow-inner border-2 border-[#081626]">
                <div>
                  <div className="flex items-center justify-between border-b border-[#102815]/30 pb-1 mb-1.5 text-[10px] font-bold">
                    <span>{screen.title}</span>
                    <span>🔋 94%</span>
                  </div>
                  {screen.lines.map((line, i) => (
                    <div key={i} className="truncate font-semibold">
                      {line || '\u00A0'}
                    </div>
                  ))}
                  {node === 'dial' && (
                    <div className="mt-2 bg-[#102815]/10 px-1.5 py-0.5 rounded font-bold text-center text-[13px]">
                      {dialBuffer || 'Type code...'}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-[#102815]/30 pt-1 text-[9.5px] font-bold">
                  <span>{node === 'dial' ? 'DIAL' : 'SELECT'}</span>
                  <span>{node === 'home' ? 'EXIT' : 'BACK'}</span>
                </div>
              </div>

              {/* Soft Action Buttons */}
              <div className="grid grid-cols-3 gap-2 mt-4 mb-3">
                <button
                  type="button"
                  onClick={handleCall}
                  className="py-2 rounded-lg bg-emerald-active hover:bg-emerald-active/90 text-white text-[11px] font-bold flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">call</span>
                  <span>OK</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNode('home')}
                  className="py-2 rounded-lg bg-ashoka-navy hover:bg-white/15 text-primary-fixed text-[10px] font-bold"
                >
                  MENU
                </button>
                <button
                  type="button"
                  onClick={handleBack}
                  className="py-2 rounded-lg bg-error hover:bg-status-leave text-white text-[11px] font-bold flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    arrow_back
                  </span>
                  <span>BACK</span>
                </button>
              </div>

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {keys.map((k) => {
                  const isActiveOption = node !== 'dial' && !!screen.options[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => handleKey(k)}
                      className={`py-2.5 rounded-xl font-mono text-[15px] font-bold transition-all ${
                        isActiveOption
                          ? 'bg-saffron-accent text-white shadow-md hover:bg-secondary'
                          : 'bg-white/10 text-on-primary hover:bg-white/20'
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="mt-3 text-label-sm text-on-surface-variant text-center font-normal">
              Highlighted saffron keys are active menu options — click them to navigate live.
            </p>
          </div>

          {/* Right: Gram Panchayat Inclusion Guide & Wallet Card */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-surface-card p-6 rounded-2xl shadow-lg space-y-4">
              <h2 className="text-title-lg font-title-lg text-primary">
                Quick Access Channels for Non-Smartphone Citizens
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-surface-container-low space-y-1">
                  <span className="text-label-sm text-secondary uppercase">USSD Live Menu</span>
                  <div className="text-headline-sm font-headline-sm text-primary font-mono">
                    *99*14#
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    Instant interactive text menus in 12 languages. Works on roaming and zero balance.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-container-low space-y-1">
                  <span className="text-label-sm text-emerald-active uppercase">
                    Voice IVR (Bhashini)
                  </span>
                  <div className="text-headline-sm font-headline-sm text-primary tabular-nums">
                    1915
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    Speak your certificate name in Hindi, Tamil, Marathi, Bengali, Telugu, or Kannada.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-container-low space-y-1">
                  <span className="text-label-sm text-primary uppercase">SMS Shortcode</span>
                  <div className="text-headline-sm font-headline-sm text-primary tabular-nums">
                    51969
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    Receive saved offline e-Token &amp; document list SMS to show at Tehsil Gate 2.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-error-container/40 space-y-1">
                  <span className="text-label-sm text-error uppercase">
                    Anti-Bribery Hotline
                  </span>
                  <div className="text-headline-sm font-headline-sm text-error tabular-nums">
                    1064
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    Direct anonymous callback from District Vigilance if charged above ₹30.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-r from-ashoka-navy to-primary text-on-primary p-6 rounded-2xl shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <span className="text-label-sm text-saffron-accent uppercase tracking-wider">
                  Quick Simulator Jump
                </span>
                <h3 className="text-title-md font-title-md mt-0.5">
                  Try booking an offline queue token on the handset
                </h3>
                <p className="text-body-sm text-surface-container-high mt-1">
                  Watch how a farmer without internet reserves Token #F-72 in under 10 seconds.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNode('token')}
                className="px-4 py-2.5 rounded-xl bg-saffron-accent hover:bg-secondary text-on-primary text-label-md font-label-md whitespace-nowrap shrink-0"
              >
                Preview Token #F-72
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
