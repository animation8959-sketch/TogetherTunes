import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, PlusCircle, Users } from 'lucide-react';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';

export function CreateRoomPage() {
  const { createRoom } = useRoom();
  const { notify } = useToast();
  const nav = useNavigate();
  const [name, setName] = useState('Our Late Night Room');
  const [maxMembers, setMaxMembers] = useState(2);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const room = await createRoom(name, maxMembers);
      notify(`Room created! Share code: ${room.code}`, 'sage');
      nav('/together');
    } catch (err: any) {
      notify(err?.message || 'Could not create room', 'coral');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-8 space-y-6">
      <div className="text-center">
        <div className="w-14 h-14 rounded-full bg-teal text-ivory mx-auto flex items-center justify-center mb-3 shadow-soft">
          <PlusCircle className="w-7 h-7" />
        </div>
        <h1 className="font-serif text-3xl font-semibold">Create Listening Room</h1>
        <p className="text-sm text-ink-muted mt-1">A private space locked to you and your partner.</p>
      </div>

      <form onSubmit={handleSubmit} className="tt-paper-card rounded-[28px] p-7 space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">Room Name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">Room Capacity</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMaxMembers(2)}
              className={`p-3 rounded-2xl border text-left text-sm transition ${
                maxMembers === 2 ? 'bg-teal text-ivory border-teal' : 'bg-ivory border-ivory-line text-ink'
              }`}
            >
              <div className="font-semibold">Couple (2)</div>
              <div className="text-[11px] opacity-80">Default private room</div>
            </button>
            <button
              type="button"
              onClick={() => setMaxMembers(6)}
              className={`p-3 rounded-2xl border text-left text-sm transition ${
                maxMembers === 6 ? 'bg-teal text-ivory border-teal' : 'bg-ivory border-ivory-line text-ink'
              }`}
            >
              <div className="font-semibold flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Small Group (6)</div>
              <div className="text-[11px] opacity-80">Optional future mode</div>
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 rounded-full bg-teal text-ivory font-semibold text-sm hover:bg-teal-cta disabled:opacity-60"
        >
          {busy ? 'Creating...' : 'Create Private Room'}
        </button>
      </form>
    </div>
  );
}

export function JoinRoomPage() {
  const { joinRoomByCode } = useRoom();
  const { notify } = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') || '');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const room = await joinRoomByCode(code);
      notify(`Joined "${room.name}"!`, 'sage');
      nav('/together');
    } catch (err: any) {
      notify(err?.message || 'Unable to join room', 'coral');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-8 space-y-6">
      <div className="text-center">
        <div className="w-14 h-14 rounded-full bg-coral text-ivory mx-auto flex items-center justify-center mb-3 shadow-soft">
          <KeyRound className="w-7 h-7" />
        </div>
        <h1 className="font-serif text-3xl font-semibold">Join Listening Room</h1>
        <p className="text-sm text-ink-muted mt-1">Enter the 6-character invite code your partner shared.</p>
      </div>

      <form onSubmit={handleSubmit} className="tt-paper-card rounded-[28px] p-7 space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">Room Code</label>
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={10}
            placeholder="ABC123"
            className="w-full px-4 py-4 rounded-2xl bg-ivory border border-ivory-line text-center font-mono text-2xl tracking-[0.28em] outline-none focus:border-teal"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 rounded-full bg-teal text-ivory font-semibold text-sm hover:bg-teal-cta disabled:opacity-60"
        >
          {busy ? 'Joining...' : 'Enter Room Together'}
        </button>
      </form>
    </div>
  );
}
