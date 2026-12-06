import React from 'react';
import { NavPath } from '../types';

interface FooterProps {
  onNavigate: (path: NavPath) => void;
  onOpenSos: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onOpenSos }) => {
  return (
    <footer className="w-full bg-surface-container-low mt-space-xl">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin pt-space-xl pb-space-lg">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-space-lg mb-space-xl">
          {/* Column 1: Brand Summary */}
          <div className="flex flex-col gap-space-sm">
            <div className="flex items-center gap-space-sm">
              <div className="w-6 h-6 rounded-full bg-ashoka-navy flex items-center justify-center">
                <span className="material-symbols-outlined text-on-primary text-[14px]">
                  verified
                </span>
              </div>
              <span className="text-title-md font-title-lg text-primary">
                GovEase Portal
              </span>
            </div>
            <p className="text-body-sm font-body-sm text-on-surface-variant">
              An AI-assisted Public Grievance and Digital Citizen Services Framework empowered under National E-Governance initiatives.
            </p>
            <div className="flex items-center gap-space-xs mt-space-xs">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-active" />
              <span className="text-label-sm font-label-sm text-emerald-active">
                All State Portals Operational
              </span>
            </div>
          </div>

          {/* Column 2: Quick Services */}
          <div className="flex flex-col gap-space-xs items-start">
            <span className="text-label-lg font-label-lg text-primary mb-space-xs">
              Quick Services
            </span>
            <button
              type="button"
              onClick={() => onNavigate('find-certificates')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface transition-colors text-left"
            >
              Revenue &amp; Caste Certs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live-officer-tracker')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface transition-colors text-left"
            >
              SDM &amp; Tehsildar Roster
            </button>
            <button
              type="button"
              onClick={() => onNavigate('smart-document-checklist')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface transition-colors text-left"
            >
              Required Documents Matrix
            </button>
            <button
              type="button"
              onClick={() => onNavigate('whatsapp-bot')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface transition-colors text-left"
            >
              Vernacular WhatsApp Desk
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sms-fallback-and-feature-phone')}
              className="text-body-sm font-body-sm text-on-surface-variant hover:text-on-surface transition-colors text-left"
            >
              Feature Phone &amp; SMS Mode
            </button>
          </div>

          {/* Column 3: GovTech Integrations */}
          <div className="flex flex-col gap-space-xs">
            <span className="text-label-lg font-label-lg text-primary mb-space-xs">
              GovTech Integrations
            </span>
            <div className="flex items-center gap-space-sm text-on-surface-variant text-body-sm font-body-sm">
              <span className="material-symbols-outlined text-secondary text-[20px]">
                folder_shared
              </span>
              <span>DigiLocker Certified API</span>
            </div>
            <div className="flex items-center gap-space-sm text-on-surface-variant text-body-sm font-body-sm">
              <span className="material-symbols-outlined text-tertiary-container text-[20px]">
                fingerprint
              </span>
              <span>Aadhaar e-KYC Enabled</span>
            </div>
            <div className="flex items-center gap-space-sm text-on-surface-variant text-body-sm font-body-sm">
              <span className="material-symbols-outlined text-primary text-[20px]">
                token
              </span>
              <span>Bharat e-Token Service</span>
            </div>
            <div className="flex items-center gap-space-sm text-on-surface-variant text-body-sm font-body-sm">
              <span className="material-symbols-outlined text-emerald-active text-[20px]">
                security
              </span>
              <span>256-Bit Public Ledger</span>
            </div>
          </div>

          {/* Column 4: Citizen Helplines */}
          <div className="flex flex-col gap-space-sm">
            <span className="text-label-lg font-label-lg text-primary">
              Citizen Helplines
            </span>
            <div className="bg-surface-card p-space-sm rounded-lg flex flex-col gap-1">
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
              className="text-label-md font-label-md text-error hover:underline flex items-center gap-space-xs w-fit"
            >
              <span className="material-symbols-outlined text-[16px]">
                crisis_alert
              </span>
              Report Coercion / Demand
            </button>
          </div>
        </div>

        {/* Bottom Digital India Bar */}
        <div className="pt-space-md bg-surface-container-high/40 rounded-xl px-space-md py-space-sm flex flex-col md:flex-row items-center justify-between gap-space-sm text-on-surface-variant text-label-sm font-label-sm">
          <div className="flex items-center gap-space-md flex-wrap">
            <span className="text-primary font-bold">Digital India</span>
            <span>NIC Cloud Hosted</span>
            <span>WCAG 2.1 AAA Compliant</span>
            <span>Ministry of Electronics &amp; IT</span>
          </div>
          <div className="text-center md:text-right">
            © 2025 GovEase Citizen Platform. Designed for Inclusive Public Access.
          </div>
        </div>
      </div>
    </footer>
  );
};
