import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Headphones, Lock, Mail, Moon, Radio, Sparkles } from 'lucide-react';

export function WelcomePage() {
  return (
    <div className="min-h-screen bg-ivory text-ink flex flex-col">
      {/* Header */}
      <header className="max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between">
        <div>
          <span className="font-serif italic text-3xl font-semibold text-teal">TogetherTunes</span>
          <span className="hidden sm:inline ml-3 text-xs uppercase tracking-[0.2em] text-ink-muted">Two People · One Playlist</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login" className="px-5 py-2.5 rounded-full text-sm font-medium text-teal hover:bg-ivory-line/50 transition">
            Log In
          </Link>
          <Link to="/signup" className="px-5 py-2.5 rounded-full text-sm font-semibold bg-teal text-ivory hover:bg-teal-cta shadow-soft transition">
            Get Started
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl w-full mx-auto px-6 pt-8 pb-16 grid lg:grid-cols-2 gap-12 items-center flex-1">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sage-soft text-sage-deep text-xs font-semibold tracking-wide">
            <span className="w-2 h-2 rounded-full bg-sage-deep animate-pulse" />
            Real-Time Synchronized Couple Listening
          </div>
          <h1 className="font-serif text-4xl sm:text-6xl font-semibold leading-[1.08] text-ink">
            Distance fades when the <span className="italic text-teal">same song</span> plays.
          </h1>
          <p className="text-base sm:text-lg text-ink-muted leading-relaxed max-w-xl">
            Create a private room, invite your partner with one code, and listen in lockstep from any city or device — with equal playback control, live lyrics, polaroid memories, wax-sealed song dedications, and a shared sleep timer.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/signup" className="px-7 py-3.5 rounded-full bg-teal text-ivory font-semibold shadow-soft hover:bg-teal-cta transition">
              Create Your Private Room
            </Link>
            <Link to="/login" className="px-7 py-3.5 rounded-full border border-teal/30 bg-ivory-card text-teal font-medium hover:bg-ivory-line/40 transition">
              Join With a Code
            </Link>
          </div>
        </div>

        {/* Showcase Preview Card matching Renvy aesthetic */}
        <div className="relative">
          <div className="rounded-[32px] tt-now-playing-bg text-ivory p-8 shadow-polaroid border border-ivory-line/20 space-y-6">
            <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-ivory/70">
              <span>Playing For Both</span>
              <span className="px-2.5 py-1 rounded-full bg-sage-soft text-sage-deep font-semibold normal-case tracking-normal">● Live Sync</span>
            </div>
            <div className="w-48 h-48 mx-auto rounded-full border-4 border-ochre-bright/80 bg-gradient-to-br from-teal via-coral/60 to-purple/70 flex items-center justify-center shadow-glow">
              <Headphones className="w-16 h-16 text-ivory" />
            </div>
            <div className="text-center">
              <div className="font-serif italic text-2xl font-semibold">Our Late Night Mix</div>
              <div className="text-xs text-ivory/70 mt-1">Server-timestamped · NTP offset · Drift smoothing</div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-[11px] text-center">
              <div className="rounded-2xl bg-teal-card/80 p-3 border border-ivory/10">
                <Radio className="w-4 h-4 text-ochre-bright mx-auto mb-1" />
                Live Sync
              </div>
              <div className="rounded-2xl bg-teal-card/80 p-3 border border-ivory/10">
                <Heart className="w-4 h-4 text-coral mx-auto mb-1" />
                Memories
              </div>
              <div className="rounded-2xl bg-teal-card/80 p-3 border border-ivory/10">
                <Moon className="w-4 h-4 text-purple-soft mx-auto mb-1" />
                Sleep Mode
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Strip */}
      <section className="bg-teal-header text-ivory py-12 px-6">
        <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: Headphones, title: 'Equal Control', desc: 'Both partners play, pause, seek, reorder, and lock controls seamlessly.' },
            { icon: Sparkles, title: 'Modular Music Engine', desc: 'Howler.js, WaveSurfer.js, FFmpeg audio processing, and Faster-Whisper captions.' },
            { icon: Mail, title: 'Wax-Sealed Dedications', desc: 'Send heartfelt song notes that arrive live inside your private room.' },
            { icon: Lock, title: 'Private by Default', desc: 'JWT-authenticated rooms, authorized uploads, and local-only volume.' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl bg-teal-deep/60 border border-ivory/10 p-5">
              <Icon className="w-5 h-5 text-ochre-bright mb-3" />
              <h3 className="font-serif text-lg font-semibold">{title}</h3>
              <p className="text-xs text-ivory/75 mt-1 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
