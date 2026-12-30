import assert from 'node:assert/strict';
import test from 'node:test';
import { NormalizedTrack } from '../../shared/types/index.js';
import { exportSubtitlesToSrt, exportSubtitlesToVtt, parseLrc } from '../src/music-engine/metadata/LyricsService.js';
import { SyncEngine } from '../src/music-engine/synchronization/SyncEngine.js';

const sampleTrack: NormalizedTrack = {
  id: 'audius:101',
  provider: 'audius',
  providerId: '101',
  title: 'Night Drive',
  artist: 'Aira & Rk',
  durationMs: 180_000,
  playbackType: 'stream',
  playbackUrl: 'https://example.com/stream.mp3',
  hasSubtitles: false,
  hasWaveform: false,
  isAuthorized: true,
};

const partnerA = { userId: 'u1', displayName: 'Rk' };
const partnerB = { userId: 'u2', displayName: 'Aira' };

test('Partner A plays -> Partner B sees scheduled timestamped playback', () => {
  const engine = new SyncEngine();
  const s0 = engine.createInitialState('room-1');
  const t0 = 1_700_000_000_000;
  const r = engine.applyCommand(s0, {
    roomId: 'room-1',
    type: 'PLAY',
    track: sampleTrack,
    positionMs: 5000,
    clientTimestampMs: t0,
  }, partnerA, t0);

  assert.equal(r.changed, true);
  assert.equal(r.state.version, 1);
  assert.equal(r.state.status, 'playing');
  assert.equal(r.state.currentTrack?.id, sampleTrack.id);
  // 2 seconds after scheduled start, position should be ~7000ms
  const projected = engine.computePositionMs(r.state, (r.state.scheduledStartAtMs || t0) + 2000);
  assert.equal(projected, 7000);
});

test('Equal controls: Partner B pauses, Partner A resumes without losing position', () => {
  const engine = new SyncEngine();
  const s0 = engine.createInitialState('room-1');
  const t0 = 1_700_000_000_000;
  const played = engine.applyCommand(s0, {
    roomId: 'room-1', type: 'PLAY', track: sampleTrack, clientTimestampMs: t0,
  }, partnerA, t0).state;

  const pauseAt = (played.scheduledStartAtMs || t0) + 12_500;
  const paused = engine.applyCommand(played, {
    roomId: 'room-1', type: 'PAUSE', clientTimestampMs: pauseAt,
  }, partnerB, pauseAt).state;

  assert.equal(paused.status, 'paused');
  assert.equal(paused.positionMs, 12_500);

  const resumed = engine.applyCommand(paused, {
    roomId: 'room-1', type: 'RESUME', clientTimestampMs: pauseAt + 5000,
  }, partnerA, pauseAt + 5000).state;

  assert.equal(resumed.status, 'playing');
  assert.equal(resumed.positionMs, 12_500);
  assert.equal(resumed.version, 3);
});

test('Queue add, reorder, remove, and NEXT preserve addedBy', () => {
  const engine = new SyncEngine();
  const s0 = engine.createInitialState('room-1');
  const t0 = 1_700_000_000_000;
  const s1 = engine.applyCommand(s0, {
    roomId: 'room-1', type: 'QUEUE_ADD', track: { ...sampleTrack, id: 't1', title: 'One' }, clientTimestampMs: t0,
  }, partnerA, t0).state;
  const s2 = engine.applyCommand(s1, {
    roomId: 'room-1', type: 'QUEUE_ADD', track: { ...sampleTrack, id: 't2', title: 'Two' }, clientTimestampMs: t0 + 1,
  }, partnerB, t0 + 1).state;

  assert.equal(s2.queue.length, 2);
  assert.equal(s2.queue[0].addedByName, 'Rk');
  assert.equal(s2.queue[1].addedByName, 'Aira');

  const reordered = engine.applyCommand(s2, {
    roomId: 'room-1',
    type: 'QUEUE_REORDER',
    orderedIds: [s2.queue[1].queueItemId, s2.queue[0].queueItemId],
    clientTimestampMs: t0 + 2,
  }, partnerA, t0 + 2).state;

  assert.equal(reordered.queue[0].id, 't2');

  const nextState = engine.applyCommand(reordered, {
    roomId: 'room-1', type: 'NEXT', clientTimestampMs: t0 + 3,
  }, partnerB, t0 + 3).state;
  assert.equal(nextState.currentTrack?.id, 't2');
  assert.equal(nextState.queue.length, 1);
});

test('Control-lock blocks accidental playback changes until unlocked', () => {
  const engine = new SyncEngine();
  const s0 = engine.createInitialState('room-1');
  const locked = engine.applyCommand(s0, {
    roomId: 'room-1', type: 'CONTROL_LOCK_CHANGED', controlLocked: true, clientTimestampMs: 100,
  }, partnerA, 100).state;

  assert.throws(() => {
    engine.applyCommand(locked, {
      roomId: 'room-1', type: 'PLAY', track: sampleTrack, clientTimestampMs: 200,
    }, partnerB, 200);
  }, /locked/i);

  const unlocked = engine.applyCommand(locked, {
    roomId: 'room-1', type: 'CONTROL_LOCK_CHANGED', controlLocked: false, clientTimestampMs: 300,
  }, partnerB, 300).state;
  assert.equal(unlocked.controlLocked, false);
});

test('Sleep timer pauses playback cleanly when expired', () => {
  const engine = new SyncEngine();
  const t0 = 1_700_000_000_000;
  let state = engine.applyCommand(engine.createInitialState('r1'), {
    roomId: 'r1', type: 'PLAY', track: sampleTrack, clientTimestampMs: t0,
  }, partnerA, t0).state;
  state = engine.applyCommand(state, {
    roomId: 'r1', type: 'SLEEP_TIMER_UPDATED', sleepMinutes: 15, clientTimestampMs: t0,
  }, partnerB, t0).state;

  const early = engine.checkSleepTimer(state, t0 + 60_000);
  assert.equal(early.changed, false);

  const expired = engine.checkSleepTimer(state, t0 + 16 * 60_000);
  assert.equal(expired.changed, true);
  assert.equal(expired.state.status, 'paused');
  assert.equal(expired.state.sleepTimerEndsAtMs, null);
});

test('LRC parser produces sorted timestamped segments', () => {
  const segs = parseLrc('[00:10.50]First line\n[00:15.00]Second line\n[00:05.00]Intro line');
  assert.equal(segs.length, 3);
  assert.equal(segs[0].text, 'Intro line');
  assert.equal(segs[0].startMs, 5000);
  assert.equal(segs[0].endMs, 10500);
});

test('Subtitle exporters produce valid SRT and WebVTT output', () => {
  const segs = [{ id: '1', startMs: 1250, endMs: 4500, text: 'Together across the miles' }];
  const srt = exportSubtitlesToSrt(segs);
  const vtt = exportSubtitlesToVtt(segs, 'Auto-generated');
  assert.match(srt, /00:00:01,250 --> 00:00:04,500/);
  assert.match(vtt, /^WEBVTT\nNOTE Auto-generated/);
  assert.match(vtt, /00:00:01\.250 --> 00:00:04\.500/);
});
