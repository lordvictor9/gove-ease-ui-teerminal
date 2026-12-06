import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApplicationTrackerView } from './components/ApplicationTrackerView';
import { BhubaneswarOfficesHub } from './components/BhubaneswarOfficesHub';
import { CertificateHub } from './components/CertificateHub';
import { CitizenVaultView } from './components/CitizenVaultView';
import { CivicIntelligenceHub } from './components/CivicIntelligenceHub';
import { CommandPalette } from './components/CommandPalette';
import { DigitalAiCopilotHub } from './components/DigitalAiCopilotHub';
import { FeaturePhoneView } from './components/FeaturePhoneView';
import { FloatingAiDock } from './components/FloatingAiDock';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LiveMapsScanner } from './components/LiveMapsScanner';
import { LiveOfficerTracker } from './components/LiveOfficerTracker';
import {
  ApplyFlowModal,
  InteractiveTourModal,
  PitchDeckModal,
  ProfileModal,
  SosReportModal,
  VoiceSearchModal,
  WhatsAppShareModal,
} from './components/Modals';
import { PageTransitionSweep } from './components/MotionPrimitives';
import { SecurityShieldHub } from './components/SecurityShieldHub';
import { SmartDocumentChecklist } from './components/SmartDocumentChecklist';
import { SmsGatewayView } from './components/SmsGatewayView';
import { TehsilDeskNavigation } from './components/TehsilDeskNavigation';
import { WelfareEligibilityHub } from './components/WelfareEligibilityHub';
import { WhatsAppBotView } from './components/WhatsAppBotView';
import {
  CERT_LIST,
  CERTIFICATES,
  INITIAL_APPLICATIONS,
  INITIAL_VAULT_DOCS,
} from './data/goveaseData';
import {
  BhubaneswarOffice,
  CertId,
  LanguageCode,
  NavPath,
  SavedMapBookmark,
  SosReport,
  TrackedApplication,
  UiLayoutMode,
  UiThemeLayer,
  VaultDocument,
} from './types';
import { BHUBANESWAR_OFFICES } from './data/bhubaneswarOffices';
import {
  clearLearningProfile,
  inferCitizenIntelligence,
  LearningEvent,
  loadLearningProfile,
  recordLearningEvent,
  saveLearningProfile,
} from './utils/adaptiveLearning';
import {
  deleteMapBookmark,
  deleteVaultDocument,
  loadMapBookmarks,
  loadVaultDocuments,
  putMapBookmark,
  putVaultDocument,
  saveAllVaultDocuments,
} from './utils/vaultStorage';

function buildInitialCheckedDocs(): Record<string, boolean> {
  const defaults: Record<string, boolean> = {};
  CERT_LIST.forEach((cert) => {
    cert.documents.forEach((doc) => {
      defaults[doc.id] = doc.defaultChecked;
    });
  });
  try {
    const saved = window.localStorage.getItem('govease_checked_docs');
    if (saved) {
      return { ...defaults, ...JSON.parse(saved) };
    }
  } catch {
    // Ignore storage read failures in sandboxed contexts
  }
  return defaults;
}

function loadSavedApplications(): TrackedApplication[] {
  try {
    const saved = window.localStorage.getItem('govease_applications');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to initial seeded applications
  }
  return INITIAL_APPLICATIONS;
}

function loadSavedTheme(): UiThemeLayer {
  try {
    const saved = window.localStorage.getItem('govease_theme_layer');
    if (saved === 'tricolor' || saved === 'vivid' || saved === 'high-contrast') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'tricolor';
}

function loadSavedLayout(): UiLayoutMode {
  try {
    const saved = window.localStorage.getItem('govease_layout_mode');
    if (saved === 'guided' || saved === 'bento' || saved === 'senior') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'guided';
}

export default function App() {
  const [activePath, setActivePath] = useState<NavPath>('find-certificates');
  const [selectedCertId, setSelectedCertId] = useState<CertId>('ews');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [themeLayer, setThemeLayer] = useState<UiThemeLayer>(loadSavedTheme);
  const [layoutMode, setLayoutMode] = useState<UiLayoutMode>(loadSavedLayout);

  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>(
    buildInitialCheckedDocs
  );
  const [arrivedByCert, setArrivedByCert] = useState<Record<string, boolean>>({});
  const [applications, setApplications] = useState<TrackedApplication[]>(
    loadSavedApplications
  );
  const [focusedAppId, setFocusedAppId] = useState<string | null>(
    INITIAL_APPLICATIONS[0].id
  );
  const [sosReports, setSosReports] = useState<SosReport[]>([]);

  // High-capacity IndexedDB Citizen Vault & Map Bookmarks state
  const [vaultDocs, setVaultDocs] = useState<VaultDocument[]>(INITIAL_VAULT_DOCS);
  const [mapBookmarks, setMapBookmarks] = useState<SavedMapBookmark[]>([]);
  const [focusedPlaceId, setFocusedPlaceId] = useState<string | null>(null);

  // Linked Bhubaneswar Government Office Prototype state
  const [activeOfficeId, setActiveOfficeId] = useState<string>(() => {
    try {
      return window.localStorage.getItem('govease_active_office_id') || 'bbsr-tehsil';
    } catch {
      return 'bbsr-tehsil';
    }
  });
  const [pendingMapQuery, setPendingMapQuery] = useState<{
    query: string;
    label: string;
  } | null>(null);

  // Automatic On-Device Self-Learning Adaptive Profile
  const [learningProfile, setLearningProfile] = useState(loadLearningProfile);

  const handleRecordLearning = useCallback((event: LearningEvent) => {
    setLearningProfile((prev) => {
      const next = recordLearningEvent(prev, event);
      saveLearningProfile(next);
      return next;
    });
  }, []);

  const handleResetLearning = useCallback(() => {
    const fresh = clearLearningProfile();
    setLearningProfile(fresh);
  }, []);

  const citizenIntelligence = useMemo(
    () => inferCitizenIntelligence(learningProfile),
    [learningProfile]
  );

  const activeOfficeName = useMemo(() => {
    const found = BHUBANESWAR_OFFICES.find((o) => o.id === activeOfficeId);
    return found ? `${found.name} (${found.zone})` : undefined;
  }, [activeOfficeId]);

  // Case A Google Maps Quota Banner state
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Modal & Command Palette visibility flags
  const [cmdOpen, setCmdOpen] = useState(false);
  const [pitchOpen, setPitchOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shareText, setShareText] = useState<string | null>(null);

  // Hydrate IndexedDB Citizen Vault & Bookmarks on mount
  useEffect(() => {
    let active = true;
    void loadVaultDocuments(INITIAL_VAULT_DOCS).then((docs) => {
      if (active) setVaultDocs(docs);
    });
    void loadMapBookmarks().then((bms) => {
      if (active) setMapBookmarks(bms);
    });
    return () => {
      active = false;
    };
  }, []);

  // Listen for Case A GMP quota exceeded event dispatched from main.tsx or LiveMapsScanner
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for Universal Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync theme layer & density attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeLayer === 'tricolor') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', themeLayer);

    if (layoutMode === 'senior') root.setAttribute('data-density', 'senior');
    else root.removeAttribute('data-density');

    try {
      window.localStorage.setItem('govease_theme_layer', themeLayer);
      window.localStorage.setItem('govease_layout_mode', layoutMode);
    } catch {
      // ignore
    }
  }, [themeLayer, layoutMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'govease_checked_docs',
        JSON.stringify(checkedDocs)
      );
    } catch {
      // Ignore storage errors
    }
  }, [checkedDocs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'govease_applications',
        JSON.stringify(applications)
      );
    } catch {
      // Ignore storage errors
    }
  }, [applications]);

  const handleSelectCert = (certId: CertId) => {
    setSelectedCertId(certId);
    handleRecordLearning({ type: 'select-cert', certId });
  };

  const handleLanguageChange = (lang: LanguageCode) => {
    setLanguage(lang);
    handleRecordLearning({ type: 'language', language: lang });
  };

  const handleSelectActiveOffice = (officeId: string) => {
    setActiveOfficeId(officeId);
    handleRecordLearning({ type: 'select-office', officeId });
    try {
      window.localStorage.setItem('govease_active_office_id', officeId);
    } catch {
      // Ignore storage errors
    }
  };

  const handleLocateOfficeOnMap = (office: BhubaneswarOffice) => {
    handleSelectActiveOffice(office.id);
    setPendingMapQuery({
      query: office.mapSearchQuery,
      label: office.shortName,
    });
    setActivePath('live-maps-scanner');
    handleRecordLearning({ type: 'navigate', path: 'live-maps-scanner' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLocateQueryOnMap = (query: string, label: string) => {
    setPendingMapQuery({ query, label });
    setActivePath('live-maps-scanner');
    handleRecordLearning({ type: 'navigate', path: 'live-maps-scanner' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (path: NavPath) => {
    setActivePath(path);
    handleRecordLearning({ type: 'navigate', path });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleDoc = (docId: string) => {
    setCheckedDocs((prev) => {
      const nextVal = !prev[docId];
      handleRecordLearning({
        type: 'toggle-doc',
        certId: selectedCertId,
        checked: nextVal,
      });
      return { ...prev, [docId]: nextVal };
    });
  };

  const handleSetDocsChecked = (docIds: string[], value: boolean) => {
    setCheckedDocs((prev) => {
      const next = { ...prev };
      docIds.forEach((id) => {
        next[id] = value;
      });
      return next;
    });
  };

  const handleToggleArrived = () => {
    setArrivedByCert((prev) => ({
      ...prev,
      [selectedCertId]: !prev[selectedCertId],
    }));
  };

  const handleAddVaultDoc = async (doc: VaultDocument) => {
    setVaultDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
    await putVaultDocument(doc);
  };

  const handleDeleteVaultDoc = async (id: string) => {
    setVaultDocs((prev) => prev.filter((d) => d.id !== id));
    await deleteVaultDocument(id);
  };

  const handleSaveBookmark = async (bookmark: SavedMapBookmark) => {
    setMapBookmarks((prev) => [
      bookmark,
      ...prev.filter((b) => b.id !== bookmark.id),
    ]);
    await putMapBookmark(bookmark);
  };

  const handleDeleteBookmark = async (id: string) => {
    setMapBookmarks((prev) => prev.filter((b) => b.id !== id));
    await deleteMapBookmark(id);
  };

  const handleExportBackup = () => {
    const payload = {
      schema: 'govease-citizen-backup-v2',
      exportedAt: new Date().toISOString(),
      checkedDocs,
      applications,
      vaultDocs,
      mapBookmarks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GovEase_Citizen_Vault_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (
    jsonText: string
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const parsed = JSON.parse(jsonText) as {
        checkedDocs?: Record<string, boolean>;
        applications?: TrackedApplication[];
        vaultDocs?: VaultDocument[];
        mapBookmarks?: SavedMapBookmark[];
      };
      if (parsed.checkedDocs && typeof parsed.checkedDocs === 'object') {
        setCheckedDocs((prev) => ({ ...prev, ...parsed.checkedDocs }));
      }
      if (Array.isArray(parsed.applications) && parsed.applications.length > 0) {
        setApplications(parsed.applications);
      }
      if (Array.isArray(parsed.vaultDocs) && parsed.vaultDocs.length > 0) {
        setVaultDocs(parsed.vaultDocs);
        await saveAllVaultDocuments(parsed.vaultDocs);
      }
      if (Array.isArray(parsed.mapBookmarks)) {
        setMapBookmarks(parsed.mapBookmarks);
        for (const bm of parsed.mapBookmarks) {
          await putMapBookmark(bm);
        }
      }
      return {
        ok: true,
        message: `Restored backup (${parsed.vaultDocs?.length ?? 0} docs, ${parsed.applications?.length ?? 0} apps).`,
      };
    } catch {
      return {
        ok: false,
        message: 'Invalid GovEase backup JSON file.',
      };
    }
  };

  const handleJumpToSection = (sectionId: string) => {
    setActivePath('find-certificates');
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 84;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }, 60);
  };

  const currentCert = CERTIFICATES[selectedCertId];
  const readyCount = currentCert.documents.filter((d) => checkedDocs[d.id]).length;
  const readinessPercent = Math.round(
    (readyCount / currentCert.documents.length) * 100
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Case A: Mandatory Google Maps Platform Daily Demo Quota Notice Banner */}
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="fixed top-0 left-0 right-0 z-[80] bg-amber-100 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs sm:text-sm font-medium flex flex-wrap items-center justify-center gap-2 shadow-md"
        >
          <span>
            You&apos;ve reached the daily usage limit for Google Maps in this demo. To
            continue using Maps features, follow{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-bold text-amber-950"
            >
              these instructions
            </a>{' '}
            to switch to your own Google Cloud API key.
          </span>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="ml-2 px-2 py-0.5 rounded bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <Header
        activePath={activePath}
        onNavigate={handleNavigate}
        language={language}
        onLanguageChange={handleLanguageChange}
        onSelectCert={handleSelectCert}
        activeOfficeId={activeOfficeId}
        onSelectActiveOffice={handleSelectActiveOffice}
        onRecordSearch={(q) => handleRecordLearning({ type: 'search', query: q })}
        onOpenVoiceSearch={() => setVoiceOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenSos={() => setSosOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        applications={applications}
        vaultDocs={vaultDocs}
        onInspectApplication={(id) => setFocusedAppId(id)}
      />

      <PageTransitionSweep transitionKey={activePath} />

      <main className="w-full pt-[72px] bg-surface flex-1">
        <div key={activePath} className="animate-view-enter">
        {activePath === 'find-certificates' && (
          <CertificateHub
            selectedCertId={selectedCertId}
            onSelectCert={handleSelectCert}
            checkedDocs={checkedDocs}
            onToggleDoc={handleToggleDoc}
            language={language}
            isArrived={!!arrivedByCert[selectedCertId]}
            onToggleArrived={handleToggleArrived}
            themeLayer={themeLayer}
            layoutMode={layoutMode}
            onChangeTheme={setThemeLayer}
            onChangeLayout={setLayoutMode}
            vaultDocsCount={vaultDocs.length}
            bookmarksCount={mapBookmarks.length}
            applicationsCount={applications.length}
            applications={applications}
            activeOfficeId={activeOfficeId}
            onSelectActiveOffice={handleSelectActiveOffice}
            onLocateOfficeOnMap={handleLocateOfficeOnMap}
            learningProfile={learningProfile}
            citizenIntelligence={citizenIntelligence}
            onOpenCommandPalette={() => setCmdOpen(true)}
            onOpenPitchModal={() => setPitchOpen(true)}
            onOpenTourModal={() => setTourOpen(true)}
            onOpenApplyModal={() => setApplyOpen(true)}
            onOpenVoiceSearch={() => setVoiceOpen(true)}
            onOpenSos={() => setSosOpen(true)}
            onOpenShareModal={(text) => setShareText(text)}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'bhubaneswar-offices' && (
          <BhubaneswarOfficesHub
            activeOfficeId={activeOfficeId}
            onSelectActiveOffice={handleSelectActiveOffice}
            onLocateOfficeOnMap={handleLocateOfficeOnMap}
            onSelectCertAndOpen={(certId) => {
              handleSelectCert(certId);
              handleNavigate('find-certificates');
            }}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'civic-intelligence-hub' && (
          <CivicIntelligenceHub
            learningProfile={learningProfile}
            intelligence={citizenIntelligence}
            selectedCertId={selectedCertId}
            onRecordEvent={handleRecordLearning}
            onResetLearning={handleResetLearning}
            onSelectCertAndOpen={(certId) => {
              handleSelectCert(certId);
              handleNavigate('find-certificates');
            }}
            onLocateQueryOnMap={handleLocateQueryOnMap}
            onSelectOfficeAndOpen={(office) => {
              handleSelectActiveOffice(office.id);
              handleNavigate('bhubaneswar-offices');
            }}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'security-shield' && (
          <SecurityShieldHub
            selectedCertId={selectedCertId}
            activeOfficeName={activeOfficeName ?? 'Bhubaneswar Tehsil Office (Khordha)'}
            vaultDocs={vaultDocs}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'ai-civic-copilot' && (
          <DigitalAiCopilotHub
            selectedCertId={selectedCertId}
            checkedDocs={checkedDocs}
            language={language}
            applicationsCount={applications.length}
            vaultDocsCount={vaultDocs.length}
            activeOfficeName={activeOfficeName}
            learnedProfileBrief={citizenIntelligence.aiMemoryBrief}
            onSelectCert={handleSelectCert}
            onNavigate={handleNavigate}
            onSaveToVault={handleAddVaultDoc}
            onOpenApplyModal={() => setApplyOpen(true)}
          />
        )}

        {activePath === 'welfare-eligibility' && (
          <WelfareEligibilityHub
            applications={applications}
            checkedDocs={checkedDocs}
            onSelectCert={setSelectedCertId}
            onNavigate={handleNavigate}
            onSaveToVault={handleAddVaultDoc}
            onOpenApplyModal={() => setApplyOpen(true)}
          />
        )}

        {activePath === 'live-maps-scanner' && (
          <LiveMapsScanner
            bookmarks={mapBookmarks}
            focusedPlaceId={focusedPlaceId}
            onClearFocusedPlaceId={() => setFocusedPlaceId(null)}
            pendingOfficeQuery={pendingMapQuery}
            onClearPendingOfficeQuery={() => setPendingMapQuery(null)}
            onSaveBookmark={handleSaveBookmark}
            onDeleteBookmark={handleDeleteBookmark}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'live-officer-tracker' && (
          <LiveOfficerTracker
            onSelectCert={setSelectedCertId}
            onNavigate={handleNavigate}
            onBookToken={(certId) => {
              setSelectedCertId(certId);
              setApplyOpen(true);
            }}
          />
        )}

        {activePath === 'tehsil-desk-navigation' && (
          <TehsilDeskNavigation
            onNavigate={handleNavigate}
            onOpenApplyModal={() => setApplyOpen(true)}
          />
        )}

        {activePath === 'smart-document-checklist' && (
          <SmartDocumentChecklist
            selectedCertId={selectedCertId}
            onSelectCert={setSelectedCertId}
            checkedDocs={checkedDocs}
            onToggleDoc={handleToggleDoc}
            onSetDocsChecked={handleSetDocsChecked}
            onOpenApplyModal={() => setApplyOpen(true)}
            onSaveChecklistToVault={handleAddVaultDoc}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'citizen-vault' && (
          <CitizenVaultView
            vaultDocs={vaultDocs}
            bookmarks={mapBookmarks}
            onAddVaultDoc={handleAddVaultDoc}
            onDeleteVaultDoc={handleDeleteVaultDoc}
            onDeleteBookmark={handleDeleteBookmark}
            onOpenBookmarkOnMap={(placeId) => {
              setFocusedPlaceId(placeId);
              handleNavigate('live-maps-scanner');
            }}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onNavigate={handleNavigate}
          />
        )}

        {activePath === 'whatsapp-bot' && (
          <WhatsAppBotView
            selectedCertId={selectedCertId}
            language={language}
            onOpenApplyModal={() => setApplyOpen(true)}
          />
        )}

        {activePath === 'sms-gateway' && <SmsGatewayView />}

        {activePath === 'sms-fallback-and-feature-phone' && <FeaturePhoneView />}

        {activePath === 'my-application-tracker' && (
          <ApplicationTrackerView
            applications={applications}
            focusedAppId={focusedAppId}
            onFocusApp={setFocusedAppId}
            onOpenApplyModal={() => setApplyOpen(true)}
            onOpenSos={() => setSosOpen(true)}
            onNavigate={handleNavigate}
          />
        )}
        </div>
      </main>

      <Footer
        onNavigate={handleNavigate}
        onOpenSos={() => setSosOpen(true)}
      />

      {/* Persistent Floating Digital AI Copilot Dock */}
      <FloatingAiDock
        activePath={activePath}
        selectedCertId={selectedCertId}
        checkedDocs={checkedDocs}
        language={language}
        applicationsCount={applications.length}
        vaultDocsCount={vaultDocs.length}
        activeOfficeName={activeOfficeName}
        learnedProfileBrief={citizenIntelligence.aiMemoryBrief}
        onNavigate={handleNavigate}
      />

      {/* Cmd+K Universal Command Palette */}
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        applications={applications}
        vaultDocs={vaultDocs}
        themeLayer={themeLayer}
        layoutMode={layoutMode}
        onSelectCert={setSelectedCertId}
        onSelectActiveOffice={handleSelectActiveOffice}
        onNavigate={handleNavigate}
        onInspectApplication={(id) => setFocusedAppId(id)}
        onChangeTheme={setThemeLayer}
        onChangeLayout={setLayoutMode}
        onOpenSos={() => setSosOpen(true)}
      />

      {/* In-App Accessible Modals */}
      <PitchDeckModal open={pitchOpen} onClose={() => setPitchOpen(false)} />
      <InteractiveTourModal
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onJumpToSection={handleJumpToSection}
        onNavigate={handleNavigate}
      />
      <SosReportModal
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        onSubmitReport={(r) => setSosReports((prev) => [r, ...prev])}
        recentReports={sosReports}
      />
      <ApplyFlowModal
        open={applyOpen}
        certId={selectedCertId}
        readinessPercent={readinessPercent}
        onClose={() => setApplyOpen(false)}
        onApplicationCreated={(app) => {
          setApplications((prev) => [app, ...prev]);
          setFocusedAppId(app.id);
        }}
        onTrackNow={() => handleNavigate('my-application-tracker')}
      />
      <VoiceSearchModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onMatchedCert={(certId) => {
          setSelectedCertId(certId);
          setActivePath('find-certificates');
        }}
      />
      <WhatsAppShareModal
        shareText={shareText}
        onClose={() => setShareText(null)}
      />
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        applicationsCount={applications.length}
        sosCount={sosReports.length}
        onOpenTracker={() => handleNavigate('my-application-tracker')}
      />
    </div>
  );
}
