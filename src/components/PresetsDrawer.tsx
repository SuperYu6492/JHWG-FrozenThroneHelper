import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Download,
  FolderOpen,
  Pencil,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { TacticalPreset } from '../hooks/usePlannerStore';
import { copyTextToClipboard } from '../utils/clipboard';

interface PresetsDrawerProps {
  presets: (TacticalPreset | null)[];
  hasAnySteps: boolean;
  feedbackMsg: { text: string; ok: boolean } | null;
  onFeedback: (text: string, ok?: boolean) => void;
  onSavePreset: (slot: number) => void;
  onRenamePreset: (slot: number, name: string) => void;
  onLoadPreset: (slot: number, keepCurrentTribeNames?: boolean) => void;
  onDeletePreset: (slot: number) => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => boolean;
  onClearAllRoutes: () => void;
  onResetMatch: () => void;
}

export const PresetsDrawer: React.FC<PresetsDrawerProps> = ({
  presets,
  hasAnySteps,
  feedbackMsg,
  onFeedback,
  onSavePreset,
  onRenamePreset,
  onLoadPreset,
  onDeletePreset,
  onExportJson,
  onImportJson,
  onClearAllRoutes,
  onResetMatch,
}) => {
  const [presetsExpanded, setPresetsExpanded] = useState(false);
  const [keepTribeNamesOnLoad, setKeepTribeNamesOnLoad] = useState(true);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [resetMenuOpen, setResetMenuOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadJson = () => {
    try {
      const json = onExportJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `冰封王座战术方案_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onFeedback('已导出配置 JSON');
    } catch {
      onFeedback('导出失败，请重试', false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const ok = onImportJson(text);
      onFeedback(ok ? '已导入配置方案' : '配置格式无效，导入失败', ok);
    } catch {
      onFeedback('读取文件失败', false);
    }
  };

  const handleCopyConfigText = async () => {
    try {
      const json = onExportJson();
      await copyTextToClipboard(json);
      onFeedback('已复制配置文本，可直接发送给同盟或跨设备导入');
    } catch {
      onFeedback('复制失败，请改用导出 JSON 文件', false);
    }
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) return;
    const ok = onImportJson(pasteText.trim());
    if (ok) {
      setPasteOpen(false);
      setPasteText('');
      onFeedback('已从文本导入配置方案');
    } else {
      onFeedback('配置格式无效，请检查是否粘贴完整', false);
    }
  };

  const commitPresetRename = (slot: number) => {
    if (editingName.trim()) {
      onRenamePreset(slot, editingName.trim());
    }
    setEditingSlot(null);
    setEditingName('');
  };

  return (
    <div className="shrink-0 rounded-xl border border-slate-800/90 bg-[#0b1522]">
      <button
        type="button"
        onClick={() => setPresetsExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
      >
        <span className="inline-flex items-center gap-1.5">
          <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
          战术预案存档 & 配置导入导出
        </span>
        {presetsExpanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
        )}
      </button>

      {presetsExpanded && (
        <div className="max-h-[34vh] space-y-2 overflow-y-auto border-t border-slate-800/80 px-3 py-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
            <input
              type="checkbox"
              checked={keepTribeNamesOnLoad}
              onChange={(e) => setKeepTribeNamesOnLoad(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 accent-sky-400"
            />
            <span>载入预案时保留当前部落名称</span>
          </label>

          <div className="space-y-1.5">
            {[0, 1, 2].map((slot) => {
              const preset = presets[slot];
              const isEditing = editingSlot === slot;
              const timeLabel = preset
                ? new Date(preset.updatedAt).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '空槽位';
              return (
                <div
                  key={slot}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        <input
                          type="text"
                          maxLength={14}
                          value={editingName}
                          autoFocus
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitPresetRename(slot);
                            if (e.key === 'Escape') setEditingSlot(null);
                          }}
                          className="min-w-0 flex-1 rounded border border-sky-400 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitPresetRename(slot)}
                          className="rounded p-0.5 text-emerald-400 hover:bg-slate-800"
                          aria-label="保存名称"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="truncate font-semibold text-slate-200">
                          {preset ? preset.name : `预案 ${slot + 1}`}
                        </span>
                        {preset && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSlot(slot);
                              setEditingName(preset.name);
                            }}
                            className="rounded p-0.5 text-slate-500 hover:text-sky-300 shrink-0"
                            title="重命名预案"
                            aria-label="重命名预案"
                          >
                            <Pencil className="h-2.5 w-2.5" />
                          </button>
                        )}
                        <span className="shrink-0 font-mono-num text-[10px] text-slate-500">
                          {timeLabel}
                        </span>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSavePreset(slot);
                          onFeedback(`已存入${preset ? preset.name : `预案 ${slot + 1}`}`);
                        }}
                        className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-300 hover:bg-sky-500/25"
                      >
                        <Save className="h-3 w-3" />
                        保存
                      </button>
                      {preset && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onLoadPreset(slot, keepTribeNamesOnLoad);
                              onFeedback(`已载入${preset.name}`);
                            }}
                            className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-300 hover:bg-emerald-500/25"
                          >
                            载入
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePreset(slot);
                              onFeedback(`已清空${preset.name}`);
                            }}
                            className="rounded p-0.5 text-slate-500 hover:text-rose-300"
                            aria-label={`清除预案 ${slot + 1}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3 w-3" />
              导出文件
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Upload className="h-3 w-3" />
              导入文件
            </button>
            <button
              type="button"
              onClick={handleCopyConfigText}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Copy className="h-3 w-3" />
              复制配置
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteOpen((v) => !v);
                setResetMenuOpen(false);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium whitespace-nowrap ${
                pasteOpen
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <ClipboardPaste className="h-3 w-3" />
              粘贴导入
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="sr-only"
            />
          </div>

          {pasteOpen && (
            <div className="space-y-1.5 rounded-lg border border-slate-700 bg-slate-900/90 p-2">
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="粘贴之前复制的配置 JSON 文本..."
                className="w-full resize-none rounded border border-slate-700 bg-[#08101a] p-1.5 font-mono-num text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <div className="flex justify-end gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setPasteOpen(false);
                    setPasteText('');
                  }}
                  className="rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={handlePasteImport}
                  className="rounded bg-sky-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                >
                  确认导入
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setResetMenuOpen((v) => !v);
              setPasteOpen(false);
            }}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/5 py-1.5 text-[11px] font-medium text-rose-300/90 hover:bg-rose-500/15"
          >
            <RotateCcw className="h-3 w-3" />
            重置为空白配置（新开一局）
          </button>

          {resetMenuOpen && (
            <div className="space-y-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px]">
              <div className="flex items-center justify-between text-rose-200">
                <span className="font-semibold">选择重置范围</span>
                <button
                  type="button"
                  onClick={() => setResetMenuOpen(false)}
                  className="text-slate-400 hover:text-slate-200"
                >
                  取消
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!hasAnySteps}
                  onClick={() => {
                    onClearAllRoutes();
                    setResetMenuOpen(false);
                    onFeedback('已清空全部路线');
                  }}
                  className="rounded-md border border-slate-700 bg-slate-900/90 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                >
                  仅清全部路线
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetMatch();
                    setResetMenuOpen(false);
                    onFeedback('已重置为空白配置');
                  }}
                  className="rounded-md bg-rose-500/85 py-1.5 font-semibold text-white hover:bg-rose-500"
                >
                  全部重置(含名)
                </button>
              </div>
            </div>
          )}

          {feedbackMsg && (
            <p
              className={`text-center text-[11px] font-medium ${
                feedbackMsg.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {feedbackMsg.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
