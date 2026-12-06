import React from 'react';
import { NavPath } from '../types';

interface FooterProps {
  onNavigate: (path: NavPath) => void;
  onOpenSos: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onOpenSos }) => {
  return (
    <footer className="w-full bg-surface-container-low border-t border-border-subtle mt-space-xl">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin pt-space-xl pb-24 sm:pb-20">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-space-lg mb-space-xl">
          {/* Column 1: Brand Summary */}
          <div className="flex flex-col gap-space-sm">
            <div className="flex items-center gap-space-sm">
              <div className="w-7 h-7 rounded-lg bg-ashoka-navy flex items-center justify-center">
                <span className="material-symbols-outlined text-on-primary text-[15px]">
                  verified
                </span>
              </div>
              <span className="text-title-md font-title-lg text-primary">
                GovEase Portal
              </span>
            </div>
            <p className="text-body-sm font-body-sm text-on-surface-variant leading-relaxed">
              Citizen-first Public Grievance and Digital Certificate Navigator designed for transparent, one-trip clearance without middlemen.
            </p>
            <div className="text-label-sm text-on-surface-variant">
              Statutory Lok Seva Guarantee · Zero Bribery Standard
            </div>
          </div>

          {/* Column 2: Flagship Citizen Services */}
          <div className="flex flex-col gap-2 items-start">
            <span className="text-label-lg font-label-lg text-primary mb-1">
              Citizen Services
            </span>
            <button
              type="button"
              onClick={() => onNavigate('find-certificates')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              12 Verified Certificates Hub
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai-civic-copilot')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              AI Civic Desk &amp; Vision OCR
            </button>
            <button
              type="button"
              onClick={() => onNavigate('welfare-eligibility')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              Welfare Eligibility &amp; QR Gate Pass
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live-maps-scanner')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              Live Google Maps Office Radar
            </button>
            <button
              type="button"
              onClick={() => onNavigate('citizen-vault')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              Offline Citizen Document Vault
            </button>
          </div>

          {/* Column 3: Field & Inclusive Tools */}
          <div className="flex flex-col gap-2 items-start">
            <span className="text-label-lg font-label-lg text-primary mb-1">
              Desk &amp; Offline Tools
            </span>
            <button
              type="button"
              onClick={() => onNavigate('live-officer-tracker')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              SDM &amp; Tehsildar Biometric Roster
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tehsil-desk-navigation')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              2-Floor Tehsil Wayfinder Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('smart-document-checklist')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              DigiLocker Document Matrix
            </button>
            <button
              type="button"
              onClick={() => onNavigate('whatsapp-bot')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              Vernacular WhatsApp Desk
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sms-fallback-and-feature-phone')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-primary transition-colors text-left"
            >
              Feature Phone &amp; SMS Fallback
            </button>
          </div>

          {/* Column 4: Citizen Helplines */}
          <div className="flex flex-col gap-space-sm">
            <span className="text-label-lg font-label-lg text-primary">
              Citizen Helplines
            </span>
            <div className="bg-surface-card p-3.5 rounded-xl border border-border-subtle flex flex-col gap-1">
              <span className="text-label-sm font-label-sm text-on-surface-variant uppercase">
                National Consumer Helpline
              </span>
              <span className="text-headline-sm font-headline-sm text-secondary tabular-nums">
                1915
              </span>
              <span className="text-label-sm font-label-sm text-on-surface-variant tabular-nums">
                Anti-Corruption Bureau: 1064
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSos}
              className="text-label-md font-label-md text-error hover:underline flex items-center gap-1.5 w-fit"
            >
              <span className="material-symbols-outlined text-[16px]">
                crisis_alert
              </span>
              Report Coercion / Bribery Demand
            </button>
          </div>
        </div>

        {/* Bottom Digital India Bar */}
        <div className="bg-surface-container-high/45 rounded-xl px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-2 text-on-surface-variant text-label-sm font-label-sm">
          <div className="flex items-center gap-x-3 gap-y-1 flex-wrap justify-center md:justify-start">
            <span className="text-primary font-bold">Digital India</span>
            <span aria-hidden="true">·</span>
            <span>DigiLocker &amp; UIDAI Ready</span>
            <span aria-hidden="true">·</span>
            <span>WCAG 2.1 Accessible</span>
          </div>
          <div className="text-center md:text-right">
            © 2026 GovEase Citizen Platform. Built for Inclusive Public Access.
          </div>
        </div>
      </div>
    </footer>
  );
};
