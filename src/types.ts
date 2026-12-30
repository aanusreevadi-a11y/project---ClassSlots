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

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  identifier: string;
  profileCompleted: boolean;
  createdAt: string;
}

export interface Classroom {
  id: number;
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
  createdAt: string;
}

export interface TimeSlot {
  id: number;
  slotLabel: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
}

export interface BookingRecord {
  id: number;
  classroomId: number;
  classroomCode: string;
  classroomName: string;
  building: string;
  floor: number;
  capacity: number;
  userId: number | null;
  requestedByName: string;
  requestedByEmail: string;
  requestedByRole?: UserRole | null;
  requestedByIdentifier?: string;
  requestedByDepartment?: string;
  title: string;
  purpose: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  attendees: number;
  status: BookingStatus;
  reviewerName: string | null;
  reviewerEmail: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CampusStats {
  totalRooms: number;
  activeRooms: number;
  maintenanceRooms: number;
  totalSeats: number;
  buildingCount: number;
  buildings: string[];
  openSlotsToday: number;
  totalDailySlots: number;
  approvedToday: number;
  bookedToday: number;
  pendingToday: number;
  pendingRequests: number;
  approvedTotal: number;
  bookedTotal: number;
  totalUsers: number;
}

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  lecture_hall: 'Lecture Hall',
  computer_lab: 'Computer Lab',
  seminar_room: 'Seminar Room',
  auditorium: 'Auditorium',
  design_studio: 'Design Studio',
  science_lab: 'Science Lab',
};

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  booked: 'Booked',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  staff: 'Faculty',
  admin: 'Admin',
};

export const CAMPUS_DEPARTMENTS = [
  'Computer Science',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Physics',
  'Mathematics',
  'Economics',
  'Architecture & Design',
  'Management Studies',
  'General Studies',
];
