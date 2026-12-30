import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import {
  NormalizedTrack,
  ProcessingJob,
  RoomPlaybackState,
  TrackSubtitles,
  WaveformData,
} from '../../../shared/types/index.js';
import { config } from '../config.js';
import { syncEngine } from '../music-engine/synchronization/SyncEngine.js';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  authProvider?: 'local' | 'google';
  googleSub?: string;
  displayName: string;
  avatarUrl?: string;
  city?: string;
  bio: string;
  settings: {
    driftThresholdMs: number;
    autoFadeSleep: boolean;
    showDiagnostics: boolean;
    audioQuality: 'standard' | 'high';
  };
  createdAt: string;
}

export interface RoomRecord {
  id: string;
  code: string;
  name: string;
  createdBy: string;
  maxMembers: number;
  isPrivate: boolean;
  memberIds: string[];
  state: RoomPlaybackState;
  createdAt: string;
}

export interface TrackRecord extends NormalizedTrack {
  storagePath?: string;
  ownerUserId?: string;
  roomId?: string;
  waveform?: WaveformData;
  createdAt: string;
}

export interface PlaylistRecord {
  id: string;
  roomId?: string;
  ownerId: string;
  name: string;
  description: string;
  occasion: string;
  coverTone: 'teal' | 'coral' | 'purple' | 'sage' | 'ochre';
  tracks: NormalizedTrack[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryRecord {
  id: string;
  roomId?: string;
  createdBy: string;
  createdByName: string;
  title: string;
  note: string;
  memoryDate: string;
  occasion: string;
  photoUrl?: string;
  track?: NormalizedTrack;
  createdAt: string;
}

export interface DedicationRecord {
  id: string;
  roomId?: string;
  senderId: string;
  senderName: string;
  recipientName: string;
  message: string;
  sealColor: 'teal' | 'coral' | 'purple' | 'ochre';
  track: NormalizedTrack;
  openedAt?: string;
  createdAt: string;
}

interface PersistedShape {
  users: UserRecord[];
  rooms: RoomRecord[];
  tracks: TrackRecord[];
  subtitles: Record<string, TrackSubtitles>;
  jobs: ProcessingJob[];
  playlists: PlaylistRecord[];
  memories: MemoryRecord[];
  dedications: DedicationRecord[];
  favourites: Record<string, NormalizedTrack[]>;
}

const DEFAULT_STATE: PersistedShape = {
  users: [],
  rooms: [],
  tracks: [],
  subtitles: {},
  jobs: [],
  playlists: [],
  memories: [],
  dedications: [],
  favourites: {},
};

/**
 * Dual-mode repository:
 * - Verifies PostgreSQL pool if DATABASE_URL is configured (for production Docker/cloud).
 * - Uses atomic persistent JSON store in local zero-config dev mode so the app runs out of the box.
 */
export class DataStore {
  private data: PersistedShape = structuredClone(DEFAULT_STATE);
  private readonly filePath: string;
  public pgPool: Pool | null = null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.mkdirSync(config.uploadDir, { recursive: true });
    this.filePath = path.join(config.dataDir, 'togethertunes_store.json');
    this.loadLocal();
    if (config.databaseUrl) {
      this.pgPool = new Pool({ connectionString: config.databaseUrl });
    }
  }

  private loadLocal(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        this.data = { ...structuredClone(DEFAULT_STATE), ...raw };
      }
    } catch {
      this.data = structuredClone(DEFAULT_STATE);
    }
  }

  private persist(immediate = false): void {
    const flush = () => {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    };
    if (immediate) {
      flush();
      return;
    }
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(flush, 100);
  }

  // --- Users ---
  findUserByEmail(email: string): UserRecord | undefined {
    const norm = email.trim().toLowerCase();
    return this.data.users.find((u) => u.email.trim().toLowerCase() === norm);
  }

  findUserByGoogleSub(sub: string): UserRecord | undefined {
    return this.data.users.find((u) => u.googleSub === sub);
  }

  linkGoogleAccount(userId: string, googleSub: string, avatarUrl?: string): UserRecord | undefined {
    const user = this.findUserById(userId);
    if (!user) return undefined;
    user.googleSub = googleSub;
    if (!user.authProvider) user.authProvider = 'local';
    if (!user.avatarUrl && avatarUrl) user.avatarUrl = avatarUrl;
    this.persist();
    return user;
  }

  findUserById(id: string): UserRecord | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'settings' | 'bio'>): UserRecord {
    const user: UserRecord = {
      ...input,
      id: crypto.randomUUID(),
      bio: '',
      settings: {
        driftThresholdMs: 250,
        autoFadeSleep: true,
        showDiagnostics: false,
        audioQuality: 'high',
      },
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(user);
    this.persist(true); // Flush immediately so new accounts survive instant restarts
    return user;
  }

  updateUser(id: string, patch: Partial<Pick<UserRecord, 'displayName' | 'city' | 'bio' | 'avatarUrl' | 'settings'>>): UserRecord | undefined {
    const user = this.findUserById(id);
    if (!user) return undefined;
    if (patch.displayName !== undefined) user.displayName = patch.displayName;
    if (patch.city !== undefined) user.city = patch.city;
    if (patch.bio !== undefined) user.bio = patch.bio;
    if (patch.avatarUrl !== undefined) user.avatarUrl = patch.avatarUrl;
    if (patch.settings) user.settings = { ...user.settings, ...patch.settings };
    this.persist();
    return user;
  }

  sanitizeUser(u: UserRecord) {
    const { passwordHash: _, ...safe } = u;
    return safe;
  }

  // --- Rooms ---
  private generateCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[crypto.randomInt(chars.length)];
    return this.data.rooms.some((r) => r.code === code) ? this.generateCode() : code;
  }

  createRoom(name: string, createdBy: string, maxMembers = 2, isPrivate = true): RoomRecord {
    const id = crypto.randomUUID();
    const room: RoomRecord = {
      id,
      code: this.generateCode(),
      name,
      createdBy,
      maxMembers: Math.min(20, Math.max(2, maxMembers)),
      isPrivate,
      memberIds: [createdBy],
      state: syncEngine.createInitialState(id),
      createdAt: new Date().toISOString(),
    };
    this.data.rooms.push(room);
    this.persist();
    return room;
  }

  findRoomById(roomId: string): RoomRecord | undefined {
    return this.data.rooms.find((r) => r.id === roomId);
  }

  findRoomByCode(code: string): RoomRecord | undefined {
    return this.data.rooms.find((r) => r.code.toUpperCase() === code.trim().toUpperCase());
  }

  listRoomsForUser(userId: string): RoomRecord[] {
    return this.data.rooms.filter((r) => r.memberIds.includes(userId));
  }

  saveRoomState(roomId: string, state: RoomPlaybackState): void {
    const room = this.findRoomById(roomId);
    if (!room) return;
    room.state = state;
    this.persist();
  }

  addMemberToRoom(room: RoomRecord, userId: string): void {
    if (!room.memberIds.includes(userId)) {
      room.memberIds.push(userId);
      this.persist();
    }
  }

  // --- Tracks ---
  upsertTrack(track: TrackRecord): TrackRecord {
    const idx = this.data.tracks.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      this.data.tracks[idx] = { ...this.data.tracks[idx], ...track };
    } else {
      this.data.tracks.unshift(track);
    }
    this.persist();
    return track;
  }

  findTrackById(trackId: string): TrackRecord | undefined {
    return this.data.tracks.find((t) => t.id === trackId);
  }

  findTrackByHash(hash: string): TrackRecord | undefined {
    return this.data.tracks.find((t) => t.fileHash === hash);
  }

  listTracksForUser(userId: string): TrackRecord[] {
    return this.data.tracks.filter((t) => t.provider === 'upload' && t.ownerUserId === userId);
  }

  // --- Subtitles ---
  saveSubtitles(sub: TrackSubtitles): TrackSubtitles {
    this.data.subtitles[sub.trackId] = sub;
    const tr = this.findTrackById(sub.trackId);
    if (tr) {
      tr.hasSubtitles = true;
      tr.subtitleSource = sub.source;
    }
    this.persist();
    return sub;
  }

  getSubtitles(trackId: string): TrackSubtitles | undefined {
    return this.data.subtitles[trackId];
  }

  // --- Jobs ---
  createJob(type: ProcessingJob['type'], trackId: string, message?: string): ProcessingJob {
    const now = new Date().toISOString();
    const job: ProcessingJob = {
      id: crypto.randomUUID(),
      type,
      trackId,
      status: 'queued',
      progress: 0,
      message: message || 'Queued',
      createdAt: now,
      updatedAt: now,
    };
    this.data.jobs.unshift(job);
    if (this.data.jobs.length > 500) this.data.jobs.length = 500;
    this.persist();
    return job;
  }

  updateJob(id: string, patch: Partial<ProcessingJob>): ProcessingJob | undefined {
    const job = this.data.jobs.find((j) => j.id === id);
    if (!job) return undefined;
    Object.assign(job, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return job;
  }

  getJob(id: string): ProcessingJob | undefined {
    return this.data.jobs.find((j) => j.id === id);
  }

  // --- Playlists ---
  listPlaylists(userId: string, roomId?: string): PlaylistRecord[] {
    return this.data.playlists.filter(
      (p) => p.ownerId === userId || (roomId && p.roomId === roomId),
    );
  }

  createPlaylist(input: Omit<PlaylistRecord, 'id' | 'createdAt' | 'updatedAt'>): PlaylistRecord {
    const now = new Date().toISOString();
    const pl: PlaylistRecord = { ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    this.data.playlists.unshift(pl);
    this.persist();
    return pl;
  }

  findPlaylist(id: string): PlaylistRecord | undefined {
    return this.data.playlists.find((p) => p.id === id);
  }

  updatePlaylist(id: string, patch: Partial<PlaylistRecord>): PlaylistRecord | undefined {
    const pl = this.findPlaylist(id);
    if (!pl) return undefined;
    Object.assign(pl, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return pl;
  }

  deletePlaylist(id: string): boolean {
    const before = this.data.playlists.length;
    this.data.playlists = this.data.playlists.filter((p) => p.id !== id);
    if (this.data.playlists.length !== before) this.persist();
    return this.data.playlists.length !== before;
  }

  // --- Memories ---
  listMemories(userId: string, roomId?: string): MemoryRecord[] {
    return this.data.memories.filter(
      (m) => m.createdBy === userId || (roomId && m.roomId === roomId),
    );
  }

  createMemory(input: Omit<MemoryRecord, 'id' | 'createdAt'>): MemoryRecord {
    const mem: MemoryRecord = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    this.data.memories.unshift(mem);
    this.persist();
    return mem;
  }

  deleteMemory(id: string): boolean {
    const before = this.data.memories.length;
    this.data.memories = this.data.memories.filter((m) => m.id !== id);
    if (this.data.memories.length !== before) this.persist();
    return this.data.memories.length !== before;
  }

  // --- Dedications ---
  listDedications(userId: string, roomId?: string): DedicationRecord[] {
    return this.data.dedications.filter(
      (d) => d.senderId === userId || (roomId && d.roomId === roomId),
    );
  }

  createDedication(input: Omit<DedicationRecord, 'id' | 'createdAt'>): DedicationRecord {
    const ded: DedicationRecord = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    this.data.dedications.unshift(ded);
    this.persist();
    return ded;
  }

  markDedicationOpened(id: string): DedicationRecord | undefined {
    const d = this.data.dedications.find((x) => x.id === id);
    if (!d) return undefined;
    d.openedAt = new Date().toISOString();
    this.persist();
    return d;
  }

  // --- Favourites ---
  getFavourites(userId: string): NormalizedTrack[] {
    return this.data.favourites[userId] || [];
  }

  toggleFavourite(userId: string, track: NormalizedTrack): { favourited: boolean; favourites: NormalizedTrack[] } {
    const list = this.data.favourites[userId] || [];
    const exists = list.some((t) => t.id === track.id);
    const updated = exists ? list.filter((t) => t.id !== track.id) : [track, ...list];
    this.data.favourites[userId] = updated;
    this.persist();
    return { favourited: !exists, favourites: updated };
  }
}

export const store = new DataStore();
