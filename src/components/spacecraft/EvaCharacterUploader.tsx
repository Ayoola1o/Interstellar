import React, { useRef, useState } from 'react';
import { Box, CheckCircle2, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  CustomCharacterSummary,
  MAX_GLB_FILE_BYTES,
} from '../../game/persistence/characterAssetStore';

interface EvaCharacterUploaderProps {
  character: CustomCharacterSummary | null;
  busy: boolean;
  error: string | null;
  compact?: boolean;
  onUploadFile: (file: File) => Promise<void>;
  onUpdateTransform: (yawOffsetDeg: number, scaleMultiplier: number) => Promise<void>;
  onResetDefault: () => Promise<void>;
}

const YAW_PRESETS = [0, 90, 180, 270];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function EvaCharacterUploader({
  character,
  busy,
  error,
  compact = false,
  onUploadFile,
  onUpdateTransform,
  onResetDefault,
}: EvaCharacterUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    await onUploadFile(file);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const hasEmbeddedAnims = Boolean(
    character &&
      (character.detectedClips.idle ||
        character.detectedClips.walk ||
        character.detectedClips.run ||
        character.detectedClips.jump),
  );

  return (
    <div
      className={`rounded-xl border border-white/12 bg-[#070d19] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-3.5'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <Box className="w-3.5 h-3.5 shrink-0" />
            <span>Custom EVA 3D Character (.glb / .gltf)</span>
          </div>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Upload your own 3D character mesh to walk and drive on moons and planets. Auto-normalized
            to 1.84 m height, auto-saved to browser IndexedDB, with embedded animation detection and
            procedural stride fallback.
          </p>
        </div>
        {character && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onResetDefault()}
            className="min-h-8 px-2.5 rounded-lg border border-white/14 hover:border-amber-400/55 text-[11px] text-slate-300 hover:text-amber-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Restore built-in EMU Astronaut suit"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Default EMU</span>
          </button>
        )}
      </div>

      {/* Dropzone & File Input */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          dragging
            ? 'border-cyan-400 bg-cyan-400/10'
            : 'border-white/18 bg-[#040811] hover:border-cyan-400/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".glb,.gltf"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <div className="min-w-0">
          <div className="text-xs font-medium text-white truncate">
            {busy
              ? 'Parsing & normalizing 3D character...'
              : character
                ? `Active: ${character.fileName}`
                : 'Using Built-In Procedural EMU Astronaut'}
          </div>
          <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
            {character
              ? `${formatBytes(character.byteSize)} · Auto-saved locally in browser`
              : `Drop a .glb or self-contained .gltf file here (max ${Math.round(
                  MAX_GLB_FILE_BYTES / (1024 * 1024),
                )} MB)`}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="min-h-9 px-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{character ? 'Replace .GLB' : 'Upload .GLB Model'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/55 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Active Character Animation & Orientation Controls */}
      {character && (
        <div className="rounded-lg border border-white/10 bg-[#050a14] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
            <span className="text-emerald-300 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {hasEmbeddedAnims
                  ? `Embedded Animations (${character.detectedClips.allNames.length} clip${
                      character.detectedClips.allNames.length === 1 ? '' : 's'
                    })`
                  : 'Static Mesh · Procedural Stride Fallback Active'}
              </span>
            </span>
          </div>

          {hasEmbeddedAnims && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px] font-mono-tabular">
              {(
                [
                  ['IDLE', character.detectedClips.idle],
                  ['WALK', character.detectedClips.walk],
                  ['RUN', character.detectedClips.run],
                  ['JUMP', character.detectedClips.jump],
                ] as const
              ).map(([slot, name]) => (
                <div
                  key={slot}
                  className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 truncate"
                >
                  <span className="text-slate-400">{slot}: </span>
                  <span className={name ? 'text-cyan-200' : 'text-slate-500'}>
                    {name ?? 'Fallback'}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/10">
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono-tabular text-slate-400 flex items-center justify-between">
                <span>FACING ORIENTATION</span>
                <span className="text-white">{character.yawOffsetDeg}°</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {YAW_PRESETS.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => void onUpdateTransform(deg, character.scaleMultiplier)}
                    className={`min-h-7 rounded border text-[11px] font-mono-tabular transition-colors ${
                      character.yawOffsetDeg === deg
                        ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-semibold'
                        : 'bg-white/[0.04] text-slate-300 border-white/12 hover:border-cyan-400/50'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono-tabular text-slate-400 flex items-center justify-between">
                <span>HEIGHT SCALE</span>
                <span className="text-white">{character.scaleMultiplier.toFixed(2)}×</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={character.scaleMultiplier}
                  aria-label="Custom 3D character height scale"
                  onChange={(e) =>
                    void onUpdateTransform(character.yawOffsetDeg, parseFloat(e.target.value))
                  }
                  className="w-full accent-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => void onUpdateTransform(0, 1.0)}
                  aria-label="Reset orientation and scale"
                  className="min-w-7 min-h-7 rounded border border-white/12 hover:border-white/30 flex items-center justify-center text-slate-400 hover:text-white shrink-0"
                  title="Reset facing & scale"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
