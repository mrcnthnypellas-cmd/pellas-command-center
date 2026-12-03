export type Role = "admin" | "hr" | "employee";
export type UserStatus = "active" | "inactive";
export type EmploymentStatus = "active" | "inactive" | "on_leave" | "separated";
export type AttendanceStatus = "present" | "late" | "absent" | "on_leave" | "undertime" | "overtime" | "incomplete";
export type CorrectionStatus = "pending" | "approved" | "rejected";

export interface Profile {
  id: string;
  company_id: string;
  username: string;
  employee_code: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  role: Role;
  status: UserStatus;
  employment_status: EmploymentStatus;
  department_id: string | null;
  position: string | null;
  date_hired: string | null;
  schedule_id: string | null;
  photo_url: string | null;
  face_descriptor: number[] | null;
  face_enrolled_at: string | null;
  face_recognition_required: boolean;
  created_at: string;
  updated_at: string;
  departments?: { name: string } | null;
  work_schedules?: { name: string; start_time: string; end_time: string; work_days: number[] } | null;
}

export interface Department {
  id: string;
  company_id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface WorkSchedule {
  id: string;
  company_id: string;
  name: string;
  work_days: number[];
  start_time: string;
  end_time: string;
  break_minutes: number;
  is_active: boolean;
}

export interface Attendance {
  id: string;
  employee_id: string;
  company_id: string;
  work_date: string;
  time_in: string | null;
  time_out: string | null;
  time_in_lat: number | null;
  time_in_lng: number | null;
  time_out_lat: number | null;
  time_out_lng: number | null;
  hours_worked: number | null;
  overtime_hours: number;
  status: AttendanceStatus;
  created_at: string;
  updated_at: string;
  profiles?: { first_name: string; last_name: string; employee_code: string | null; department_id: string | null } | null;
}

export interface AttendanceCorrection {
  id: string;
  employee_id: string;
  attendance_id: string | null;
  work_date: string;
  requested_time_in: string | null;
  requested_time_out: string | null;
  reason: string;
  notes: string | null;
  status: CorrectionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  profiles?: { first_name: string; last_name: string; employee_code: string | null } | null;
}

export interface OvertimeRequest {
  id: string;
  employee_id: string;
  work_date: string;
  start_time: string | null;
  end_time: string | null;
  is_open_ended: boolean;
  requested_hours: number;
  approved_hours: number | null;
  reason: string;
  status: CorrectionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  profiles?: { first_name: string; last_name: string; employee_code: string | null } | null;
}

export interface CompanySettings {
  id: string;
  company_id: string;
  workplace_lat: number | null;
  workplace_lng: number | null;
  geofence_radius_m: number;
  geofence_enabled: boolean;
  late_threshold_minutes: number;
  overtime_after_minutes: number;
  chat_retention_months: 3 | 6 | 12 | null;
  chat_enabled_for_employees: boolean;
}

export interface PayrollWorker {
  id: string;
  company_id: string;
  name: string;
  salary_per_day: number;
  is_active: boolean;
  created_at: string;
}

export interface PayrollAdvance {
  id: string;
  company_id: string;
  worker_id: string;
  amount: number;
  advance_date: string;
  note: string | null;
  settled: boolean;
  payout_id: string | null;
  given_by: string | null;
  created_at: string;
}

export interface PayrollOvertime {
  id: string;
  company_id: string;
  worker_id: string;
  overtime_date: string;
  hours: number;
  note: string | null;
  settled: boolean;
  payout_id: string | null;
  created_at: string;
}

export interface PayrollPayout {
  id: string;
  company_id: string;
  worker_id: string;
  days_worked: number;
  salary_per_day: number;
  gross_pay: number;
  advance_deducted: number;
  overtime_hours: number;
  overtime_pay: number;
  net_pay: number;
  pay_date: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Contact {
  id: string;
  company_id: string;
  sort_order: number;
  name: string;
  description: string | null;
  phone: string;
  extension: string | null;
  icon: string;
  is_emergency: boolean;
  created_at: string;
}

export type TaskPriority = "low" | "normal" | "high";
export type TaskStatus = "pending" | "in_progress" | "completed";

export interface Task {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  assigned_to: string;
  assigned_by: string;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignee?: { first_name: string; last_name: string } | null;
  assigner?: { first_name: string; last_name: string } | null;
}

export type TicketCategory = "it" | "hr" | "payroll" | "facilities" | "other";
export type TicketPriority = "low" | "medium" | "high";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export interface Ticket {
  id: string;
  company_id: string;
  requester_id: string;
  assigned_to: string | null;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  requester?: { first_name: string; last_name: string; photo_url: string | null } | null;
  assignee?: { first_name: string; last_name: string; photo_url: string | null } | null;
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  author_id: string;
  message: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  company_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  module: string;
  target: string | null;
  details: unknown;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  company_id: string;
  sender_id: string;
  message: string;
  created_at: string;
}
