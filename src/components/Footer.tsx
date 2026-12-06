import React from 'react';
import { NavPath } from '../types';

interface FooterProps {
  onNavigate: (path: NavPath) => void;
  onOpenSos: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onOpenSos }) => {
  return (
    <footer className="w-full bg-[#0C1424] text-[#FAF8F4] border-t border-[#1D283E] mt-16">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin pt-14 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Column 1: Sovereign Brand Summary */}
          <div className="md:col-span-4 space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-white/10 border border-[#D4913B]/35 flex items-center justify-center text-[#D4913B]">
                <span className="material-symbols-outlined text-[17px]">
                  account_balance
                </span>
              </span>
              <span className="font-editorial text-[22px] font-semibold tracking-[-0.02em] text-white">
                GovEase
              </span>
            </div>
            <p className="text-sm text-[#A8B3C5] leading-relaxed max-w-sm">
              Transparent citizen clearance platform for verified statutory documents, live Tehsil officer presence, Bhubaneswar office portals, and zero-knowledge document security.
            </p>
            <div className="text-xs text-[#D4913B] font-medium">
              Statutory Lok Seva Guarantee · Zero Middlemen Standard
            </div>
          </div>

          {/* Column 2: Core Citizen Workspaces */}
          <div className="md:col-span-3 flex flex-col gap-2.5 items-start">
            <span className="text-xs font-semibold text-white/60 tracking-wide mb-1">
              Citizen Services
            </span>
            {(
              [
                { path: 'find-certificates', label: '12 Verified Certificates' },
                { path: 'bhubaneswar-offices', label: 'Bhubaneswar Govt Offices' },
                { path: 'civic-intelligence-hub', label: 'Public APIs & Learning' },
                { path: 'security-shield', label: 'Security & Data Privacy' },
                { path: 'ai-civic-copilot', label: 'AI Civic Desk & OCR' },
                { path: 'welfare-eligibility', label: 'Welfare Eligibility & QR Pass' },
                { path: 'live-maps-scanner', label: 'Live Google Maps Radar' },
                { path: 'citizen-vault', label: 'Encrypted Citizen Vault' },
              ] as const
            ).map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className="text-sm text-[#C7D1E0] hover:text-white transition-colors text-left cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Column 3: Field & Inclusive Access */}
          <div className="md:col-span-2 flex flex-col gap-2.5 items-start">
            <span className="text-xs font-semibold text-white/60 tracking-wide mb-1">
              Field &amp; Offline
            </span>
            {(
              [
                { path: 'live-officer-tracker', label: 'Biometric Officer Roster' },
                { path: 'tehsil-desk-navigation', label: 'Tehsil Floor Blueprint' },
                { path: 'smart-document-checklist', label: 'DigiLocker Matrix' },
                { path: 'whatsapp-bot', label: 'WhatsApp Desk' },
                { path: 'sms-fallback-and-feature-phone', label: 'Feature Phone & SMS' },
                { path: 'my-application-tracker', label: 'Application Tracker' },
              ] as const
            ).map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className="text-sm text-[#C7D1E0] hover:text-white transition-colors text-left cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Column 4: Direct Helplines */}
          <div className="md:col-span-3 flex flex-col gap-3">
            <span className="text-xs font-semibold text-white/60 tracking-wide">
              Citizen Protection Helplines
            </span>
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
              <span className="text-xs text-[#A8B3C5] block">
                National Consumer Helpline
              </span>
              <span className="font-mono text-2xl font-semibold text-[#D4913B] tabular-nums block">
                1915
              </span>
              <span className="text-xs text-[#A8B3C5] tabular-nums block pt-1">
                Anti-Corruption Bureau · 1064
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSos}
              className="text-xs font-semibold text-[#FCA5A5] hover:text-white inline-flex items-center gap-1.5 w-fit transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">
                crisis_alert
              </span>
              <span>Report Bribery or Coercion</span>
            </button>
          </div>
        </div>

        {/* Official Bhubaneswar & Odisha Prototype Links */}
        <div className="py-5 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <span className="text-[#A8B3C5] font-medium">
            Official Odisha &amp; Bhubaneswar Portals
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {[
              { label: 'Odisha.gov.in', url: 'https://www.odisha.gov.in' },
              { label: 'e-District Odisha', url: 'https://edistrict.odisha.gov.in' },
              { label: 'BMC Bhubaneswar', url: 'https://www.bmc.gov.in' },
              { label: 'Bhulekh RoR', url: 'https://bhulekh.ori.nic.in' },
              { label: 'Odisha One', url: 'https://www.odishaone.gov.in' },
              { label: 'Janasunani', url: 'https://janasunani.odisha.gov.in' },
            ].map((p) => (
              <a
                key={p.url}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#E2E8F0] hover:text-[#D4913B] transition-colors"
              >
                {p.label} ↗
              </a>
            ))}
          </div>
        </div>

        {/* Quiet Legal Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8C99AE]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
            <span>Digital India · Bhubaneswar Prototype</span>
            <span aria-hidden="true">·</span>
            <span>DigiLocker &amp; UIDAI Ready</span>
            <span aria-hidden="true">·</span>
            <span>WCAG 2.1 AA</span>
          </div>
          <div>© 2026 GovEase Citizen Platform</div>
        </div>
      </div>
    </footer>
  );
};
