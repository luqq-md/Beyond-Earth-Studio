import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Upload } from 'lucide-react';
import { ATTACHED_CORSAIR_VIDEO_URL, CharacterSource } from '../types/hero';

export interface CharacterSwapDockProps {
  activeSource: CharacterSource;
  onChangeSource: (source: CharacterSource) => void;
  loadError: string | null;
  isSoftwareGl: boolean;
}

/**
 * Unobtrusive collapsible bottom-right character switcher demonstrating the
 * swap-in prop API (`yeti`, attached `video`, or user-uploaded `.glb` / `.png`).
 */
export function CharacterSwapDock({
  activeSource,
  onChangeSource,
  loadError,
  isSoftwareGl,
}: CharacterSwapDockProps) {
  const [expanded, setExpanded] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  const surfaceClass = isSoftwareGl
    ? 'bg-zinc-900/92 border border-white/12'
    : 'bg-zinc-900/84 backdrop-blur-md border border-white/12';

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (lastBlobUrlRef.current) {
      URL.revokeObjectURL(lastBlobUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    lastBlobUrlRef.current = objectUrl;

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      onChangeSource({ type: 'glb', url: objectUrl, label: file.name });
    } else if (lower.endsWith('.mp4') || lower.endsWith('.webm')) {
      onChangeSource({ type: 'video', url: objectUrl, label: file.name });
    } else {
      onChangeSource({ type: 'image', url: objectUrl, label: file.name });
    }

    // Reset input so re-selecting the same file works cleanly
    e.target.value = '';
  };

  return (
    <div className="fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-30 flex flex-col items-end gap-2">
      {loadError && (
        <div
          role="alert"
          className="bg-zinc-950/92 text-amber-200 text-xs px-3.5 py-2 rounded-xl border border-amber-400/30 max-w-xs shadow-lg"
        >
          {loadError}
        </div>
      )}

      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        data-cursor-interactive="true"
        aria-expanded={expanded}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium text-white/80 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 ${surfaceClass}`}
      >
        <span>{expanded ? 'Hide Character Switch' : 'Swap Character'}</span>
        {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
      </button>

      {expanded && (
        <div
          className={`flex items-center gap-1 p-1.5 rounded-full shadow-[0_12px_36px_rgba(8,18,28,0.34)] ${surfaceClass}`}
        >
          <button
            type="button"
            onClick={() => onChangeSource({ type: 'yeti', label: '3D Yeti' })}
            data-cursor-interactive="true"
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeSource.type === 'yeti'
                ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            3D Yeti
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeSource({
                type: 'video',
                url: ATTACHED_CORSAIR_VIDEO_URL,
                label: 'Corsair Clip',
              })
            }
            data-cursor-interactive="true"
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeSource.type === 'video' && activeSource.url === ATTACHED_CORSAIR_VIDEO_URL
                ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            Corsair Video
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-cursor-interactive="true"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeSource.type === 'glb' ||
              activeSource.type === 'image' ||
              (activeSource.type === 'video' && activeSource.url !== ATTACHED_CORSAIR_VIDEO_URL)
                ? 'bg-[#80FF3B] text-zinc-950 font-semibold shadow-sm'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>GLB / PNG</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf,.png,.webp,.jpg,.jpeg,.mp4,.webm"
            onChange={handleFileSelected}
            className="hidden"
            aria-label="Upload custom GLB 3D model, transparent PNG, or character video"
          />
        </div>
      )}
    </div>
  );
}
