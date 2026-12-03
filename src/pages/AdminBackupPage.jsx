import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../services/supabase';
import PageHeader from '../components/PageHeader';
import { Loader } from '../components/Loader';
import {
  fetchAuctionBackupData,
  exportAuctionToExcel,
  exportAuctionToZip,
  parseBackupFile,
  checkAuctionCodeExists,
  importAuctionFromBackup
} from '../services/auctionBackupService';

const BACKUP_PASSWORD = import.meta.env.VITE_BACKUP_PASSWORD || 'Backup@5454';
const IMPORT_PASSWORD = import.meta.env.VITE_IMPORT_PASSWORD || 'Import@5454';

const PasswordGate = ({
  icon,
  title,
  subtitle,
  accentColor,
  borderColor,
  buttonLabel,
  passwordValue,
  onPasswordChange,
  showPassword,
  onToggleShowPassword,
  error,
  onSubmit
}) => (
  <div
    className="glass-panel"
    style={{
      maxWidth: '480px',
      margin: '2rem auto',
      padding: '2.25rem 2rem',
      border: `1px solid ${borderColor}`,
      boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)'
    }}
  >
    <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
      <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>{icon}</div>
      <h2 style={{ color: accentColor, margin: '0 0 0.4rem', fontSize: '1.45rem' }}>{title}</h2>
      <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.88rem', lineHeight: 1.5 }}>
        {subtitle}
      </p>
    </div>

    <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div>
        <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.45rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Module Password
        </label>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input
            type={showPassword ? 'text' : 'password'}
            value={passwordValue}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Enter password to unlock..."
            autoComplete="off"
            style={{
              width: '100%',
              padding: '0.78rem 3.5rem 0.78rem 0.95rem',
              borderRadius: '8px',
              background: 'rgba(0, 0, 0, 0.45)',
              border: `1px solid ${error ? '#f87171' : 'rgba(255, 255, 255, 0.16)'}`,
              color: '#fff',
              fontSize: '0.95rem',
              outline: 'none'
            }}
          />
          <button
            type="button"
            onClick={onToggleShowPassword}
            style={{
              position: 'absolute',
              right: '0.6rem',
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
              cursor: 'pointer',
              padding: '0.25rem 0.4rem'
            }}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fca5a5',
            padding: '0.65rem 0.85rem',
            borderRadius: '8px',
            fontSize: '0.84rem'
          }}
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        className="btn-gold"
        style={{
          width: '100%',
          padding: '0.8rem 1rem',
          fontWeight: 700,
          fontSize: '0.95rem',
          cursor: 'pointer'
        }}
      >
        {buttonLabel}
      </button>
    </form>
  </div>
);

const StatPill = ({ label, value, color = '#fff' }) => (
  <div
    style={{
      background: 'rgba(0, 0, 0, 0.35)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '10px',
      padding: '0.8rem 0.95rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.25rem'
    }}
  >
    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {label}
    </span>
    <span style={{ fontSize: '1.35rem', fontWeight: 700, color }}>{value}</span>
  </div>
);

const ProgressBanner = ({ progress }) => {
  if (!progress.active) return null;
  return (
    <div
      style={{
        background: 'rgba(56, 189, 248, 0.08)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
        borderRadius: '10px',
        padding: '1rem 1.15rem',
        marginTop: '1rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem' }}>
        <span style={{ color: '#e0f2fe', fontWeight: 600 }}>{progress.message || 'Processing...'}</span>
        <span style={{ color: '#38bdf8', fontWeight: 700 }}>{progress.percent}%</span>
      </div>
      <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
        <div
          style={{
            width: `${Math.min(100, Math.max(4, progress.percent))}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #38bdf8, #34d399)',
            transition: 'width 0.25s ease'
          }}
        />
      </div>
    </div>
  );
};

const AdminBackupPage = () => {
  const [activeTab, setActiveTab] = useState('export'); // 'export' | 'import'

  // Separate password locks for Backup vs Import
  const [exportUnlocked, setExportUnlocked] = useState(false);
  const [exportPwd, setExportPwd] = useState('');
  const [showExportPwd, setShowExportPwd] = useState(false);
  const [exportPwdError, setExportPwdError] = useState('');

  const [importUnlocked, setImportUnlocked] = useState(false);
  const [importPwd, setImportPwd] = useState('');
  const [showImportPwd, setShowImportPwd] = useState(false);
  const [importPwdError, setImportPwdError] = useState('');

  // Export state
  const [auctions, setAuctions] = useState([]);
  const [loadingAuctions, setLoadingAuctions] = useState(true);
  const [selectedCode, setSelectedCode] = useState(
    () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('code')
      || localStorage.getItem('cap_admin_selected_auction_code')
      || ''
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState({ active: false, message: '', percent: 0 });
  const [exportError, setExportError] = useState('');
  const [exportResult, setExportResult] = useState(null);

  // Import state
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [parsedBackup, setParsedBackup] = useState(null);
  const [importError, setImportError] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importProgress, setImportProgress] = useState({ active: false, message: '', percent: 0 });
  const [importResult, setImportResult] = useState(null);

  // Import configuration options
  const [importMode, setImportMode] = useState('restore'); // 'restore' | 'clone'
  const [targetAuctionName, setTargetAuctionName] = useState('');
  const [targetAuctionCode, setTargetAuctionCode] = useState('');
  const [targetStatus, setTargetStatus] = useState('draft');
  const [keepRetainedRoles, setKeepRetainedRoles] = useState(true);
  const [includeInvitations, setIncludeInvitations] = useState(true);
  const [reuploadZipImages, setReuploadZipImages] = useState(true);

  // Live duplicate auction_code check
  const [codeCheckState, setCodeCheckState] = useState({ checking: false, exists: null, error: '' });

  const fetchAuctions = useCallback(async () => {
    setLoadingAuctions(true);
    try {
      const { data, error } = await supabase
        .from('auctions')
        .select('id, auction_name, auction_code, status, registration_type, created_at')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const list = data || [];
      setAuctions(list);
      setSelectedCode((prev) => {
        if (prev && list.some((a) => a.auction_code === prev)) return prev;
        return list[0]?.auction_code || '';
      });
    } catch (err) {
      console.error('Failed to fetch auctions:', err);
      setExportError(err.message || 'Failed to load auctions.');
    } finally {
      setLoadingAuctions(false);
    }
  }, []);

  useEffect(() => {
    fetchAuctions();
  }, [fetchAuctions]);

  const selectedAuction = auctions.find((a) => a.auction_code === selectedCode) || null;

  const loadBackupPreview = useCallback(async (auctionId) => {
    if (!auctionId) {
      setPreviewData(null);
      return;
    }
    setPreviewLoading(true);
    setExportError('');
    try {
      const data = await fetchAuctionBackupData(auctionId);
      setPreviewData(data);
    } catch (err) {
      console.error('Preview fetch error:', err);
      setExportError(err.message || 'Failed to inspect auction backup counts.');
      setPreviewData(null);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (exportUnlocked && selectedAuction?.id) {
      loadBackupPreview(selectedAuction.id);
    }
  }, [exportUnlocked, selectedAuction?.id, loadBackupPreview]);

  // Verify targetAuctionCode uniqueness whenever user edits it or switches file
  useEffect(() => {
    const clean = targetAuctionCode.trim();
    if (!importUnlocked || !parsedBackup || !clean) {
      setCodeCheckState({ checking: false, exists: null, error: '' });
      return;
    }

    let cancelled = false;
    setCodeCheckState((prev) => ({ ...prev, checking: true, error: '' }));
    const timer = setTimeout(async () => {
      try {
        const existing = await checkAuctionCodeExists(clean);
        if (!cancelled) {
          setCodeCheckState({ checking: false, exists: existing, error: '' });
        }
      } catch (err) {
        if (!cancelled) {
          setCodeCheckState({ checking: false, exists: null, error: err.message || 'Code check failed' });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [targetAuctionCode, parsedBackup, importUnlocked]);

  const handleUnlockExport = (e) => {
    e.preventDefault();
    if (exportPwd === BACKUP_PASSWORD) {
      setExportUnlocked(true);
      setExportPwd('');
      setExportPwdError('');
    } else {
      setExportPwdError('Incorrect Backup password. Please try again.');
    }
  };

  const handleUnlockImport = (e) => {
    e.preventDefault();
    if (importPwd === IMPORT_PASSWORD) {
      setImportUnlocked(true);
      setImportPwd('');
      setImportPwdError('');
    } else {
      setImportPwdError('Incorrect Import password. Please try again.');
    }
  };

  const handleExport = async (type) => {
    if (!selectedAuction || exportBusy) return;
    setExportBusy(true);
    setExportError('');
    setExportResult(null);
    setExportProgress({ active: true, message: 'Preparing backup...', percent: 5 });

    try {
      const onProgress = (message, percent) => {
        setExportProgress({ active: true, message, percent });
      };
      const res =
        type === 'zip'
          ? await exportAuctionToZip(selectedAuction.id, onProgress)
          : await exportAuctionToExcel(selectedAuction.id, onProgress);

      setExportResult({ type, ...res });
    } catch (err) {
      console.error('Export failed:', err);
      setExportError(err.message || 'Export failed. Please try again.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleFileSelected = async (file) => {
    if (!file) return;
    setParsingFile(true);
    setImportError('');
    setImportResult(null);
    setParsedBackup(null);

    try {
      const parsed = await parseBackupFile(file);
      setParsedBackup(parsed);
      const src = parsed.sheets.auction;
      setTargetAuctionName(src.auction_name || 'Restored Auction');
      setTargetAuctionCode(src.auction_code || '');
      setTargetStatus(src.status || 'draft');
      setImportMode('restore');
      setReuploadZipImages(parsed.imageCountInZip > 0);
    } catch (err) {
      console.error('Parse backup error:', err);
      setImportError(err.message || 'Failed to read backup file.');
    } finally {
      setParsingFile(false);
    }
  };

  const handleSuggestUniqueCode = async () => {
    const base = (targetAuctionCode.trim() || parsedBackup?.sheets?.auction?.auction_code || 'AUC').replace(/-(BKP|NEW|S\d+|\d+)$/i, '');
    for (let i = 2; i <= 50; i++) {
      const candidate = `${base}-BKP${i}`;
      try {
        const existing = await checkAuctionCodeExists(candidate);
        if (!existing) {
          setTargetAuctionCode(candidate);
          return;
        }
      } catch {
        break;
      }
    }
    setTargetAuctionCode(`${base}-${Date.now().toString().slice(-4)}`);
  };

  const handleModeChange = (mode) => {
    setImportMode(mode);
    if (!parsedBackup) return;
    const src = parsedBackup.sheets.auction;
    if (mode === 'clone') {
      setTargetStatus('draft');
      if (targetAuctionName === src.auction_name) {
        setTargetAuctionName(`${src.auction_name} (New Season)`);
      }
    } else {
      setTargetStatus(src.status || 'draft');
      if (targetAuctionName === `${src.auction_name} (New Season)`) {
        setTargetAuctionName(src.auction_name || '');
      }
    }
  };

  const handleRunImport = async () => {
    if (!parsedBackup || importBusy) return;
    if (!targetAuctionName.trim() || !targetAuctionCode.trim()) {
      setImportError('Please provide both Auction Name and a unique Auction Code.');
      return;
    }
    if (codeCheckState.exists) {
      setImportError(`Auction code "${targetAuctionCode.trim()}" already exists. Enter a new unique code before importing.`);
      return;
    }

    setImportBusy(true);
    setImportError('');
    setImportResult(null);
    setImportProgress({ active: true, message: 'Starting restore...', percent: 2 });

    try {
      const res = await importAuctionFromBackup(
        parsedBackup,
        {
          targetAuctionName: targetAuctionName.trim(),
          targetAuctionCode: targetAuctionCode.trim(),
          targetStatus,
          importMode,
          keepRetainedRoles,
          includeInvitations,
          reuploadZipImages
        },
        (message, percent) => setImportProgress({ active: true, message, percent })
      );

      setImportResult(res);
      await fetchAuctions();
      setSelectedCode(res.auction.auction_code);
      localStorage.setItem('cap_admin_selected_auction_code', res.auction.auction_code);
    } catch (err) {
      console.error('Import failed:', err);
      setImportError(err.message || 'Import failed. No partial data was left behind.');
    } finally {
      setImportBusy(false);
    }
  };

  const canSubmitImport =
    Boolean(parsedBackup) &&
    Boolean(targetAuctionName.trim()) &&
    Boolean(targetAuctionCode.trim()) &&
    !codeCheckState.checking &&
    !codeCheckState.exists &&
    !importBusy;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-dark)', color: '#fff', paddingBottom: '4rem' }}>
      <PageHeader />

      <div className="container" style={{ maxWidth: '1080px', margin: '0 auto', padding: '1.5rem 1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h1 className="gradient-text" style={{ margin: 0, fontSize: '2rem', fontWeight: 800 }}>
              💾 Backup & Restore Data
            </h1>
            <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0 0', fontSize: '0.92rem' }}>
              Export complete tournament backups (.xlsx or .zip with images) or restore/clone an auction safely.
            </p>
          </div>
          <Link
            to={selectedCode ? `/admin?code=${selectedCode}` : '/admin'}
            style={{
              padding: '0.6rem 1.1rem',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#fff',
              textDecoration: 'none',
              fontSize: '0.88rem',
              fontWeight: 600
            }}
          >
            ← Back to Admin Dashboard
          </Link>
        </div>

        {/* Module Mode Tabs */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            style={{
              flex: '1 1 220px',
              padding: '0.95rem 1.25rem',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.98rem',
              border: activeTab === 'export' ? '1px solid rgba(56, 189, 248, 0.7)' : '1px solid rgba(255, 255, 255, 0.12)',
              background: activeTab === 'export' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 255, 255, 0.03)',
              color: activeTab === 'export' ? '#38bdf8' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem'
            }}
          >
            <span>📤 Backup / Export Data</span>
            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '999px', background: exportUnlocked ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.08)', color: exportUnlocked ? '#4ade80' : '#94a3b8' }}>
              {exportUnlocked ? 'Unlocked' : 'Locked'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('import')}
            style={{
              flex: '1 1 220px',
              padding: '0.95rem 1.25rem',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.98rem',
              border: activeTab === 'import' ? '1px solid rgba(251, 191, 36, 0.7)' : '1px solid rgba(255, 255, 255, 0.12)',
              background: activeTab === 'import' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(255, 255, 255, 0.03)',
              color: activeTab === 'import' ? 'var(--accent-gold)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem'
            }}
          >
            <span>📥 Import / Restore Data</span>
            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '999px', background: importUnlocked ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.08)', color: importUnlocked ? '#4ade80' : '#94a3b8' }}>
              {importUnlocked ? 'Unlocked' : 'Locked'}
            </span>
          </button>
        </div>

        {/* EXPORT TAB */}
        {activeTab === 'export' && (
          !exportUnlocked ? (
            <PasswordGate
              icon="🔐"
              title="Unlock Backup / Export"
              subtitle="Enter the Backup module password to export tournament spreadsheets and image archives."
              accentColor="#38bdf8"
              borderColor="rgba(56, 189, 248, 0.35)"
              buttonLabel="🔓 Unlock Export Module"
              passwordValue={exportPwd}
              onPasswordChange={(val) => {
                setExportPwd(val);
                if (exportPwdError) setExportPwdError('');
              }}
              showPassword={showExportPwd}
              onToggleShowPassword={() => setShowExportPwd((s) => !s)}
              error={exportPwdError}
              onSubmit={handleUnlockExport}
            />
          ) : (
            <div className="glass-panel" style={{ padding: '1.75rem', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <h2 style={{ margin: 0, color: '#38bdf8', fontSize: '1.35rem' }}>📤 Export Tournament Backup</h2>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: '#4ade80' }}>
                    ✓ Read-only export: Exporting never deletes or alters database rows or Cloudinary images.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExportUnlocked(false)}
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '6px',
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    color: '#cbd5e1',
                    fontSize: '0.8rem',
                    cursor: 'pointer'
                  }}
                >
                  🔒 Lock Export
                </button>
              </div>

              {loadingAuctions ? (
                <Loader />
              ) : auctions.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No auctions found in Supabase. Use the Import tab to restore an existing backup.
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end', marginBottom: '1.25rem' }}>
                    <div style={{ flex: '1 1 300px' }}>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                        Select Tournament to Backup
                      </label>
                      <select
                        value={selectedCode}
                        onChange={(e) => {
                          setSelectedCode(e.target.value);
                          setExportResult(null);
                          setExportError('');
                        }}
                        disabled={exportBusy}
                        style={{
                          width: '100%',
                          padding: '0.75rem 0.9rem',
                          borderRadius: '8px',
                          background: 'rgba(0, 0, 0, 0.5)',
                          border: '1px solid rgba(255, 255, 255, 0.16)',
                          color: '#fff',
                          fontSize: '0.95rem'
                        }}
                      >
                        {auctions.map((a) => (
                          <option key={a.id} value={a.auction_code}>
                            {a.auction_name} ({a.auction_code}) — {a.status || 'draft'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectedAuction && loadBackupPreview(selectedAuction.id)}
                      disabled={previewLoading || exportBusy}
                      style={{
                        padding: '0.75rem 1.05rem',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.16)',
                        color: '#fff',
                        cursor: 'pointer',
                        fontSize: '0.88rem'
                      }}
                    >
                      🔄 Refresh Counts
                    </button>
                  </div>

                  {previewLoading ? (
                    <div style={{ padding: '1.5rem 0' }}>
                      <Loader />
                    </div>
                  ) : previewData ? (
                    <>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                          gap: '0.75rem',
                          marginBottom: '1.5rem'
                        }}
                      >
                        <StatPill label="Teams" value={previewData.teams.length} color="#38bdf8" />
                        <StatPill label="Owners" value={previewData.owners.length} color="#a78bfa" />
                        <StatPill label="Team-Owners" value={previewData.teamOwners.length} color="#c084fc" />
                        <StatPill label="Players" value={previewData.players.length} color="#4ade80" />
                        <StatPill label="Auction Pool" value={previewData.auctionPlayers.length} color="#34d399" />
                        <StatPill label="Invitations" value={previewData.invitations.length} color="#fbbf24" />
                        <StatPill label="Sponsors" value={previewData.sponsors.length} color="#f472b6" />
                        <StatPill label="Images Found" value={previewData.imageAssets.length} color="#fb923c" />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                        <div
                          style={{
                            padding: '1.25rem',
                            borderRadius: '10px',
                            background: 'rgba(34, 197, 94, 0.08)',
                            border: '1px solid rgba(34, 197, 94, 0.3)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '1rem'
                          }}
                        >
                          <div>
                            <h3 style={{ margin: '0 0 0.4rem', color: '#4ade80', fontSize: '1.08rem' }}>
                              📊 Export Excel Only (.xlsx)
                            </h3>
                            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: 1.5 }}>
                              Fast multi-sheet Excel workbook with Auction Settings, Teams, Owners, Team Owners, Players, Auction Players (sold prices & statuses), Invitations, Sponsors, and image URLs.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={exportBusy}
                            onClick={() => handleExport('xlsx')}
                            style={{
                              width: '100%',
                              padding: '0.8rem 1rem',
                              borderRadius: '8px',
                              background: exportBusy ? 'rgba(34,197,94,0.2)' : '#16a34a',
                              border: 'none',
                              color: '#fff',
                              fontWeight: 700,
                              cursor: exportBusy ? 'not-allowed' : 'pointer',
                              fontSize: '0.92rem'
                            }}
                          >
                            {exportBusy ? 'Working...' : '⬇ Download .xlsx Backup'}
                          </button>
                        </div>

                        <div
                          style={{
                            padding: '1.25rem',
                            borderRadius: '10px',
                            background: 'rgba(56, 189, 248, 0.08)',
                            border: '1px solid rgba(56, 189, 248, 0.35)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '1rem'
                          }}
                        >
                          <div>
                            <h3 style={{ margin: '0 0 0.4rem', color: '#38bdf8', fontSize: '1.08rem' }}>
                              📦 Export Full Backup + Images (.zip)
                            </h3>
                            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: 1.5 }}>
                              Includes <code>backup.xlsx</code> + all {previewData.imageAssets.length} player, team logo, owner, sponsor, QR, and tournament images downloaded into one portable ZIP archive.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={exportBusy}
                            onClick={() => handleExport('zip')}
                            style={{
                              width: '100%',
                              padding: '0.8rem 1rem',
                              borderRadius: '8px',
                              background: exportBusy ? 'rgba(56,189,248,0.2)' : '#0284c7',
                              border: 'none',
                              color: '#fff',
                              fontWeight: 700,
                              cursor: exportBusy ? 'not-allowed' : 'pointer',
                              fontSize: '0.92rem'
                            }}
                          >
                            {exportBusy ? 'Downloading Images...' : '⬇ Download Full .zip Backup'}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : null}

                  <ProgressBanner progress={exportProgress} />

                  {exportError && (
                    <div
                      style={{
                        marginTop: '1rem',
                        padding: '0.85rem 1rem',
                        borderRadius: '8px',
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        color: '#fca5a5',
                        fontSize: '0.88rem'
                      }}
                    >
                      ⚠️ {exportError}
                    </div>
                  )}

                  {exportResult && (
                    <div
                      style={{
                        marginTop: '1rem',
                        padding: '1rem 1.15rem',
                        borderRadius: '10px',
                        background: 'rgba(34, 197, 94, 0.12)',
                        border: '1px solid rgba(34, 197, 94, 0.4)',
                        color: '#dcfce7',
                        fontSize: '0.88rem'
                      }}
                    >
                      <div style={{ fontWeight: 700, marginBottom: '0.35rem', color: '#4ade80' }}>
                        ✅ Backup Downloaded: <code>{exportResult.filename}</code>
                      </div>
                      <div>
                        Exported {exportResult.counts.teams} teams, {exportResult.counts.owners} owners, {exportResult.counts.players} players, {exportResult.counts.invitations} invitations, and {exportResult.counts.sponsors} sponsors.
                        {exportResult.type === 'zip' && (
                          <> Images archived: {exportResult.downloadedImages}/{exportResult.counts.images}.</>
                        )}
                      </div>
                      {exportResult.failedImages?.length > 0 && (
                        <div style={{ marginTop: '0.45rem', color: '#fde68a', fontSize: '0.82rem' }}>
                          ⚠️ {exportResult.failedImages.length} image(s) could not be fetched from CDN (their original URLs remain recorded in <code>backup.xlsx</code>).
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )
        )}

        {/* IMPORT TAB */}
        {activeTab === 'import' && (
          !importUnlocked ? (
            <PasswordGate
              icon="🛡️"
              title="Unlock Import / Restore"
              subtitle="Enter the Import module password to restore or clone an auction from a .xlsx or .zip backup."
              accentColor="var(--accent-gold)"
              borderColor="rgba(251, 191, 36, 0.35)"
              buttonLabel="🔓 Unlock Import Module"
              passwordValue={importPwd}
              onPasswordChange={(val) => {
                setImportPwd(val);
                if (importPwdError) setImportPwdError('');
              }}
              showPassword={showImportPwd}
              onToggleShowPassword={() => setShowImportPwd((s) => !s)}
              error={importPwdError}
              onSubmit={handleUnlockImport}
            />
          ) : (
            <div className="glass-panel" style={{ padding: '1.75rem', border: '1px solid rgba(251, 191, 36, 0.32)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <h2 style={{ margin: 0, color: 'var(--accent-gold)', fontSize: '1.35rem' }}>📥 Import / Restore Tournament Backup</h2>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    Safe import: Existing auctions are never overwritten. Duplicate auction codes require a new unique code.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setImportUnlocked(false)}
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '6px',
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    color: '#cbd5e1',
                    fontSize: '0.8rem',
                    cursor: 'pointer'
                  }}
                >
                  🔒 Lock Import
                </button>
              </div>

              {/* File Dropzone */}
              <div
                onClick={() => !importBusy && fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped && !importBusy) handleFileSelected(dropped);
                }}
                style={{
                  border: `2px dashed ${dragActive ? 'var(--accent-gold)' : 'rgba(255, 255, 255, 0.2)'}`,
                  background: dragActive ? 'rgba(251, 191, 36, 0.08)' : 'rgba(0, 0, 0, 0.3)',
                  borderRadius: '12px',
                  padding: '2rem 1.5rem',
                  textAlign: 'center',
                  cursor: importBusy ? 'not-allowed' : 'pointer',
                  transition: 'border-color 0.2s ease, background 0.2s ease'
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.zip"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) handleFileSelected(picked);
                    e.target.value = '';
                  }}
                />
                <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>📂</div>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#fff' }}>
                  {parsingFile ? 'Reading backup file...' : parsedBackup ? `Loaded: ${parsedBackup.fileName}` : 'Click or drag & drop .zip or .xlsx backup file'}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                  Supports multi-sheet Excel backups (.xlsx) and full image archives (.zip) exported from this module.
                </div>
              </div>

              {/* Parsed Backup Preview & Options */}
              {parsedBackup && (
                <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
                  <div
                    style={{
                      padding: '1rem 1.15rem',
                      borderRadius: '10px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.1)'
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.9rem' }}>
                      <div>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Backup Source</span>
                        <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#fff' }}>
                          {parsedBackup.sheets.auction.auction_name} <span style={{ color: 'var(--accent-gold)' }}>({parsedBackup.sheets.auction.auction_code})</span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        <div>Format: <strong>{parsedBackup.fileType.toUpperCase()}</strong></div>
                        {parsedBackup.fileType === 'zip' && (
                          <div style={{ color: '#38bdf8' }}>{parsedBackup.imageCountInZip} packaged image(s)</div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.65rem' }}>
                      <StatPill label="Teams" value={parsedBackup.sheets.teams.length} color="#38bdf8" />
                      <StatPill label="Owners" value={parsedBackup.sheets.owners.length} color="#a78bfa" />
                      <StatPill label="Team-Owners" value={parsedBackup.sheets.teamOwners.length} color="#c084fc" />
                      <StatPill label="Players" value={parsedBackup.sheets.players.length} color="#4ade80" />
                      <StatPill label="Pool Entries" value={parsedBackup.sheets.auctionPlayers.length} color="#34d399" />
                      <StatPill label="Invitations" value={parsedBackup.sheets.invitations.length} color="#fbbf24" />
                      <StatPill label="Sponsors" value={parsedBackup.sheets.sponsors.length} color="#f472b6" />
                    </div>
                  </div>

                  {/* Mode Selector */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.55rem', textTransform: 'uppercase' }}>
                      Import Mode
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.85rem' }}>
                      <button
                        type="button"
                        onClick={() => handleModeChange('restore')}
                        disabled={importBusy}
                        style={{
                          textAlign: 'left',
                          padding: '1rem',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          border: importMode === 'restore' ? '1px solid rgba(56, 189, 248, 0.8)' : '1px solid rgba(255, 255, 255, 0.12)',
                          background: importMode === 'restore' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(0,0,0,0.3)',
                          color: '#fff'
                        }}
                      >
                        <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: '0.3rem' }}>🔄 Full Restore (Exact Copy)</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                          Restores sold/unsold auction statuses, sold prices, team rosters, captains, icons, owners, sponsors, and invitations.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleModeChange('clone')}
                        disabled={importBusy}
                        style={{
                          textAlign: 'left',
                          padding: '1rem',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          border: importMode === 'clone' ? '1px solid rgba(251, 191, 36, 0.8)' : '1px solid rgba(255, 255, 255, 0.12)',
                          background: importMode === 'clone' ? 'rgba(251, 191, 36, 0.12)' : 'rgba(0,0,0,0.3)',
                          color: '#fff'
                        }}
                      >
                        <div style={{ fontWeight: 700, color: 'var(--accent-gold)', marginBottom: '0.3rem' }}>✨ Clone for New Season / Party</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                          Reuses players, teams, owners & sponsors with a fresh auction slate (all sold prices & auction statuses reset to 0 / unsold).
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Target Auction Details */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                        Target Auction Name *
                      </label>
                      <input
                        type="text"
                        value={targetAuctionName}
                        onChange={(e) => setTargetAuctionName(e.target.value)}
                        disabled={importBusy}
                        style={{
                          width: '100%',
                          padding: '0.72rem 0.85rem',
                          borderRadius: '8px',
                          background: 'rgba(0,0,0,0.45)',
                          border: '1px solid rgba(255,255,255,0.16)',
                          color: '#fff',
                          fontSize: '0.92rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                        New / Target Auction Code *
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input
                          type="text"
                          value={targetAuctionCode}
                          onChange={(e) => setTargetAuctionCode(e.target.value)}
                          disabled={importBusy}
                          placeholder="e.g. KC-2026-R2"
                          style={{
                            flex: 1,
                            padding: '0.72rem 0.85rem',
                            borderRadius: '8px',
                            background: 'rgba(0,0,0,0.45)',
                            border: `1px solid ${codeCheckState.exists ? '#f87171' : 'rgba(255,255,255,0.16)'}`,
                            color: '#fff',
                            fontSize: '0.92rem'
                          }}
                        />
                        <button
                          type="button"
                          onClick={handleSuggestUniqueCode}
                          disabled={importBusy}
                          style={{
                            padding: '0.6rem 0.8rem',
                            borderRadius: '8px',
                            background: 'rgba(251, 191, 36, 0.16)',
                            border: '1px solid rgba(251, 191, 36, 0.4)',
                            color: 'var(--accent-gold)',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Suggest Code
                        </button>
                      </div>
                      <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', minHeight: '1.1rem' }}>
                        {codeCheckState.checking && <span style={{ color: '#94a3b8' }}>Checking availability...</span>}
                        {!codeCheckState.checking && codeCheckState.exists && (
                          <span style={{ color: '#fca5a5' }}>
                            ⚠️ Code "{targetAuctionCode.trim()}" already exists ("{codeCheckState.exists.auction_name}"). Enter a new unique code.
                          </span>
                        )}
                        {!codeCheckState.checking && !codeCheckState.exists && targetAuctionCode.trim() && !codeCheckState.error && (
                          <span style={{ color: '#4ade80' }}>✓ Auction code is unique and ready to import.</span>
                        )}
                        {codeCheckState.error && <span style={{ color: '#fca5a5' }}>{codeCheckState.error}</span>}
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                        Target Tournament Status
                      </label>
                      <select
                        value={targetStatus}
                        onChange={(e) => setTargetStatus(e.target.value)}
                        disabled={importBusy}
                        style={{
                          width: '100%',
                          padding: '0.72rem 0.85rem',
                          borderRadius: '8px',
                          background: 'rgba(0,0,0,0.5)',
                          border: '1px solid rgba(255,255,255,0.16)',
                          color: '#fff',
                          fontSize: '0.92rem'
                        }}
                      >
                        <option value="draft">draft</option>
                        <option value="upcoming">upcoming</option>
                        <option value="live">live</option>
                        <option value="completed">completed</option>
                      </select>
                    </div>
                  </div>

                  {/* Additional Options */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.65rem',
                      padding: '0.95rem 1.05rem',
                      borderRadius: '10px',
                      background: 'rgba(0,0,0,0.28)',
                      border: '1px solid rgba(255,255,255,0.08)'
                    }}
                  >
                    {importMode === 'clone' && (
                      <>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={keepRetainedRoles}
                            onChange={(e) => setKeepRetainedRoles(e.target.checked)}
                            disabled={importBusy}
                          />
                          <span>Keep Captain / Icon / Owner roles & team assignments while resetting auction sold prices</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={includeInvitations}
                            onChange={(e) => setIncludeInvitations(e.target.checked)}
                            disabled={importBusy}
                          />
                          <span>Import invited mobile numbers (reset status to pending)</span>
                        </label>
                      </>
                    )}

                    {parsedBackup.fileType === 'zip' && parsedBackup.imageCountInZip > 0 ? (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={reuploadZipImages}
                          onChange={(e) => setReuploadZipImages(e.target.checked)}
                          disabled={importBusy}
                        />
                        <span>
                          Re-upload {parsedBackup.imageCountInZip} packaged image(s) from ZIP to Cloudinary (uncheck to reuse original URLs)
                        </span>
                      </label>
                    ) : (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        ℹ️ No embedded ZIP images detected — import will preserve original Cloudinary image URLs stored in the spreadsheet.
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!canSubmitImport}
                    onClick={handleRunImport}
                    className="btn-gold"
                    style={{
                      padding: '0.9rem 1.25rem',
                      fontSize: '0.98rem',
                      fontWeight: 700,
                      opacity: canSubmitImport ? 1 : 0.45,
                      cursor: canSubmitImport ? 'pointer' : 'not-allowed'
                    }}
                  >
                    {importBusy
                      ? 'Importing Tournament Data...'
                      : importMode === 'clone'
                      ? '✨ Clone Tournament into Supabase'
                      : '🔄 Restore Tournament into Supabase'}
                  </button>
                </div>
              )}

              <ProgressBanner progress={importProgress} />

              {importError && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.85rem 1rem',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.14)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: '#fca5a5',
                    fontSize: '0.88rem'
                  }}
                >
                  ⚠️ {importError}
                </div>
              )}

              {importResult && (
                <div
                  style={{
                    marginTop: '1.15rem',
                    padding: '1.15rem',
                    borderRadius: '10px',
                    background: 'rgba(34, 197, 94, 0.12)',
                    border: '1px solid rgba(34, 197, 94, 0.45)',
                    color: '#dcfce7'
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '1.02rem', color: '#4ade80', marginBottom: '0.45rem' }}>
                    ✅ Imported Tournament: {importResult.auction.auction_name} ({importResult.auction.auction_code})
                  </div>
                  <div style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                    Created {importResult.counts.teams} teams, {importResult.counts.owners} owners, {importResult.counts.teamOwners} team-owner links, {importResult.counts.players} players, {importResult.counts.auctionPlayers} auction pool records, {importResult.counts.sponsors} sponsors, and {importResult.counts.invitations} invitations.
                    {importResult.counts.uploadedImages > 0 && (
                      <> Re-uploaded {importResult.counts.uploadedImages} image(s) to Cloudinary.</>
                    )}
                  </div>
                  {importResult.warnings?.length > 0 && (
                    <div style={{ marginTop: '0.55rem', color: '#fde68a', fontSize: '0.82rem' }}>
                      ⚠️ {importResult.warnings.length} image(s) fell back to original URLs due to upload error.
                    </div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.9rem' }}>
                    <Link
                      to={`/admin?code=${importResult.auction.auction_code}`}
                      style={{
                        padding: '0.55rem 0.95rem',
                        borderRadius: '6px',
                        background: '#16a34a',
                        color: '#fff',
                        textDecoration: 'none',
                        fontWeight: 700,
                        fontSize: '0.84rem'
                      }}
                    >
                      Open in Admin Dashboard →
                    </Link>
                    <Link
                      to={`/auction-teams?code=${importResult.auction.auction_code}`}
                      style={{
                        padding: '0.55rem 0.95rem',
                        borderRadius: '6px',
                        background: 'rgba(255,255,255,0.1)',
                        color: '#fff',
                        textDecoration: 'none',
                        fontWeight: 600,
                        fontSize: '0.84rem'
                      }}
                    >
                      Inspect Teams & Players →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default AdminBackupPage;
