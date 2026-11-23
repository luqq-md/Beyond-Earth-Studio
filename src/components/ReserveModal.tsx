import { useState } from 'react';
import { Check, X } from 'lucide-react';

export interface ReserveModalProps {
  open: boolean;
  onClose: () => void;
  isSoftwareGl: boolean;
}

export function ReserveModal({ open, onClose, isSoftwareGl }: ReserveModalProps) {
  const [edition, setEdition] = useState<'yeti' | 'corsair'>('yeti');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const panelClass = isSoftwareGl
    ? 'bg-zinc-950/96 border border-white/15'
    : 'bg-zinc-950/90 backdrop-blur-xl border border-white/15';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reserve-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-zinc-950/55"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md rounded-3xl p-6 sm:p-7 text-white shadow-2xl ${panelClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          data-cursor-interactive="true"
          aria-label="Close reservation dialog"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {submitted ? (
          <div className="py-5 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#80FF3B]/20 text-[#80FF3B] flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <h2 id="reserve-modal-title" className="text-xl font-semibold">
              Spot Reserved
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              We reserved a <span className="text-white font-medium">{edition === 'yeti' ? 'Genesis Fluffy Yeti' : 'Corsair Edition'}</span>{' '}
              mint allocation for <span className="text-white font-medium">{email}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setEmail('');
                onClose();
              }}
              className="mt-2 inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-white text-zinc-950 text-sm font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              Back to Experience
            </button>
          </div>
        ) : (
          <div>
            <p className="text-xs font-medium text-[#80FF3B] mb-1">Early Access Allocation</p>
            <h2 id="reserve-modal-title" className="text-2xl font-semibold tracking-tight">
              Reserve Your Companion
            </h2>
            <p className="text-sm text-zinc-300 mt-1.5 leading-relaxed">
              Lock in priority mint access and receive the rigged 3D GLB bundle on launch day.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!email.trim()) return;
                setSubmitted(true);
              }}
              className="mt-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setEdition('yeti')}
                  data-cursor-interactive="true"
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    edition === 'yeti'
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-white/6 text-white border-white/12 hover:bg-white/12'
                  }`}
                >
                  <div className="text-xs font-semibold">Genesis Yeti</div>
                  <div className="text-[11px] opacity-75 mt-0.5">Interactive 3D Rig</div>
                </button>
                <button
                  type="button"
                  onClick={() => setEdition('corsair')}
                  data-cursor-interactive="true"
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    edition === 'corsair'
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-white/6 text-white border-white/12 hover:bg-white/12'
                  }`}
                >
                  <div className="text-xs font-semibold">Corsair Edition</div>
                  <div className="text-[11px] opacity-75 mt-0.5">Motion Turnaround</div>
                </button>
              </div>

              <div>
                <label htmlFor="reserve-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Email address
                </label>
                <input
                  id="reserve-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="explorer@domain.com"
                  className="w-full rounded-xl bg-white/8 border border-white/15 px-4 py-2.5 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#80FF3B]"
                />
              </div>

              <button
                type="submit"
                data-cursor-interactive="true"
                className="w-full py-3 px-5 rounded-full bg-[#80FF3B] hover:bg-[#95ff5c] text-zinc-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                Confirm Reservation
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
