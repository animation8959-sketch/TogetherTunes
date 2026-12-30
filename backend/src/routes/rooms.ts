import { Router } from 'express';
import { store } from '../db/store.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { createRoomSchema, joinRoomSchema } from '../middleware/validation.js';
import { syncEngine } from '../music-engine/synchronization/SyncEngine.js';

export const roomsRouter = Router();
roomsRouter.use(requireAuth);

roomsRouter.get('/', (req: AuthRequest, res) => {
  const rooms = store.listRoomsForUser(req.user!.id).map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    isPrivate: r.isPrivate,
    maxMembers: r.maxMembers,
    memberCount: r.memberIds.length,
    currentTrack: r.state.currentTrack,
    status: r.state.status,
    createdAt: r.createdAt,
  }));
  res.json({ rooms });
});

roomsRouter.post('/', (req: AuthRequest, res) => {
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid room details' });
    return;
  }
  const room = store.createRoom(
    parsed.data.name,
    req.user!.id,
    parsed.data.maxMembers,
    parsed.data.isPrivate,
  );
  res.status(201).json({
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      isPrivate: room.isPrivate,
      maxMembers: room.maxMembers,
      memberCount: room.memberIds.length,
      createdAt: room.createdAt,
    },
    state: room.state,
  });
});

roomsRouter.post('/join', (req: AuthRequest, res) => {
  const parsed = joinRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid room invitation code' });
    return;
  }
  const room = store.findRoomByCode(parsed.data.code);
  if (!room) {
    res.status(404).json({ error: 'Room code not found' });
    return;
  }
  const isMember = room.memberIds.includes(req.user!.id);
  if (!isMember && room.memberIds.length >= room.maxMembers) {
    res.status(403).json({ error: `This private room is full (${room.maxMembers}/${room.maxMembers})` });
    return;
  }
  store.addMemberToRoom(room, req.user!.id);
  const currentPos = syncEngine.computePositionMs(room.state);
  res.json({
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      isPrivate: room.isPrivate,
      maxMembers: room.maxMembers,
      memberCount: room.memberIds.length,
    },
    state: { ...room.state, positionMs: currentPos, serverTimestampMs: Date.now() },
  });
});

roomsRouter.get('/:roomId', (req: AuthRequest, res) => {
  const room = store.findRoomById(String(req.params.roomId));
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  if (!room.memberIds.includes(req.user!.id)) {
    res.status(403).json({ error: 'You do not have access to this private room' });
    return;
  }
  const members = room.memberIds
    .map((id) => store.findUserById(id))
    .filter(Boolean)
    .map((u) => ({ id: u!.id, displayName: u!.displayName, city: u!.city, avatarUrl: u!.avatarUrl }));

  res.json({
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      isPrivate: room.isPrivate,
      maxMembers: room.maxMembers,
      members,
    },
    state: {
      ...room.state,
      positionMs: syncEngine.computePositionMs(room.state),
      serverTimestampMs: Date.now(),
    },
  });
});
