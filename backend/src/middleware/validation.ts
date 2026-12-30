import { z } from 'zod';

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  displayName: z.string().trim().min(1, 'Please enter your name').max(60),
  city: z.string().trim().max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(80),
  maxMembers: z.number().int().min(2).max(20).optional().default(2),
  isPrivate: z.boolean().optional().default(true),
});

export const joinRoomSchema = z.object({
  code: z.string().trim().min(4).max(12),
});

export const subtitleEditSchema = z.object({
  language: z.string().min(1).max(12).optional().default('en'),
  segments: z.array(z.object({
    id: z.string(),
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    text: z.string().max(400),
  })).max(2000),
});

export const playlistSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(300).optional().default(''),
  occasion: z.string().max(40).optional().default('everyday'),
  coverTone: z.enum(['teal', 'coral', 'purple', 'sage', 'ochre']).optional().default('teal'),
  roomId: z.string().optional(),
});

export const memorySchema = z.object({
  title: z.string().trim().min(1).max(100),
  note: z.string().trim().min(1).max(800),
  memoryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occasion: z.string().max(40).optional().default('moment'),
  photoUrl: z.string().url().optional().or(z.literal('')),
  roomId: z.string().optional(),
  track: z.record(z.any()).optional(),
});

export const dedicationSchema = z.object({
  roomId: z.string().optional(),
  recipientName: z.string().trim().min(1).max(60),
  message: z.string().trim().min(1).max(600),
  sealColor: z.enum(['teal', 'coral', 'purple', 'ochre']).optional().default('teal'),
  track: z.record(z.any()),
});
