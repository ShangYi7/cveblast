import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { ImportRequest, OsvMode, SupplyChainGraph } from '../../../shared/contracts';
import { useI18n } from '../../i18n';
import { CheckIcon, CloseIcon, UploadIcon } from '../icons/BlueprintIcons';

const MAX_LOCKFILE_BYTES = 20 * 1024 * 1024; // 20 MiB

interface LockfileImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (req: ImportRequest) => Promise<SupplyChainGraph>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

/**
 * 原生 <dialog> Lockfile 匯入彈窗：
 * - 先明確選擇 Offline Snapshot (0 外連) 或 Live OSV.dev (強制 confirmLiveOsv=true)
 * - 執行 20 MiB 與 lockfile v2/v3 前置檢查，防錯並保留使用者選擇狀態
 * - 匯入成功後顯示完整來源與覆蓋率回執
 */
export function LockfileImportDialog({ open, onClose, onImport }: LockfileImportDialogProps) {
  const { t, format, formatErrorCode } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<OsvMode>('offline_snapshot');
  const [confirmLiveOsv, setConfirmLiveOsv] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number>(0);
  const [lockfileText, setLockfileText] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [importedGraph, setImportedGraph] = useState<SupplyChainGraph | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [open]);

  const resetAndClose = () => {
    setValidationError(null);
    setSubmitError(null);
    setImportedGraph(null);
    setSubmitting(false);
    onClose();
  };

  const handleFile = async (file: File) => {
    setValidationError(null);
    setSubmitError(null);
    setImportedGraph(null);

    if (file.size > MAX_LOCKFILE_BYTES) {
      setValidationError(t.importDialog.validationTooLarge);
      setLockfileText(null);
      setFileName(null);
      return;
    }

    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setValidationError(t.importDialog.validationNotJson);
      setLockfileText(null);
      setFileName(null);
      return;
    }

    if (typeof parsed !== 'object' || parsed === null) {
      setValidationError(t.importDialog.validationNotJson);
      setLockfileText(null);
      return;
    }

    const record = parsed as Record<string, unknown>;
    const ver = record.lockfileVersion;
    if (ver !== 2 && ver !== 3) {
      setValidationError(format(t.importDialog.validationVersion, { version: String(ver ?? 'unknown') }));
      setLockfileText(null);
      return;
    }

    if (typeof record.packages !== 'object' || record.packages === null) {
      setValidationError(t.importDialog.validationMissingPackages);
      setLockfileText(null);
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);
    setLockfileText(text);
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleFile(file);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const canSubmit =
    Boolean(lockfileText) &&
    !submitting &&
    (mode === 'offline_snapshot' || confirmLiveOsv);

  const handleSubmit = async () => {
    if (!lockfileText || !canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await onImport({
        lockfileText,
        mode,
        confirmLiveOsv: mode === 'live_osv' ? confirmLiveOsv : undefined,
      });
      setImportedGraph(result);
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cb-dialog"
      onCancel={(e) => {
        e.preventDefault();
        resetAndClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) resetAndClose();
      }}
    >
      <div className="cb-dialog-header">
        <h2 className="cb-dialog-title">{t.importDialog.title}</h2>
        <button
          type="button"
          className="cb-btn cb-btn-ghost cb-btn-sm"
          onClick={resetAndClose}
          aria-label={t.importDialog.closeAria}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      <div className="cb-dialog-body">
        {importedGraph ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="cb-note-box" data-tone="green" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckIcon size={15} />
              <strong>{t.importDialog.receiptTitle}</strong>
            </div>

            <div className="cb-receipt-grid">
              <div className="cb-receipt-cell">
                <div className="cb-receipt-label">{t.facts.packages}</div>
                <div className="cb-receipt-val cb-tabular">{importedGraph.project.totalPackages}</div>
              </div>
              <div className="cb-receipt-cell">
                <div className="cb-receipt-label">{t.columns.CVE}</div>
                <div className="cb-receipt-val cb-tabular">{importedGraph.project.totalCves}</div>
              </div>
              <div className="cb-receipt-cell">
                <div className="cb-receipt-label">{t.honesty.requestsLabel}</div>
                <div className="cb-receipt-val cb-tabular">{importedGraph.receipt.requestsSent}</div>
              </div>
              <div className="cb-receipt-cell">
                <div className="cb-receipt-label">{t.honesty.coverageLabel}</div>
                <div className="cb-receipt-val cb-tabular">
                  {format(t.honesty.coverageValue, {
                    matched: importedGraph.snapshotCoverage.matched,
                    unmatched: importedGraph.snapshotCoverage.unmatched,
                  })}
                </div>
              </div>
            </div>

            {importedGraph.receipt.mode === 'offline_snapshot' &&
              importedGraph.snapshotCoverage.unmatched > 0 && (
                <div className="cb-note-box" data-tone="amber">
                  {t.honesty.unmatchedWarning}
                </div>
              )}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 12.5 }}>{t.importDialog.stepMode}</strong>

              <label className="cb-mode-card" data-selected={mode === 'offline_snapshot' ? 'true' : 'false'}>
                <input
                  type="radio"
                  name="osvMode"
                  checked={mode === 'offline_snapshot'}
                  onChange={() => setMode('offline_snapshot')}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{t.importDialog.offlineTitle}</div>
                  <div style={{ fontSize: 12, color: 'var(--cb-ink-secondary)', marginTop: 2 }}>
                    {t.importDialog.offlineDesc}
                  </div>
                </div>
              </label>

              <label className="cb-mode-card" data-selected={mode === 'live_osv' ? 'true' : 'false'}>
                <input
                  type="radio"
                  name="osvMode"
                  checked={mode === 'live_osv'}
                  onChange={() => setMode('live_osv')}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{t.importDialog.liveTitle}</div>
                  <div style={{ fontSize: 12, color: 'var(--cb-ink-secondary)', marginTop: 2 }}>
                    {t.importDialog.liveDesc}
                  </div>
                </div>
              </label>

              {mode === 'live_osv' && (
                <label
                  className="cb-note-box"
                  data-tone="blue"
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    className="cb-checkbox"
                    checked={confirmLiveOsv}
                    onChange={(e) => setConfirmLiveOsv(e.target.checked)}
                  />
                  <span>{t.importDialog.liveConfirmLabel}</span>
                </label>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 12.5 }}>{t.importDialog.stepFile}</strong>

              <div
                className="cb-dropzone"
                data-dragover={dragOver ? 'true' : 'false'}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <UploadIcon size={18} />
                <div style={{ fontSize: 12.5, fontWeight: 500 }}>{t.importDialog.dropHint}</div>
                {fileName && (
                  <div className="cb-chip" data-tone="green">
                    {format(t.importDialog.selectedFile, {
                      name: fileName,
                      size: formatBytes(fileSize),
                    })}
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={onFileChange}
              />

              {validationError && (
                <div className="cb-note-box" data-tone="red">
                  {validationError}
                </div>
              )}

              {Boolean(submitError) && (
                <div className="cb-note-box" data-tone="red">
                  <div style={{ fontWeight: 600 }}>{formatErrorCode(submitError).localized}</div>
                  {formatErrorCode(submitError).detail && (
                    <div className="cb-mono" style={{ fontSize: 11, marginTop: 4 }}>
                      {formatErrorCode(submitError).detail}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="cb-dialog-footer">
        {importedGraph ? (
          <button type="button" className="cb-btn cb-btn-primary" onClick={resetAndClose}>
            {t.importDialog.openTopologyBtn}
          </button>
        ) : (
          <>
            <button type="button" className="cb-btn" onClick={resetAndClose}>
              {t.importDialog.cancelBtn}
            </button>
            <button
              type="button"
              className="cb-btn cb-btn-primary"
              disabled={!canSubmit}
              onClick={() => void handleSubmit()}
            >
              {submitting ? t.importDialog.submittingBtn : t.importDialog.submitBtn}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
