import { Router } from 'express';
import { store } from '../db/store.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { dedicationSchema, memorySchema, playlistSchema } from '../middleware/validation.js';

export const socialRouter = Router();
socialRouter.use(requireAuth);

// --- Playlists ---
socialRouter.get('/playlists', (req: AuthRequest, res) => {
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
  res.json({ playlists: store.listPlaylists(req.user!.id, roomId) });
});

socialRouter.post('/playlists', (req: AuthRequest, res) => {
  const parsed = playlistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid playlist' });
    return;
  }
  const pl = store.createPlaylist({
    ...parsed.data,
    ownerId: req.user!.id,
    tracks: Array.isArray(req.body.tracks) ? req.body.tracks : [],
  });
  res.status(201).json({ playlist: pl });
});

socialRouter.post('/playlists/:id/tracks', (req: AuthRequest, res) => {
  const pl = store.findPlaylist(String(req.params.id));
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  const track = req.body.track;
  if (!track?.id) {
    res.status(400).json({ error: 'Valid track is required' });
    return;
  }
  const exists = pl.tracks.some((t) => t.id === track.id);
  const tracks = exists ? pl.tracks : [...pl.tracks, { ...track, addedByName: req.user!.displayName }];
  const updated = store.updatePlaylist(pl.id, { tracks });
  res.json({ playlist: updated });
});

socialRouter.delete('/playlists/:id/tracks/:trackId', (req: AuthRequest, res) => {
  const pl = store.findPlaylist(String(req.params.id));
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  const tid = decodeURIComponent(String(req.params.trackId));
  const updated = store.updatePlaylist(pl.id, { tracks: pl.tracks.filter((t) => t.id !== tid) });
  res.json({ playlist: updated });
});

socialRouter.delete('/playlists/:id', (req: AuthRequest, res) => {
  const ok = store.deletePlaylist(String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  res.json({ deleted: true });
});

// --- Memories (Polaroid Journal) ---
socialRouter.get('/memories', (req: AuthRequest, res) => {
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
  res.json({ memories: store.listMemories(req.user!.id, roomId) });
});

socialRouter.post('/memories', (req: AuthRequest, res) => {
  const parsed = memorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid memory details' });
    return;
  }
  const mem = store.createMemory({
    title: parsed.data.title,
    note: parsed.data.note,
    memoryDate: parsed.data.memoryDate,
    occasion: parsed.data.occasion,
    photoUrl: parsed.data.photoUrl || undefined,
    roomId: parsed.data.roomId,
    track: parsed.data.track as any,
    createdBy: req.user!.id,
    createdByName: req.user!.displayName,
  });
  res.status(201).json({ memory: mem });
});

socialRouter.delete('/memories/:id', (req: AuthRequest, res) => {
  const ok = store.deleteMemory(String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Memory not found' });
    return;
  }
  res.json({ deleted: true });
});

// --- Dedications (Wax-sealed Envelope) ---
socialRouter.get('/dedications', (req: AuthRequest, res) => {
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
  res.json({ dedications: store.listDedications(req.user!.id, roomId) });
});

socialRouter.post('/dedications', (req: AuthRequest, res) => {
  const parsed = dedicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid dedication' });
    return;
  }
  const ded = store.createDedication({
    roomId: parsed.data.roomId,
    senderId: req.user!.id,
    senderName: req.user!.displayName,
    recipientName: parsed.data.recipientName,
    message: parsed.data.message,
    sealColor: parsed.data.sealColor,
    track: parsed.data.track as any,
  });
  // Emit real-time notification via app-attached io if roomId is set
  const io = req.app.get('io');
  if (io && ded.roomId) {
    io.to(`room:${ded.roomId}`).emit('DEDICATION_RECEIVED', ded);
  }
  res.status(201).json({ dedication: ded });
});

socialRouter.post('/dedications/:id/open', (req: AuthRequest, res) => {
  const ded = store.markDedicationOpened(String(req.params.id));
  if (!ded) {
    res.status(404).json({ error: 'Dedication not found' });
    return;
  }
  res.json({ dedication: ded });
});

// --- Favourites ---
socialRouter.get('/favourites', (req: AuthRequest, res) => {
  res.json({ favourites: store.getFavourites(req.user!.id) });
});

socialRouter.post('/favourites/toggle', (req: AuthRequest, res) => {
  const track = req.body.track;
  if (!track?.id) {
    res.status(400).json({ error: 'Track is required' });
    return;
  }
  const result = store.toggleFavourite(req.user!.id, track);
  res.json(result);
});

// --- Profile & Stats ---
socialRouter.put('/profile', (req: AuthRequest, res) => {
  const { displayName, city, bio, avatarUrl, settings } = req.body || {};
  const updated = store.updateUser(req.user!.id, {
    displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 60) : undefined,
    city: typeof city === 'string' ? city.trim().slice(0, 80) : undefined,
    bio: typeof bio === 'string' ? bio.slice(0, 280) : undefined,
    avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : undefined,
    settings: settings && typeof settings === 'object' ? settings : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: store.sanitizeUser(updated) });
});

socialRouter.get('/stats', (req: AuthRequest, res) => {
  const rooms = store.listRoomsForUser(req.user!.id);
  const historyCount = rooms.reduce((acc, r) => acc + r.state.history.length, 0);
  res.json({
    stats: {
      roomsCount: rooms.length,
      favouritesCount: store.getFavourites(req.user!.id).length,
      playlistsCount: store.listPlaylists(req.user!.id).length,
      memoriesCount: store.listMemories(req.user!.id).length,
      dedicationsCount: store.listDedications(req.user!.id).length,
      songsHeardCount: historyCount,
      uploadsCount: store.listTracksForUser(req.user!.id).length,
    },
  });
});
