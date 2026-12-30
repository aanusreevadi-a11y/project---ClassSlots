import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthRequest } from './src/middleware/auth.ts';
import {
  completeUserRegistration,
  createBooking,
  createClassroom,
  deleteClassroom,
  findConflictingBooking,
  getAppSetting,
  getBookingById,
  getCampusStats,
  getClassroomById,
  listBookings,
  listClassrooms,
  listTimeSlots,
  listUsers,
  setAppSettingIfUnset,
  updateBookingStatus,
  updateClassroom,
  updateUserRole,
} from './src/db/queries.ts';
import type { ClassroomStatus, RoomType, UserRole } from './src/db/schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ROOM_IMAGES = [
  '/src/assets/images/hero_campus_hall_1798612874757.jpg',
  '/src/assets/images/room_seminar_suite_1798612874820.jpg',
  '/src/assets/images/room_computer_lab_1798612873408.jpg',
  '/src/assets/images/room_auditorium_1798612875241.jpg',
  '/src/assets/images/room_design_studio_1798612875618.jpg',
  '/src/assets/images/room_physics_lab_1798612875566.jpg',
];

const roomTypeSchema = z.enum([
  'lecture_hall',
  'computer_lab',
  'seminar_room',
  'auditorium',
  'design_studio',
  'science_lab',
]);

const classroomStatusSchema = z.enum(['active', 'maintenance']);

const roleSchema = z.enum(['student', 'staff', 'admin']);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeImageUrl(url: string | undefined, roomType: RoomType): string {
  if (url) {
    const trimmed = url.trim();
    if (trimmed.startsWith('/src/assets/images/')) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') {
        return trimmed;
      }
    } catch {
      // Fall through to default asset mapping
    }
  }
  const map: Record<RoomType, string> = {
    lecture_hall: ALLOWED_ROOM_IMAGES[0],
    seminar_room: ALLOWED_ROOM_IMAGES[1],
    computer_lab: ALLOWED_ROOM_IMAGES[2],
    auditorium: ALLOWED_ROOM_IMAGES[3],
    design_studio: ALLOWED_ROOM_IMAGES[4],
    science_lab: ALLOWED_ROOM_IMAGES[5],
  };
  return map[roomType];
}

function parsePositiveInt(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

const createBookingSchema = z.object({
  classroomId: z.number().int().positive(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120),
  purpose: z.string().trim().min(5, 'Please provide a brief purpose.').max(500),
  bookingDate: z.string().regex(dateRegex, 'Date must be formatted as YYYY-MM-DD.'),
  startTime: z.string().regex(timeRegex, 'Start time must be formatted as HH:MM.'),
  endTime: z.string().regex(timeRegex, 'End time must be formatted as HH:MM.'),
  attendees: z.number().int().min(1).max(1000),
  autoApprove: z.boolean().optional(),
});

const reviewBookingSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
});

const adminPasscodeSetupSchema = z.object({
  passcode: z.string().min(6, 'Passcode must be at least 6 characters.').max(128),
});

const registerProfileSchema = z.object({
  role: z.enum(['student', 'staff']),
  name: z.string().trim().min(2, 'Please enter your full name.').max(100),
  department: z.string().trim().min(2, 'Please select or enter your department.').max(80),
  identifier: z
    .string()
    .trim()
    .min(3, 'Please enter a valid Register Number or Staff ID.')
    .max(40),
});

const adminAcceptSchema = z.object({
  passcode: z.string().min(1, 'Please enter the admin passcode.').max(128),
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
});

const ADMIN_PASSCODE_KEY = 'admin_approval_passcode_hash';
const failedAdminAttempts = new Map<string, { count: number; resetAt: number }>();

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(passcode, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function verifyEnvPasscode(passcode: string, envPasscode: string): boolean {
  const a = Buffer.from(crypto.createHash('sha256').update(passcode).digest());
  const b = Buffer.from(crypto.createHash('sha256').update(envPasscode).digest());
  return crypto.timingSafeEqual(a, b);
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = failedAdminAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < 5;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedAdminAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAdminAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  failedAdminAttempts.delete(key);
}

const createClassroomSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(3).max(100),
  building: z.string().trim().min(2).max(80),
  floor: z.number().int().min(0).max(30),
  capacity: z.number().int().min(4).max(1000),
  roomType: roomTypeSchema,
  equipment: z.string().trim().max(300).default(''),
  status: classroomStatusSchema.default('active'),
  imageUrl: z.string().trim().max(400).optional(),
  description: z.string().trim().max(500).default(''),
});

const updateClassroomSchema = z.object({
  code: z.string().trim().min(2).max(20).optional(),
  name: z.string().trim().min(3).max(100).optional(),
  building: z.string().trim().min(2).max(80).optional(),
  floor: z.number().int().min(0).max(30).optional(),
  capacity: z.number().int().min(4).max(1000).optional(),
  roomType: roomTypeSchema.optional(),
  equipment: z.string().trim().max(300).optional(),
  status: classroomStatusSchema.optional(),
  description: z.string().trim().max(500).optional(),
});

const updateRoleSchema = z.object({
  role: roleSchema,
  department: z.string().trim().min(1).max(80).optional(),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Public read-only campus directory and schedule endpoints
  app.get('/api/classrooms', async (req: Request, res: Response) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const building = typeof req.query.building === 'string' ? req.query.building : undefined;
      const roomType = typeof req.query.roomType === 'string' ? req.query.roomType : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const equipment = typeof req.query.equipment === 'string' ? req.query.equipment : undefined;
      const minCapacityRaw = Number(req.query.minCapacity);
      const minCapacity = Number.isFinite(minCapacityRaw) && minCapacityRaw > 0 ? Math.floor(minCapacityRaw) : undefined;

      const rows = await listClassrooms({ search, building, roomType, minCapacity, status, equipment });
      res.json({ classrooms: rows });
    } catch (error) {
      console.error('GET /api/classrooms failed:', error);
      res.status(500).json({ error: 'Unable to load classrooms right now.' });
    }
  });

  app.get('/api/time-slots', async (_req: Request, res: Response) => {
    try {
      const rows = await listTimeSlots();
      res.json({ timeSlots: rows });
    } catch (error) {
      console.error('GET /api/time-slots failed:', error);
      res.status(500).json({ error: 'Unable to load time slots right now.' });
    }
  });

  app.get('/api/stats', async (req: Request, res: Response) => {
    try {
      const dateParam = typeof req.query.date === 'string' && dateRegex.test(req.query.date)
        ? req.query.date
        : getTodayIso();
      const stats = await getCampusStats(dateParam);
      res.json({ stats });
    } catch (error) {
      console.error('GET /api/stats failed:', error);
      res.status(500).json({ error: 'Unable to load campus metrics right now.' });
    }
  });

  app.get('/api/availability', async (req: Request, res: Response) => {
    try {
      const date = typeof req.query.date === 'string' && dateRegex.test(req.query.date) ? req.query.date : undefined;
      const startDate = typeof req.query.startDate === 'string' && dateRegex.test(req.query.startDate) ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' && dateRegex.test(req.query.endDate) ? req.query.endDate : undefined;
      const classroomId = req.query.classroomId ? parsePositiveInt(req.query.classroomId) ?? undefined : undefined;

      const rows = await listBookings({
        date,
        startDate,
        endDate,
        classroomId,
        includePublicOnly: true,
      });

      // Omit personal email addresses from public schedule feed
      const sanitized = rows.map((b) => ({
        ...b,
        requestedByEmail: '',
        reviewerEmail: null,
      }));
      res.json({ bookings: sanitized });
    } catch (error) {
      console.error('GET /api/availability failed:', error);
      res.status(500).json({ error: 'Unable to load availability schedule.' });
    }
  });

  // Authenticated profile endpoint
  app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    res.json({ user: req.appUser });
  });

  // Complete or update Student/Faculty registration details (never allows self-elevation to admin)
  app.post('/api/me/register', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = registerProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
      return;
    }

    try {
      const current = req.appUser!;
      const nextRole: UserRole = current.role === 'admin' ? 'admin' : parsed.data.role;
      const updated = await completeUserRegistration(current.id, {
        name: parsed.data.name,
        role: nextRole,
        department: parsed.data.department,
        identifier: parsed.data.identifier,
      });
      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      console.error('POST /api/me/register failed:', error);
      res.status(500).json({ error: 'Unable to save registration details.' });
    }
  });

  // Authenticated bookings listing (RBAC enforced server-side)
  app.get('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.appUser!;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const date = typeof req.query.date === 'string' && dateRegex.test(req.query.date) ? req.query.date : undefined;
      const startDate = typeof req.query.startDate === 'string' && dateRegex.test(req.query.startDate) ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' && dateRegex.test(req.query.endDate) ? req.query.endDate : undefined;
      const classroomId = req.query.classroomId ? parsePositiveInt(req.query.classroomId) ?? undefined : undefined;
      const mineOnly = req.query.mine === 'true';

      if (user.role !== 'admin' && mineOnly) {
        const rows = await listBookings({
          date,
          startDate,
          endDate,
          classroomId,
          status,
          userId: user.id,
        });
        res.json({ bookings: rows });
        return;
      }

      if (user.role === 'student') {
        const rows = await listBookings({
          date,
          startDate,
          endDate,
          classroomId,
          status,
          userId: user.id,
        });
        res.json({ bookings: rows });
        return;
      }

      const rows = await listBookings({
        date,
        startDate,
        endDate,
        classroomId,
        status,
      });
      res.json({ bookings: rows });
    } catch (error) {
      console.error('GET /api/bookings failed:', error);
      res.status(500).json({ error: 'Unable to load bookings right now.' });
    }
  });

  // Create booking request (Student submits pending; Staff/Admin may auto-approve)
  app.post('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking details.' });
      return;
    }

    const input = parsed.data;
    if (input.startTime >= input.endTime) {
      res.status(400).json({ error: 'End time must be later than start time.' });
      return;
    }

    try {
      const room = await getClassroomById(input.classroomId);
      if (!room) {
        res.status(404).json({ error: 'Selected classroom was not found.' });
        return;
      }
      if (room.status !== 'active') {
        res.status(409).json({ error: `${room.code} is currently under maintenance and cannot be booked.` });
        return;
      }
      if (input.attendees > room.capacity) {
        res.status(400).json({ error: `Expected attendees (${input.attendees}) exceeds room capacity (${room.capacity}).` });
        return;
      }

      const conflict = await findConflictingBooking(
        input.classroomId,
        input.bookingDate,
        input.startTime,
        input.endTime,
      );
      if (conflict) {
        res.status(409).json({
          error: `Time conflict: "${conflict.title}" is already booked from ${conflict.startTime} to ${conflict.endTime}.`,
        });
        return;
      }

      const user = req.appUser!;
      // Students and Staff submit pending requests; Admin may directly confirm as 'booked'.
      const directBook = user.role === 'admin' && Boolean(input.autoApprove);

      const created = await createBooking({
        classroomId: input.classroomId,
        userId: user.id,
        requestedByName: user.name,
        requestedByEmail: user.email,
        requestedByRole: user.role,
        requestedByIdentifier: user.identifier || (user.role === 'admin' ? 'ADM-001' : ''),
        requestedByDepartment: user.department || 'General Studies',
        title: input.title,
        purpose: input.purpose,
        bookingDate: input.bookingDate,
        startTime: input.startTime,
        endTime: input.endTime,
        attendees: input.attendees,
        status: directBook ? 'booked' : 'pending',
        reviewerName: directBook ? user.name : null,
        reviewerEmail: directBook ? user.email : null,
        reviewNote: directBook ? 'Booked directly by administrator.' : null,
        reviewedAt: directBook ? new Date() : null,
      });

      res.status(201).json({ booking: created });
    } catch (error) {
      console.error('POST /api/bookings failed:', error);
      res.status(500).json({ error: 'Unable to submit booking request.' });
    }
  });

  // Cancel booking (owner or staff/admin)
  app.patch('/api/bookings/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid booking identifier.' });
      return;
    }

    try {
      const existing = await getBookingById(id);
      if (!existing) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      const user = req.appUser!;
      const isOwner = existing.userId === user.id || existing.requestedByEmail === user.email;
      const isPrivileged = user.role === 'staff' || user.role === 'admin';
      if (!isOwner && !isPrivileged) {
        res.status(403).json({ error: 'You can only cancel your own booking requests.' });
        return;
      }
      if (existing.status === 'cancelled' || existing.status === 'rejected') {
        res.status(409).json({ error: 'This booking can no longer be cancelled.' });
        return;
      }

      const updated = await updateBookingStatus(id, 'cancelled', {
        name: user.name,
        email: user.email,
        note: isOwner ? 'Cancelled by requester.' : 'Cancelled by campus staff.',
      });
      res.json({ booking: updated });
    } catch (error) {
      console.error('PATCH /api/bookings/:id/cancel failed:', error);
      res.status(500).json({ error: 'Unable to cancel booking.' });
    }
  });

  // Approve or reject booking (Admin only)
  app.patch(
    '/api/bookings/:id/review',
    requireAuth,
    requireRoles(['admin']),
    async (req: AuthRequest, res: Response) => {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid booking identifier.' });
        return;
      }

      const parsed = reviewBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please specify approve or reject.' });
        return;
      }

      try {
        const existing = await getBookingById(id);
        if (!existing) {
          res.status(404).json({ error: 'Booking request not found.' });
          return;
        }

        if (parsed.data.action === 'approve') {
          const conflict = await findConflictingBooking(
            existing.classroomId,
            existing.bookingDate,
            existing.startTime,
            existing.endTime,
            existing.id,
          );
          if (conflict) {
            res.status(409).json({
              error: `Cannot approve: conflicts with "${conflict.title}" (${conflict.startTime}–${conflict.endTime}).`,
            });
            return;
          }
        }

        const user = req.appUser!;
        const updated = await updateBookingStatus(
          id,
          parsed.data.action === 'approve' ? 'approved' : 'rejected',
          {
            name: user.name,
            email: user.email,
            note: parsed.data.note,
          },
        );
        res.json({ booking: updated });
      } catch (error) {
        console.error('PATCH /api/bookings/:id/review failed:', error);
        res.status(500).json({ error: 'Unable to update booking status.' });
      }
    },
  );

  // Admin approval passcode security status (never returns secret/hash)
  app.get('/api/admin-security/status', requireAuth, async (_req: AuthRequest, res: Response) => {
    try {
      const envPasscode = (process.env['ADMIN_APPROVAL_PASSCODE'] ?? '').trim();
      if (envPasscode.length > 0) {
        res.json({ passcodeConfigured: true, envOverride: true });
        return;
      }
      const storedHash = await getAppSetting(ADMIN_PASSCODE_KEY);
      res.json({ passcodeConfigured: Boolean(storedHash), envOverride: false });
    } catch (error) {
      console.error('GET /api/admin-security/status failed:', error);
      res.status(500).json({ error: 'Unable to check admin verification status.' });
    }
  });

  // One-time first-run admin passcode setup (locks automatically once claimed or env var is set)
  app.post('/api/admin-security/setup', requireAuth, async (req: AuthRequest, res: Response) => {
    const envPasscode = (process.env['ADMIN_APPROVAL_PASSCODE'] ?? '').trim();
    if (envPasscode.length > 0) {
      res.status(409).json({ error: 'Admin passcode is already managed via server configuration.' });
      return;
    }

    const parsed = adminPasscodeSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid passcode.' });
      return;
    }

    try {
      const existing = await getAppSetting(ADMIN_PASSCODE_KEY);
      if (existing) {
        res.status(409).json({ error: 'Admin passcode has already been set.' });
        return;
      }
      const hashed = hashPasscode(parsed.data.passcode);
      const inserted = await setAppSettingIfUnset(ADMIN_PASSCODE_KEY, hashed);
      if (!inserted) {
        res.status(409).json({ error: 'Admin passcode has already been set.' });
        return;
      }
      res.status(201).json({ passcodeConfigured: true });
    } catch (error) {
      console.error('POST /api/admin-security/setup failed:', error);
      res.status(500).json({ error: 'Unable to save admin passcode.' });
    }
  });

  // Secure "Accept by Admin" action verified by server-side passcode hash or env secret
  app.post('/api/bookings/:id/admin-accept', requireAuth, async (req: AuthRequest, res: Response) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid booking identifier.' });
      return;
    }

    const parsed = adminAcceptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification request.' });
      return;
    }

    const rateKey = `${req.appUser!.uid}:${req.ip ?? 'unknown'}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many incorrect passcode attempts. Please wait 15 minutes.' });
      return;
    }

    try {
      const envPasscode = (process.env['ADMIN_APPROVAL_PASSCODE'] ?? '').trim();
      let valid = false;

      if (envPasscode.length > 0) {
        valid = verifyEnvPasscode(parsed.data.passcode, envPasscode);
      } else {
        const storedHash = await getAppSetting(ADMIN_PASSCODE_KEY);
        if (!storedHash) {
          res.status(412).json({ error: 'Admin passcode has not been set up yet.' });
          return;
        }
        valid = verifyPasscodeHash(parsed.data.passcode, storedHash);
      }

      if (!valid) {
        recordFailedAttempt(rateKey);
        res.status(403).json({ error: 'Incorrect admin passcode. Access denied.' });
        return;
      }

      clearFailedAttempts(rateKey);

      const existing = await getBookingById(id);
      if (!existing) {
        res.status(404).json({ error: 'Booking request not found.' });
        return;
      }
      if (existing.status !== 'pending') {
        res.status(409).json({ error: 'Only pending booking requests can be reviewed.' });
        return;
      }

      if (parsed.data.action === 'approve') {
        const conflict = await findConflictingBooking(
          existing.classroomId,
          existing.bookingDate,
          existing.startTime,
          existing.endTime,
          existing.id,
        );
        if (conflict) {
          res.status(409).json({
            error: `Cannot approve: conflicts with "${conflict.title}" (${conflict.startTime}–${conflict.endTime}).`,
          });
          return;
        }
      }

      const updated = await updateBookingStatus(
        id,
        parsed.data.action === 'approve' ? 'approved' : 'rejected',
        {
          name: 'Admin (Passcode Verified)',
          email: req.appUser!.email,
          note:
            parsed.data.note?.trim() ||
            (parsed.data.action === 'approve'
              ? 'Accepted and verified by Admin.'
              : 'Rejected by Admin.'),
        },
      );
      res.json({ booking: updated });
    } catch (error) {
      console.error('POST /api/bookings/:id/admin-accept failed:', error);
      res.status(500).json({ error: 'Unable to verify admin approval right now.' });
    }
  });

  // Admin: classroom CRUD
  app.post(
    '/api/classrooms',
    requireAuth,
    requireRoles(['admin']),
    async (req: AuthRequest, res: Response) => {
      const parsed = createClassroomSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid classroom data.' });
        return;
      }
      try {
        const d = parsed.data;
        const created = await createClassroom({
          code: d.code,
          name: d.name,
          building: d.building,
          floor: d.floor,
          capacity: d.capacity,
          roomType: d.roomType as RoomType,
          equipment: d.equipment,
          status: d.status as ClassroomStatus,
          imageUrl: sanitizeImageUrl(d.imageUrl, d.roomType as RoomType),
          description: d.description,
        });
        res.status(201).json({ classroom: created });
      } catch (error) {
        console.error('POST /api/classrooms failed:', error);
        res.status(500).json({ error: 'Unable to add classroom. Ensure the room code is unique.' });
      }
    },
  );

  app.patch(
    '/api/classrooms/:id',
    requireAuth,
    requireRoles(['admin']),
    async (req: AuthRequest, res: Response) => {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid classroom identifier.' });
        return;
      }
      const parsed = updateClassroomSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid classroom update.' });
        return;
      }
      try {
        const updated = await updateClassroom(id, parsed.data as Partial<{
          code: string;
          name: string;
          building: string;
          floor: number;
          capacity: number;
          roomType: RoomType;
          equipment: string;
          status: ClassroomStatus;
          description: string;
        }>);
        if (!updated) {
          res.status(404).json({ error: 'Classroom not found.' });
          return;
        }
        res.json({ classroom: updated });
      } catch (error) {
        console.error('PATCH /api/classrooms/:id failed:', error);
        res.status(500).json({ error: 'Unable to update classroom.' });
      }
    },
  );

  app.delete(
    '/api/classrooms/:id',
    requireAuth,
    requireRoles(['admin']),
    async (req: AuthRequest, res: Response) => {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid classroom identifier.' });
        return;
      }
      try {
        const deleted = await deleteClassroom(id);
        if (!deleted) {
          res.status(404).json({ error: 'Classroom not found.' });
          return;
        }
        res.json({ deletedId: deleted.id });
      } catch (error) {
        console.error('DELETE /api/classrooms/:id failed:', error);
        res.status(500).json({ error: 'Unable to remove classroom.' });
      }
    },
  );

  // Admin: user role management
  app.get(
    '/api/users',
    requireAuth,
    requireRoles(['admin']),
    async (_req: AuthRequest, res: Response) => {
      try {
        const rows = await listUsers();
        res.json({ users: rows });
      } catch (error) {
        console.error('GET /api/users failed:', error);
        res.status(500).json({ error: 'Unable to load users right now.' });
      }
    },
  );

  app.patch(
    '/api/users/:id/role',
    requireAuth,
    requireRoles(['admin']),
    async (req: AuthRequest, res: Response) => {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid user identifier.' });
        return;
      }
      const parsed = updateRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role or department value.' });
        return;
      }
      if (req.appUser!.id === id && parsed.data.role !== 'admin') {
        res.status(409).json({ error: 'You cannot remove admin access from your own account.' });
        return;
      }
      try {
        const updated = await updateUserRole(id, parsed.data.role as UserRole, parsed.data.department);
        if (!updated) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }
        res.json({ user: updated });
      } catch (error) {
        console.error('PATCH /api/users/:id/role failed:', error);
        res.status(500).json({ error: 'Unable to update user role.' });
      }
    },
  );

  // Vite dev middleware vs static production serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClassSlot server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassSlot server:', err);
  process.exit(1);
});
