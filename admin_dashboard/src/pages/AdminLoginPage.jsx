import { useState } from 'react';
import { AlertCircle, KeyRound, Lock, Shield } from 'lucide-react';

export default function AdminLoginPage({ loading, errorMsg, onUnlock }) {
  const [passkeyInput, setPasskeyInput] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = passkeyInput.trim();
    if (!cleaned) return;
    await onUnlock(cleaned);
    setPasskeyInput('');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-950 text-emerald-400 flex items-center justify-center shadow-sm">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              LankaTransit Control
            </h1>
            <p className="text-xs text-slate-500">
              Operations Admin & Fleet Verification
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Admin Secret Passkey
            </label>
            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="password"
                required
                value={passkeyInput}
                onChange={(e) => setPasskeyInput(e.target.value)}
                placeholder="Enter ADMIN_SECRET..."
                className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-11 bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>{loading ? 'Verifying...' : 'Unlock Control Center'}</span>
          </button>
        </form>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
