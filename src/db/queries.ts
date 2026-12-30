import { and, asc, desc, eq, gte, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  bookings,
  classrooms,
  timeSlots,
  users,
  type BookingStatus,
  type ClassroomStatus,
  type RoomType,
  type UserRole,
} from './schema.ts';

const INITIAL_ADMIN_EMAIL = (process.env['INITIAL_ADMIN_EMAIL'] ?? 'aanusreevadi@gmail.com')
  .trim()
  .toLowerCase();

function wrapDbError(context: string, error: unknown): Error {
  console.error(`Database error (${context}):`, error);
  return new Error('A database error occurred. Please try again later.', { cause: error });
}

export async function getOrCreateUser(uid: string, email: string, name: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const isInitialAdmin = normalizedEmail === INITIAL_ADMIN_EMAIL;
  const defaultRole: UserRole = isInitialAdmin ? 'admin' : 'student';
  const defaultDepartment = isInitialAdmin ? 'Administration' : 'General Studies';

  try {
    // Only create defaults on first sign-in; never overwrite user-edited name/role/department on returning logins.
    const existing = await db.select().from(users).where(eq(users.uid, uid));
    if (existing[0]) {
      if (existing[0].email !== normalizedEmail) {
        const updated = await db
          .update(users)
          .set({ email: normalizedEmail })
          .where(eq(users.id, existing[0].id))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        name: name.trim() || normalizedEmail.split('@')[0] || 'Campus User',
        role: defaultRole,
        department: defaultDepartment,
        identifier: isInitialAdmin ? 'ADM-001' : '',
        profileCompleted: isInitialAdmin,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();

    return result[0];
  } catch (error) {
    throw wrapDbError('getOrCreateUser', error);
  }
}

export async function completeUserRegistration(
  userId: number,
  input: {
    name: string;
    role: UserRole;
    department: string;
    identifier: string;
  },
) {
  try {
    const result = await db
      .update(users)
      .set({
        name: input.name.trim(),
        role: input.role,
        department: input.department.trim(),
        identifier: input.identifier.trim().toUpperCase(),
        profileCompleted: true,
      })
      .where(eq(users.id, userId))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    throw wrapDbError('completeUserRegistration', error);
  }
}

export async function listUsers() {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        role: users.role,
        department: users.department,
        identifier: users.identifier,
        profileCompleted: users.profileCompleted,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.name), asc(users.email));
  } catch (error) {
    throw wrapDbError('listUsers', error);
  }
}

export async function updateUserRole(
  userId: number,
  role: UserRole,
  department?: string,
) {
  try {
    const updateData: { role: UserRole; department?: string } = { role };
    if (department !== undefined) {
      updateData.department = department.trim() || 'General';
    }
    const result = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        role: users.role,
        department: users.department,
        identifier: users.identifier,
        profileCompleted: users.profileCompleted,
        createdAt: users.createdAt,
      });
    return result[0] ?? null;
  } catch (error) {
    throw wrapDbError('updateUserRole', error);
  }
}

export interface ClassroomFilter {
  search?: string;
  building?: string;
  roomType?: string;
  minCapacity?: number;
  status?: string;
  equipment?: string;
}

export async function listClassrooms(filter: ClassroomFilter = {}) {
  try {
    const conditions = [];

    if (filter.search && filter.search.trim().length > 0) {
      const term = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          ilike(classrooms.name, term),
          ilike(classrooms.code, term),
          ilike(classrooms.building, term),
          ilike(classrooms.equipment, term),
        ),
      );
    }
    if (filter.building && filter.building !== 'all') {
      conditions.push(eq(classrooms.building, filter.building));
    }
    if (filter.roomType && filter.roomType !== 'all') {
      conditions.push(eq(classrooms.roomType, filter.roomType));
    }
    if (filter.minCapacity && filter.minCapacity > 0) {
      conditions.push(gte(classrooms.capacity, filter.minCapacity));
    }
    if (filter.status && filter.status !== 'all') {
      conditions.push(eq(classrooms.status, filter.status));
    }
    if (filter.equipment && filter.equipment !== 'all') {
      conditions.push(ilike(classrooms.equipment, `%${filter.equipment.trim()}%`));
    }

    const query = db.select().from(classrooms);
    if (conditions.length > 0) {
      return await query.where(and(...conditions)).orderBy(asc(classrooms.building), asc(classrooms.code));
    }
    return await query.orderBy(asc(classrooms.building), asc(classrooms.code));
  } catch (error) {
    throw wrapDbError('listClassrooms', error);
  }
}

export async function getClassroomById(id: number) {
  try {
    const rows = await db.select().from(classrooms).where(eq(classrooms.id, id));
    return rows[0] ?? null;
  } catch (error) {
    throw wrapDbError('getClassroomById', error);
  }
}

export async function createClassroom(input: {
  code: string;
  name: string;
  building: string;
  floor: number;
  capacity: number;
  roomType: RoomType;
  equipment: string;
  status: ClassroomStatus;
  imageUrl: string;
  description: string;
}) {
  try {
    const result = await db
      .insert(classrooms)
      .values({
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        building: input.building.trim(),
        floor: input.floor,
        capacity: input.capacity,
        roomType: input.roomType,
        equipment: input.equipment.trim(),
        status: input.status,
        imageUrl: input.imageUrl.trim(),
        description: input.description.trim(),
      })
      .returning();
    return result[0];
  } catch (error) {
    throw wrapDbError('createClassroom', error);
  }
}

export async function updateClassroom(
  id: number,
  input: Partial<{
    code: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    roomType: RoomType;
    equipment: string;
    status: ClassroomStatus;
    description: string;
  }>,
) {
  try {
    const patch: Record<string, unknown> = {};
    if (input.code !== undefined) patch.code = input.code.trim().toUpperCase();
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.building !== undefined) patch.building = input.building.trim();
    if (input.floor !== undefined) patch.floor = input.floor;
    if (input.capacity !== undefined) patch.capacity = input.capacity;
    if (input.roomType !== undefined) patch.roomType = input.roomType;
    if (input.equipment !== undefined) patch.equipment = input.equipment.trim();
    if (input.status !== undefined) patch.status = input.status;
    if (input.description !== undefined) patch.description = input.description.trim();

    const result = await db
      .update(classrooms)
      .set(patch)
      .where(eq(classrooms.id, id))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    throw wrapDbError('updateClassroom', error);
  }
}

export async function deleteClassroom(id: number) {
  try {
    const result = await db
      .delete(classrooms)
      .where(eq(classrooms.id, id))
      .returning({ id: classrooms.id });
    return result[0] ?? null;
  } catch (error) {
    throw wrapDbError('deleteClassroom', error);
  }
}

export async function listTimeSlots() {
  try {
    return await db.select().from(timeSlots).orderBy(asc(timeSlots.sortOrder));
  } catch (error) {
    throw wrapDbError('listTimeSlots', error);
  }
}

export interface BookingFilter {
  date?: string;
  startDate?: string;
  endDate?: string;
  classroomId?: number;
  status?: string;
  userId?: number;
  includePublicOnly?: boolean;
}

export async function listBookings(filter: BookingFilter = {}) {
  try {
    const conditions = [];
    if (filter.date) {
      conditions.push(eq(bookings.bookingDate, filter.date));
    }
    if (filter.classroomId) {
      conditions.push(eq(bookings.classroomId, filter.classroomId));
    }
    if (filter.status && filter.status !== 'all') {
      conditions.push(eq(bookings.status, filter.status));
    }
    if (filter.userId) {
      conditions.push(eq(bookings.userId, filter.userId));
    }
    if (filter.includePublicOnly) {
      conditions.push(inArray(bookings.status, ['approved', 'booked', 'pending']));
    }

    const baseQuery = db
      .select({
        id: bookings.id,
        classroomId: bookings.classroomId,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        building: classrooms.building,
        floor: classrooms.floor,
        capacity: classrooms.capacity,
        userId: bookings.userId,
        requestedByName: bookings.requestedByName,
        requestedByEmail: bookings.requestedByEmail,
        requestedByRole: sql<string>`COALESCE(NULLIF(${bookings.requestedByRole}, ''), ${users.role}, 'student')`,
        requestedByIdentifier: sql<string>`COALESCE(NULLIF(${bookings.requestedByIdentifier}, ''), ${users.identifier}, '')`,
        requestedByDepartment: sql<string>`COALESCE(NULLIF(${bookings.requestedByDepartment}, ''), NULLIF(${users.department}, 'General'), NULLIF(${users.department}, 'General Studies'), '')`,
        title: bookings.title,
        purpose: bookings.purpose,
        bookingDate: bookings.bookingDate,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
        attendees: bookings.attendees,
        status: bookings.status,
        reviewerName: bookings.reviewerName,
        reviewerEmail: bookings.reviewerEmail,
        reviewNote: bookings.reviewNote,
        reviewedAt: bookings.reviewedAt,
        createdAt: bookings.createdAt,
      })
      .from(bookings)
      .innerJoin(classrooms, eq(bookings.classroomId, classrooms.id))
      .leftJoin(users, eq(bookings.userId, users.id));

    const rows =
      conditions.length > 0
        ? await baseQuery
            .where(and(...conditions))
            .orderBy(asc(bookings.bookingDate), asc(bookings.startTime), desc(bookings.createdAt))
        : await baseQuery.orderBy(
            asc(bookings.bookingDate),
            asc(bookings.startTime),
            desc(bookings.createdAt),
          );

    if (filter.startDate || filter.endDate) {
      return rows.filter((row) => {
        if (filter.startDate && row.bookingDate < filter.startDate) return false;
        if (filter.endDate && row.bookingDate > filter.endDate) return false;
        return true;
      });
    }
    return rows;
  } catch (error) {
    throw wrapDbError('listBookings', error);
  }
}

export async function getBookingById(id: number) {
  try {
    const rows = await db
      .select({
        id: bookings.id,
        classroomId: bookings.classroomId,
        userId: bookings.userId,
        requestedByName: bookings.requestedByName,
        requestedByEmail: bookings.requestedByEmail,
        title: bookings.title,
        purpose: bookings.purpose,
        bookingDate: bookings.bookingDate,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
        attendees: bookings.attendees,
        status: bookings.status,
      })
      .from(bookings)
      .where(eq(bookings.id, id));
    return rows[0] ?? null;
  } catch (error) {
    throw wrapDbError('getBookingById', error);
  }
}

export async function findConflictingBooking(
  classroomId: number,
  bookingDate: string,
  startTime: string,
  endTime: string,
  excludeBookingId?: number,
) {
  try {
    const conditions = [
      eq(bookings.classroomId, classroomId),
      eq(bookings.bookingDate, bookingDate),
      inArray(bookings.status, ['approved', 'booked']),
    ];
    if (excludeBookingId) {
      conditions.push(ne(bookings.id, excludeBookingId));
    }

    const existing = await db
      .select({
        id: bookings.id,
        title: bookings.title,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
      })
      .from(bookings)
      .where(and(...conditions));

    return existing.find((b) => startTime < b.endTime && endTime > b.startTime) ?? null;
  } catch (error) {
    throw wrapDbError('findConflictingBooking', error);
  }
}

export async function createBooking(input: {
  classroomId: number;
  userId: number;
  requestedByName: string;
  requestedByEmail: string;
  requestedByRole: string;
  requestedByIdentifier: string;
  requestedByDepartment: string;
  title: string;
  purpose: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  attendees: number;
  status: BookingStatus;
  reviewerName?: string | null;
  reviewerEmail?: string | null;
  reviewNote?: string | null;
  reviewedAt?: Date | null;
}) {
  try {
    const result = await db
      .insert(bookings)
      .values({
        classroomId: input.classroomId,
        userId: input.userId,
        requestedByName: input.requestedByName,
        requestedByEmail: input.requestedByEmail,
        requestedByRole: input.requestedByRole,
        requestedByIdentifier: input.requestedByIdentifier,
        requestedByDepartment: input.requestedByDepartment,
        title: input.title.trim(),
        purpose: input.purpose.trim(),
        bookingDate: input.bookingDate,
        startTime: input.startTime,
        endTime: input.endTime,
        attendees: input.attendees,
        status: input.status,
        reviewerName: input.reviewerName ?? null,
        reviewerEmail: input.reviewerEmail ?? null,
        reviewNote: input.reviewNote ?? null,
        reviewedAt: input.reviewedAt ?? null,
      })
      .returning();
    return result[0];
  } catch (error) {
    throw wrapDbError('createBooking', error);
  }
}

export async function updateBookingStatus(
  id: number,
  status: BookingStatus,
  reviewer?: { name: string; email: string; note?: string },
) {
  try {
    const patch: Record<string, unknown> = { status };
    if (reviewer) {
      patch.reviewerName = reviewer.name;
      patch.reviewerEmail = reviewer.email;
      patch.reviewNote = reviewer.note?.trim() || null;
      patch.reviewedAt = new Date();
    }
    const result = await db
      .update(bookings)
      .set(patch)
      .where(eq(bookings.id, id))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    throw wrapDbError('updateBookingStatus', error);
  }
}

export async function getCampusStats(today: string) {
  try {
    const [allRooms, allSlots, todayBookings, allBookings, allUsers] = await Promise.all([
      db.select().from(classrooms),
      db.select().from(timeSlots),
      db.select().from(bookings).where(eq(bookings.bookingDate, today)),
      db.select({ id: bookings.id, status: bookings.status }).from(bookings),
      db.select({ id: users.id }).from(users),
    ]);

    const activeRooms = allRooms.filter((r) => r.status === 'active');
    const totalSeats = activeRooms.reduce((sum, r) => sum + r.capacity, 0);
    const buildings = Array.from(new Set(allRooms.map((r) => r.building))).sort();
    const approvedToday = todayBookings.filter((b) => b.status === 'approved').length;
    const bookedToday = todayBookings.filter((b) => b.status === 'booked').length;
    const pendingToday = todayBookings.filter((b) => b.status === 'pending').length;
    const totalDailySlots = activeRooms.length * allSlots.length;
    const openSlotsToday = Math.max(0, totalDailySlots - approvedToday - bookedToday);
    const pendingRequests = allBookings.filter((b) => b.status === 'pending').length;
    const approvedTotal = allBookings.filter((b) => b.status === 'approved').length;
    const bookedTotal = allBookings.filter((b) => b.status === 'booked').length;

    return {
      totalRooms: allRooms.length,
      activeRooms: activeRooms.length,
      maintenanceRooms: allRooms.length - activeRooms.length,
      totalSeats,
      buildingCount: buildings.length,
      buildings,
      openSlotsToday,
      totalDailySlots,
      approvedToday,
      bookedToday,
      pendingToday,
      pendingRequests,
      approvedTotal,
      bookedTotal,
      totalUsers: allUsers.length,
    };
  } catch (error) {
    throw wrapDbError('getCampusStats', error);
  }
}

export async function getAppSetting(key: string): Promise<string | null> {
  try {
    const rows = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, key));
    return rows[0]?.value ?? null;
  } catch (error) {
    throw wrapDbError('getAppSetting', error);
  }
}

export async function setAppSettingIfUnset(key: string, value: string): Promise<boolean> {
  try {
    const inserted = await db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoNothing({ target: appSettings.key })
      .returning({ key: appSettings.key });
    return inserted.length > 0;
  } catch (error) {
    throw wrapDbError('setAppSettingIfUnset', error);
  }
}
