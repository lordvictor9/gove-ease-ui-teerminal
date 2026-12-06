import React, { useState } from 'react';
import {
  evaluateSmsCommand,
  GENERATED_IMAGES,
  SMS_PRESETS,
} from '../data/goveaseData';

interface SmsEntry {
  id: string;
  direction: 'out' | 'in';
  text: string;
  time: string;
}

function fmtTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const SmsGatewayView: React.FC = () => {
  const [command, setCommand] = useState('GOVEASE STATUS GE-2025-EWS-9908');
  const [sending, setSending] = useState(false);
  const [thread, setThread] = useState<SmsEntry[]>([
    {
      id: 'welcome',
      direction: 'in',
      text: 'GOVEASE [51969]: Zero-rated NIC SMS Gateway active on BSNL, Jio, Airtel & Vi. Send GOVEASE HELP or pick any shortcode preset to test live responses.',
      time: '09:00 AM',
    },
  ]);

  const sendSms = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setThread((prev) => [
      ...prev,
      { id: `o-${Date.now()}`, direction: 'out', text: clean, time: fmtTime() },
    ]);
    setCommand('');
    setSending(true);
    window.setTimeout(() => {
      setThread((prev) => [
        ...prev,
        {
          id: `i-${Date.now()}`,
          direction: 'in',
          text: evaluateSmsCommand(clean),
          time: fmtTime(),
        },
      ]);
      setSending(false);
    }, 450);
  };

  return (
    <section className="w-full py-8 lg:py-12">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        <div className="bg-surface-card rounded-2xl shadow-lg overflow-hidden border border-border-subtle grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-label-sm text-secondary uppercase tracking-wider mb-1">
                <span className="material-symbols-outlined text-[16px]">sms</span>
                <span>Zero-Internet Pull/Push Shortcode • NIC-51969</span>
              </div>
              <h1 className="text-headline-md lg:text-headline-lg font-headline-lg text-primary">
                Offline SMS Gateway Console
              </h1>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Works on 2G towers with zero mobile data across rural Gram Panchayats. Test real-time responses by sending a command to shortcode{' '}
                <strong className="text-primary tabular-nums">51969</strong>.
              </p>
            </div>
            <div className="inline-flex items-center gap-3 bg-emerald-subtle text-emerald-active px-4 py-2.5 rounded-xl w-fit">
              <span className="material-symbols-outlined text-[20px]">cell_tower</span>
              <span className="text-label-sm uppercase">Toll-Free Shortcode:</span>
              <strong className="text-title-lg font-title-lg tabular-nums">51969</strong>
            </div>
          </div>
          <div className="lg:col-span-4 relative min-h-[175px] bg-ashoka-navy">
            <img
              src={GENERATED_IMAGES.ruralPanchayatKiosk}
              alt="Rural Indian Gram Panchayat kiosk citizen using SMS token service"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy/90 via-ashoka-navy/40 to-transparent p-3.5 text-white">
              <div className="text-[11px] font-bold uppercase tracking-wider text-marigold-gold">
                Last-Mile Rural Bharat Access
              </div>
              <div className="text-xs text-white/90">
                Zero mobile data needed — works on every ₹999 keypad handset
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Presets & Directory */}
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-title-md font-title-md text-primary">
              Verified SMS Shortcode Presets
            </h2>
            {SMS_PRESETS.map((preset) => (
              <button
                key={preset.command}
                type="button"
                onClick={() => sendSms(preset.command)}
                className="w-full text-left bg-surface-card hover:bg-surface-container-low p-4 rounded-xl shadow-sm transition-colors flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[12px] font-bold text-ashoka-navy bg-surface-container-low px-2 py-0.5 rounded inline-block mb-1">
                    {preset.command}
                  </div>
                  <div className="text-label-md text-primary">{preset.label}</div>
                  <div className="text-label-sm text-on-surface-variant font-normal">
                    {preset.description}
                  </div>
                </div>
                <span className="material-symbols-outlined text-saffron-accent text-[20px] shrink-0 mt-1">
                  send
                </span>
              </button>
            ))}

            <div className="bg-surface-container-low p-4 rounded-xl text-label-sm text-on-surface-variant font-normal">
              <strong className="text-primary block mb-1">Telecom Zero-Rating Active:</strong>
              Free delivery across BSNL, Reliance Jio, Bharti Airtel, and Vi under TRAI Public Utility Header <span className="font-mono text-primary">GOVIND-S</span>.
            </div>
          </div>

          {/* Interactive SMS Thread */}
          <div className="lg:col-span-7 bg-surface-card rounded-2xl shadow-xl overflow-hidden flex flex-col">
            <div className="bg-primary text-on-primary px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-saffron-accent">
                  cell_tower
                </span>
                <div>
                  <div className="text-label-lg font-mono tabular-nums">TO: 51969 (GOVIND-S)</div>
                  <div className="text-[11px] text-primary-fixed-dim">
                    2G GSM Gateway • Average SLA &lt; 2 seconds
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setThread([
                    {
                      id: `clr-${Date.now()}`,
                      direction: 'in',
                      text: 'GOVEASE [51969]: Thread cleared. Send any GOVEASE command to begin.',
                      time: fmtTime(),
                    },
                  ])
                }
                className="text-label-sm px-2.5 py-1 rounded bg-white/10 hover:bg-white/20"
              >
                Clear
              </button>
            </div>

            <div className="p-5 space-y-3 min-h-[340px] max-h-[450px] overflow-y-auto bg-surface-canvas font-mono text-[13px]">
              {thread.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === 'out' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-3.5 rounded-xl shadow-xs ${
                      msg.direction === 'out'
                        ? 'bg-ashoka-navy text-on-primary rounded-br-none'
                        : 'bg-surface-card text-primary border border-border-subtle rounded-bl-none'
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    <span
                      className={`block text-[10px] mt-1.5 text-right tabular-nums ${
                        msg.direction === 'out'
                          ? 'text-primary-fixed-dim'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {msg.time} {msg.direction === 'out' ? '• Delivered' : '• NIC-51969'}
                    </span>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="text-[12px] text-on-surface-variant">
                  Transmitting SMS packet via NIC gateway...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendSms(command);
              }}
              className="p-3.5 bg-surface-card border-t border-border-subtle flex items-center gap-2"
            >
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Type e.g. GOVEASE DOCS CASTE"
                className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low font-mono text-[13px] text-primary focus:outline-none focus:ring-2 focus:ring-ashoka-navy/20"
              />
              <button
                type="submit"
                className="h-11 px-5 rounded-xl bg-saffron-accent hover:bg-secondary text-on-primary text-label-md font-label-md transition-colors"
              >
                Send SMS
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
