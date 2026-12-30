import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RoomProvider } from './context/RoomContext';
import { ToastProvider } from './context/ToastContext';
import { LoginPage, SignUpPage } from './pages/AuthPages';
import { DedicatePage } from './pages/DedicatePage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LyricsPage } from './pages/LyricsPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { PlayerPage } from './pages/PlayerPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { ProfilePage } from './pages/ProfilePage';
import { QueuePage } from './pages/QueuePage';
import { CreateRoomPage, JoinRoomPage } from './pages/RoomPages';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { SleepModePage } from './pages/SleepModePage';
import { TogetherPage } from './pages/TogetherPage';
import { WelcomePage } from './pages/WelcomePage';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="font-serif italic text-3xl text-teal font-semibold">TogetherTunes</div>
          <div className="text-xs text-ink-muted">Connecting your listening space...</div>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <RoomProvider>
            <Routes>
              <Route path="/" element={<WelcomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignUpPage />} />

              <Route path="/home" element={<Protected><HomePage /></Protected>} />
              <Route path="/create-room" element={<Protected><CreateRoomPage /></Protected>} />
              <Route path="/join-room" element={<Protected><JoinRoomPage /></Protected>} />
              <Route path="/together" element={<Protected><TogetherPage /></Protected>} />
              <Route path="/player" element={<Protected><PlayerPage /></Protected>} />
              <Route path="/search" element={<Protected><SearchPage /></Protected>} />
              <Route path="/queue" element={<Protected><QueuePage /></Protected>} />
              <Route path="/playlists" element={<Protected><PlaylistsPage /></Protected>} />
              <Route path="/lyrics" element={<Protected><LyricsPage /></Protected>} />
              <Route path="/memories" element={<Protected><MemoriesPage /></Protected>} />
              <Route path="/dedicate" element={<Protected><DedicatePage /></Protected>} />
              <Route path="/history" element={<Protected><HistoryPage /></Protected>} />
              <Route path="/sleep" element={<Protected><SleepModePage /></Protected>} />
              <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
              <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RoomProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
export default App;
