import { apiClient } from "./client";
import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  RegisterPendingResponse,
  UserListItem,
  UserProfile,
  VerifyOtpPayload,
} from "../types/user";

export const authApi = {
  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const { data } = await apiClient.post<AuthResponse>("/auth/login", payload);
    return data;
  },
  register: async (payload: RegisterPayload): Promise<RegisterPendingResponse> => {
    const { data } = await apiClient.post<RegisterPendingResponse>("/auth/register", payload);
    return data;
  },
  verifyOtp: async (payload: VerifyOtpPayload): Promise<AuthResponse> => {
    const { data } = await apiClient.post<AuthResponse>("/auth/verify-otp", payload);
    return data;
  },
  resendOtp: async (email: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>("/auth/resend-otp", { email });
    return data;
  },
};

export const usersApi = {
  getMyProfile: async (): Promise<UserProfile> => {
    const { data } = await apiClient.get<UserProfile>("/users/me");
    return data;
  },
  getUserById: async (id: number): Promise<UserProfile> => {
    const { data } = await apiClient.get<UserProfile>(`/users/${id}`);
    return data;
  },
  updateMyProfile: async (payload: {
    fName: string;
    lName: string;
    userName: string;
    phone?: string | null;
    dateOfBirth?: string | null;
  }): Promise<UserProfile> => {
    const { data } = await apiClient.put<UserProfile>("/users/me", payload);
    return data;
  },
  changePassword: async (payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> => {
    const { data } = await apiClient.put<{ message: string }>("/users/me/password", payload);
    return data;
  },
  getAllUsers: async (params?: { role?: string; search?: string }): Promise<UserListItem[]> => {
    const { data } = await apiClient.get<UserListItem[]>("/users", { params });
    return data;
  },
  createAdmin: async (payload: {
    fName: string;
    lName: string;
    userName: string;
    email: string;
    password: string;
    phone?: string;
    dateOfBirth?: string;
  }): Promise<UserListItem> => {
    const { data } = await apiClient.post<UserListItem>("/users/admin", payload);
    return data;
  },
};
