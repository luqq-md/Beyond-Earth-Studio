import { useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { NavSectionId } from '../types/hero';

export interface SectionOverlayProps {
  activeSection: NavSectionId;
  onClose: () => void;
  onOpenReserve: () => void;
  isSoftwareGl: boolean;
}

const STORIES = [
  {
    name: 'Maren Solberg',
    role: 'Art Director, Oslo',
    quote:
      'Having a responsive 3D companion anchored to our landing experience lifted visitor engagement time by 42% in the first two weeks.',
  },
  {
    name: 'Kenji Takahashi',
    role: 'Creative Technologist, Tokyo',
    quote:
      'Swapping in our studio GLB rig took one prop change—head tracking and hillside grounding worked right out of the box at a locked 60fps.',
  },
];

export function SectionOverlay({
  activeSection,
  onClose,
  onOpenReserve,
  isSoftwareGl,
}: SectionOverlayProps) {
  const [storyIdx, setStoryIdx] = useState(0);
  const [selectedPlan, setSelectedPlan] = useState<'genesis' | 'studio'>('genesis');
  const [contactSent, setContactSent] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');

  if (activeSection === 'device') return null;

  const surfaceClass = isSoftwareGl
    ? 'bg-zinc-950/94 border border-white/14'
    : 'bg-zinc-950/84 backdrop-blur-xl border border-white/14';

  return (
    <aside
      aria-label={`${activeSection} details`}
      className={`fixed top-22 right-4 sm:right-8 z-30 w-[calc(100vw-2rem)] sm:w-[390px] rounded-3xl p-6 text-white shadow-[0_24px_60px_rgba(4,12,24,0.45)] ${surfaceClass}`}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <p className="text-xs text-[#80FF3B] font-medium mb-1">
            {activeSection === 'real-stories' && 'Community'}
            {activeSection === 'science' && 'Motion Architecture'}
            {activeSection === 'plans' && 'Collector Editions'}
            {activeSection === 'reach-us' && 'Studio Direct'}
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-white">
            {activeSection === 'real-stories' && 'Real Stories'}
            {activeSection === 'science' && 'Spatial Physics & Lerp'}
            {activeSection === 'plans' && 'Collection Plans'}
            {activeSection === 'reach-us' && 'Reach Our Team'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-cursor-interactive="true"
          aria-label="Return to hero view"
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {activeSection === 'real-stories' && (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-zinc-200">
            &ldquo;{STORIES[storyIdx].quote}&rdquo;
          </p>
          <div className="text-xs text-zinc-400">
            <span className="text-white font-medium">{STORIES[storyIdx].name}</span>
            <span aria-hidden="true"> · </span>
            <span>{STORIES[storyIdx].role}</span>
          </div>
          <div className="flex items-center gap-2 pt-2">
            {STORIES.map((s, idx) => (
              <button
                key={s.name}
                type="button"
                onClick={() => setStoryIdx(idx)}
                data-cursor-interactive="true"
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  storyIdx === idx
                    ? 'bg-white text-zinc-950 font-semibold'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                0{idx + 1}. {s.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSection === 'science' && (
        <div className="space-y-3.5 text-sm text-zinc-300">
          <p className="leading-relaxed">
            Pointer coordinates normalize cleanly across <span className="text-white font-mono">[-1, 1]</span>{' '}
            and settle via exponential linear interpolation calibrated to{' '}
            <span className="text-white font-mono">0.06</span> inertia per 60fps frame.
          </p>
          <div className="divide-y divide-white/10 border-t border-b border-white/10 text-xs">
            <div className="py-2.5 flex justify-between">
              <span className="text-zinc-400">Sky &amp; Clouds (Far)</span>
              <span className="font-mono tabular-nums text-white">-0.3x · 1.08 scale</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-zinc-400">Character Head / Torso</span>
              <span className="font-mono tabular-nums text-white">±15° Y · ±10° X</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-zinc-400">Meadow Hill (Foreground)</span>
              <span className="font-mono tabular-nums text-white">1.2x GPU parallax</span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-zinc-400">Hero Display Type</span>
              <span className="font-mono tabular-nums text-white">±6px counter-shift</span>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'plans' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPlan('genesis')}
              data-cursor-interactive="true"
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                selectedPlan === 'genesis'
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-white/5 text-white border-white/12 hover:bg-white/10'
              }`}
            >
              <div className="text-xs font-medium opacity-70">Genesis Pass</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">0.18 ETH</div>
              <div className="text-[11px] opacity-75 mt-1">1 rigged 3D Yeti + GLB</div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan('studio')}
              data-cursor-interactive="true"
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                selectedPlan === 'studio'
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-white/5 text-white border-white/12 hover:bg-white/10'
              }`}
            >
              <div className="text-xs font-medium opacity-70">Founders Trio</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">0.45 ETH</div>
              <div className="text-[11px] opacity-75 mt-1">3 companions + source</div>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenReserve}
            data-cursor-interactive="true"
            className="w-full py-2.5 px-4 rounded-full bg-[#80FF3B] hover:bg-[#95ff5c] text-zinc-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Reserve {selectedPlan === 'genesis' ? 'Genesis Pass' : 'Founders Trio'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSection === 'reach-us' && (
        <div>
          {contactSent ? (
            <div className="py-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-[#80FF3B]/20 text-[#80FF3B] flex items-center justify-center mx-auto">
                <Check className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-white">Message received</p>
              <p className="text-xs text-zinc-400">
                Our creative engineering team will reply to {contactEmail} shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setContactSent(false);
                  setContactMsg('');
                }}
                className="text-xs text-[#80FF3B] underline cursor-pointer mt-1"
              >
                Send another note
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!contactEmail.trim()) return;
                setContactSent(true);
              }}
              className="space-y-3"
            >
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@studio.com"
                className="w-full rounded-xl bg-white/8 border border-white/14 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#80FF3B]"
              />
              <textarea
                rows={3}
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder="Tell us about your custom 3D mascot or collection..."
                className="w-full rounded-xl bg-white/8 border border-white/14 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#80FF3B] resize-none"
              />
              <button
                type="submit"
                data-cursor-interactive="true"
                className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-100 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                Send Message
              </button>
            </form>
          )}
        </div>
      )}
    </aside>
  );
}
