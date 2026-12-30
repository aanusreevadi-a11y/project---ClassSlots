import { pgTable, serial, text, integer, timestamp, boolean } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('student'), // 'student' | 'staff' | 'admin'
  department: text('department').notNull().default('General'),
  identifier: text('identifier').notNull().default(''), // Register Number (Student) or Staff ID (Faculty)
  profileCompleted: boolean('profile_completed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classrooms = pgTable('classrooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  building: text('building').notNull(),
  floor: integer('floor').notNull().default(1),
  capacity: integer('capacity').notNull(),
  roomType: text('room_type').notNull(), // 'lecture_hall' | 'computer_lab' | 'seminar_room' | 'auditorium' | 'design_studio' | 'science_lab'
  equipment: text('equipment').notNull().default(''),
  status: text('status').notNull().default('active'), // 'active' | 'maintenance'
  imageUrl: text('image_url').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const timeSlots = pgTable('time_slots', {
  id: serial('id').primaryKey(),
  slotLabel: text('slot_label').notNull(),
  startTime: text('start_time').notNull().unique(),
  endTime: text('end_time').notNull(),
  sortOrder: integer('sort_order').notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  classroomId: integer('classroom_id')
    .notNull()
    .references(() => classrooms.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  requestedByName: text('requested_by_name').notNull(),
  requestedByEmail: text('requested_by_email').notNull(),
  requestedByRole: text('requested_by_role').notNull().default('student'),
  requestedByIdentifier: text('requested_by_identifier').notNull().default(''),
  requestedByDepartment: text('requested_by_department').notNull().default(''),
  title: text('title').notNull(),
  purpose: text('purpose').notNull(),
  bookingDate: text('booking_date').notNull(), // YYYY-MM-DD
  startTime: text('start_time').notNull(), // HH:MM
  endTime: text('end_time').notNull(), // HH:MM
  attendees: integer('attendees').notNull().default(1),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'booked' | 'rejected' | 'cancelled'
  reviewerName: text('reviewer_name'),
  reviewerEmail: text('reviewer_email'),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
}));

export const classroomsRelations = relations(classrooms, ({ many }) => ({
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  classroom: one(classrooms, {
    fields: [bookings.classroomId],
    references: [classrooms.id],
  }),
  user: one(users, {
    fields: [bookings.userId],
    references: [users.id],
  }),
}));

export type UserRole = 'student' | 'staff' | 'admin';
export type RoomType =
  | 'lecture_hall'
  | 'computer_lab'
  | 'seminar_room'
  | 'auditorium'
  | 'design_studio'
  | 'science_lab';
export type BookingStatus = 'pending' | 'approved' | 'booked' | 'rejected' | 'cancelled';
export type ClassroomStatus = 'active' | 'maintenance';
