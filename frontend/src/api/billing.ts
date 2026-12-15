import { apiClient } from "./client";
import type {
  BillingLeaseOption,
  CreateInvoicePayload,
  CreateRentPaymentPayload,
  CreateRentPaymentResponse,
  InvoiceDetail,
  InvoiceListResponse,
  PaymentHistoryResponse,
  PaymentReceiptDetail,
} from "../types/billing";

export interface InvoiceQueryParams {
  status?: string;
  type?: string;
  leaseId?: number;
  search?: string;
  sortBy?: "dueDate" | "amountDue" | "issueDate" | "status";
  sortDir?: "asc" | "desc";
}

export interface PaymentQueryParams {
  status?: string;
  method?: string;
  invoiceId?: number;
  leaseId?: number;
  search?: string;
  fromDate?: string;
  toDate?: string;
}

export const billingApi = {
  getInvoices: async (params?: InvoiceQueryParams): Promise<InvoiceListResponse> => {
    const res = await apiClient.get<InvoiceListResponse>("/billing/invoices", { params });
    return res.data;
  },

  getInvoiceById: async (invoiceId: number): Promise<InvoiceDetail> => {
    const res = await apiClient.get<InvoiceDetail>(`/billing/invoices/${invoiceId}`);
    return res.data;
  },

  createInvoice: async (payload: CreateInvoicePayload) => {
    const res = await apiClient.post("/billing/invoices", payload);
    return res.data;
  },

  cancelInvoice: async (invoiceId: number) => {
    const res = await apiClient.patch(`/billing/invoices/${invoiceId}/cancel`);
    return res.data;
  },

  createPayment: async (payload: CreateRentPaymentPayload): Promise<CreateRentPaymentResponse> => {
    const res = await apiClient.post<CreateRentPaymentResponse>("/billing/payments", payload);
    return res.data;
  },

  getPayments: async (params?: PaymentQueryParams): Promise<PaymentHistoryResponse> => {
    const res = await apiClient.get<PaymentHistoryResponse>("/billing/payments", { params });
    return res.data;
  },

  getPaymentById: async (paymentId: number): Promise<PaymentReceiptDetail> => {
    const res = await apiClient.get<PaymentReceiptDetail>(`/billing/payments/${paymentId}`);
    return res.data;
  },

  getBillingLeases: async (): Promise<BillingLeaseOption[]> => {
    const res = await apiClient.get<BillingLeaseOption[]>("/billing/leases");
    return res.data;
  },
};

export function extractBillingError(err: unknown, fallback = "Something went wrong."): string {
  const axiosErr = err as {
    response?: {
      data?: {
        message?: string;
        title?: string;
        errors?: Record<string, string[]>;
      };
    };
    message?: string;
  };

  const data = axiosErr?.response?.data;
  if (data?.message) return data.message;
  if (data?.errors) {
    const first = Object.values(data.errors).flat()[0];
    if (first) return first;
  }
  if (data?.title) return data.title;
  return axiosErr?.message || fallback;
}
