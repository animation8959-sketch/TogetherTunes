import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/api';

export function ProfilePage() {
  const { user, updateProfile, logout } = useAuth();
  const { notify } = useToast();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [city, setCity] = useState(user?.city || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [stats, setStats] = useState<Record<string, number>>({});

  useEffect(() => {
    apiFetch<{ stats: Record<string, number> }>('/api/stats')
      .then((res) => setStats(res.stats))
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile({ displayName, city, bio });
      notify('Profile updated', 'sage');
    } catch (err: any) {
      notify(err?.message || 'Could not update profile', 'coral');
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="tt-paper-card rounded-[28px] p-6 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-teal text-ivory flex items-center justify-center font-serif text-3xl font-semibold">
          {user?.displayName.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="font-serif text-2xl font-semibold truncate">{user?.displayName}</h1>
          <p className="text-xs text-ink-muted truncate">{user?.email}{user?.city ? ` · ${user.city}` : ''}</p>
        </div>
        <button onClick={logout} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-coral-soft text-coral-deep text-xs font-semibold">
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Songs Heard', val: stats.songsHeardCount || 0 },
          { label: 'Memories', val: stats.memoriesCount || 0 },
          { label: 'Dedications', val: stats.dedicationsCount || 0 },
          { label: 'Playlists', val: stats.playlistsCount || 0 },
          { label: 'Favourites', val: stats.favouritesCount || 0 },
          { label: 'Uploads', val: stats.uploadsCount || 0 },
        ].map((s) => (
          <div key={s.label} className="tt-paper-card rounded-2xl p-4 text-center">
            <div className="font-serif text-2xl font-semibold text-teal">{s.val}</div>
            <div className="text-[11px] text-ink-muted">{s.label}</div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSave} className="tt-paper-card rounded-3xl p-6 space-y-4">
        <h2 className="font-serif text-xl font-semibold">Edit Profile</h2>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Display name"
          className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
        />
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Your city"
          className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
        />
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={2}
          placeholder="A short status for your partner..."
          className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
        />
        <button type="submit" className="w-full py-3 rounded-full bg-teal text-ivory text-sm font-semibold">
          Save Changes
        </button>
      </form>
    </div>
  );
}
