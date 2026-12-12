import axios from "axios";
import { apiClient } from "./client";
import type {
  AddOccupantPayload,
  AvailableProperty,
  CreateApplicationPayload,
  DecideApplicationPayload,
  LeaseDetail,
  LeaseSummary,
  RentalApplicationItem,
} from "../types/rental";

export interface UpdateLeasePayload {
  startDate?: string | null;
  endDate: string;
  securityDeposit: number;
  termsAndConditions?: string | null;
}

export function extractErrorMessage(err: unknown, fallback = "Something went wrong."): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { message?: string; title?: string; errors?: Record<string, string[]> }
      | string
      | undefined;
    if (typeof data === "string" && data.trim()) return data;
    if (data && typeof data === "object") {
      if (data.message) return data.message;
      if (data.errors) {
        const firstValidationError = Object.values(data.errors).flat().find(Boolean);
        if (firstValidationError) return firstValidationError;
      }
      return data.title || err.message;
    }
    return err.message;
  }
  return fallback;
}

export function getAuthUserName(user: unknown): string {
  if (!user || typeof user !== "object") return "";
  const record = user as Record<string, unknown>;
  if (typeof record.userName === "string") return record.userName;
  if (typeof record.username === "string") return record.username;
  return "";
}

export const rentalsApi = {
  getAvailableProperties: async (): Promise<AvailableProperty[]> => {
    const res = await apiClient.get<AvailableProperty[]>("/Properties");
    return res.data;
  },

  createApplication: async (payload: CreateApplicationPayload) => {
    const res = await apiClient.post("/Applications", payload);
    return res.data;
  },

  getTenantApplications: async (userName: string): Promise<RentalApplicationItem[]> => {
    const res = await apiClient.get<RentalApplicationItem[]>(
      `/Applications/tenant/${encodeURIComponent(userName)}`
    );
    return res.data;
  },

  getLandlordApplications: async (userName: string): Promise<RentalApplicationItem[]> => {
    const res = await apiClient.get<RentalApplicationItem[]>(
      `/Applications/landlord/${encodeURIComponent(userName)}`
    );
    return res.data;
  },

  decideApplication: async (applicationId: number, payload: DecideApplicationPayload) => {
    const res = await apiClient.put(`/Applications/${applicationId}/decide`, payload);
    return res.data;
  },

  cancelApplication: async (applicationId: number, userName: string, notes?: string) => {
    const params: Record<string, string> = { userName };
    if (notes && notes.trim()) {
      params.notes = notes.trim();
    }
    const res = await apiClient.put(`/Applications/${applicationId}/cancel`, null, {
      params,
    });
    return res.data;
  },

  getAllLeases: async (): Promise<LeaseSummary[]> => {
    const res = await apiClient.get<LeaseSummary[]>("/Leases/all");
    return res.data;
  },

  getUserLeases: async (userName: string): Promise<LeaseSummary[]> => {
    const res = await apiClient.get<LeaseSummary[]>(
      `/Leases/user/${encodeURIComponent(userName)}`
    );
    return res.data;
  },

  getLeaseById: async (leaseId: number): Promise<LeaseDetail> => {
    const res = await apiClient.get<LeaseDetail>(`/Leases/${leaseId}`);
    return res.data;
  },

  updateLease: async (leaseId: number, payload: UpdateLeasePayload) => {
    const res = await apiClient.put<{
      message: string;
      leaseId: number;
      startDate: string;
      endDate: string;
      securityDeposit: number;
      termsAndConditions: string | null;
      status: string;
    }>(`/Leases/${leaseId}`, payload);
    return res.data;
  },

  addOccupant: async (leaseId: number, payload: AddOccupantPayload) => {
    const res = await apiClient.post(`/Leases/${leaseId}/occupants`, payload);
    return res.data;
  },

  removeOccupant: async (leaseId: number, occupantNo: number, userName: string) => {
    const res = await apiClient.delete(`/Leases/${leaseId}/occupants/${occupantNo}`, {
      params: { userName },
    });
    return res.data;
  },

  terminateLease: async (leaseId: number, userName: string) => {
    const res = await apiClient.put<{
      message: string;
      leaseId: number;
      status: string;
      propertyStatus: string;
    }>(`/Leases/${leaseId}/terminate`, null, {
      params: { userName },
    });
    return res.data;
  },
};