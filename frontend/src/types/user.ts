export type UserRole = "Tenant" | "Landlord" | "Admin" | "Unknown";

export interface AuthResponse {
  token: string;
  userId: number;
  fName: string;
  lName: string;
  fullName: string;
  userName: string;
  email: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  role: UserRole;
}

export interface RegisterPendingResponse {
  message: string;
  email: string;
  expiresInMinutes: number;
}

export interface UserReviewItem {
  reviewerId: number;
  reviewerName: string;
  rate: number;
  comment?: string | null;
  createdAt: string;
}

export interface UserProfile {
  userId: number;
  fName: string;
  lName: string;
  fullName: string;
  userName: string;
  email: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  age?: number | null;
  role: UserRole;
  reviewCount: number;
  avgRating: number;
  recentReviews: UserReviewItem[];
}

export interface UserListItem {
  userId: number;
  fullName: string;
  userName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  avgRating?: number | null;
  reviewCount?: number | null;
}

export interface RegisterPayload {
  fName: string;
  lName: string;
  userName: string;
  email: string;
  password: string;
  phone?: string;
  dateOfBirth?: string;
  role: "Tenant" | "Landlord";
}

export interface VerifyOtpPayload {
  email: string;
  otpCode: string;
}

export interface LoginPayload {
  identifier: string; // Username or Email
  password: string;
}
