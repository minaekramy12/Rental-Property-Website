export type InvoiceStatus =
  | "Unpaid"
  | "Partially Paid"
  | "Paid"
  | "Overdue"
  | "Cancelled";

export type InvoiceType =
  | "Monthly Rent"
  | "Security Deposit"
  | "Penalty Adjustment"
  | "Inspection Settlement"
  | "Utility";

export type PaymentMethod =
  | "Bank Transfer"
  | "Credit Card"
  | "Debit Card"
  | "Cash"
  | "Digital Wallet";

export type PaymentStatus = "Completed" | "Pending" | "Failed" | "Refunded";

export interface InvoiceSummaryStats {
  totalInvoices: number;
  totalDueAmount: number;
  dueCount: number;
  overdueCount: number;
  overdueAmount: number;
  paidCount: number;
  paidTotalAmount: number;
}

export interface InvoiceItem {
  invoiceId: number;
  invoiceNumber: string;
  leaseId: number;
  issueDate: string;
  dueDate: string;
  billingPeriod: string;
  amountToPay: number;
  amountPaid: number;
  remainingBalance: number;
  type: InvoiceType | string;
  status: InvoiceStatus | string;
  isOverdue: boolean;
  daysOverdue: number;
  leaseStatus: string;
  leaseStartDate: string;
  leaseEndDate: string;
  propertyId: number;
  propertyAddress: string;
  propertyDistrict: string;
  tenantId: number;
  tenantName: string;
  landlordId: number;
  landlordName: string;
  paymentsCount: number;
}

export interface InvoiceListResponse {
  summary: InvoiceSummaryStats;
  items: InvoiceItem[];
}

export interface InvoicePaymentItem {
  paymentId: number;
  invoiceId: number;
  transactionRef?: string | null;
  paymentDate: string;
  amountPaid: number;
  method: PaymentMethod | string;
  status: PaymentStatus | string;
}

export interface InvoiceDetail {
  invoiceId: number;
  invoiceNumber: string;
  leaseId: number;
  issueDate: string;
  dueDate: string;
  billingPeriod: string;
  amountToPay: number;
  amountPaid: number;
  remainingBalance: number;
  type: InvoiceType | string;
  status: InvoiceStatus | string;
  isOverdue: boolean;
  daysOverdue: number;
  lease: {
    leaseId: number;
    startDate: string;
    endDate: string;
    status: string;
    monthlyRent?: number | null;
    securityDeposit?: number | null;
  };
  property: {
    propertyId: number;
    address: string;
    district: string;
    landlordId: number;
  };
  tenant: {
    tenantId: number;
    fullName: string;
    email: string;
    phone?: string | null;
  };
  landlord: {
    landlordId: number;
    fullName: string;
    email: string;
  };
  penalty?: {
    penaltyId: number;
    type: string;
    amount: number;
    reason?: string | null;
    issuedAt: string;
  } | null;
  payments: InvoicePaymentItem[];
}

export interface CreateInvoicePayload {
  leaseId: number;
  issueDate?: string;
  dueDate: string;
  amountToPay: number;
  type: InvoiceType | string;
}

export interface CreateRentPaymentPayload {
  invoiceId: number;
  amountPaid: number;
  method: PaymentMethod | string;
  transactionRef?: string;
}

export interface CreateRentPaymentResponse {
  message: string;
  payment: {
    paymentId: number;
    invoiceId: number;
    invoiceNumber: string;
    transactionRef?: string | null;
    paymentDate: string;
    amountPaid: number;
    method: string;
    status: string;
  };
  invoice: {
    invoiceId: number;
    invoiceNumber: string;
    status: string;
    amountToPay: number;
    amountPaid: number;
    remainingBalance: number;
  };
}

export interface PaymentHistorySummary {
  totalPayments: number;
  totalCompletedAmount: number;
  completedCount: number;
}

export interface PaymentHistoryItem {
  paymentId: number;
  receiptNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  transactionRef?: string | null;
  paymentDate: string;
  amountPaid: number;
  method: PaymentMethod | string;
  status: PaymentStatus | string;
  invoiceType: string;
  invoiceStatus: string;
  invoiceAmount: number;
  invoiceDueDate: string;
  leaseId: number;
  propertyId: number;
  propertyAddress: string;
  propertyDistrict: string;
  tenantId: number;
  tenantName: string;
  landlordId: number;
  landlordName: string;
}

export interface PaymentHistoryResponse {
  summary: PaymentHistorySummary;
  items: PaymentHistoryItem[];
}

export interface PaymentReceiptDetail {
  paymentId: number;
  receiptNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  transactionRef?: string | null;
  paymentDate: string;
  amountPaid: number;
  method: string;
  status: string;
  invoice: {
    invoiceId: number;
    leaseId: number;
    issueDate: string;
    dueDate: string;
    amountToPay: number;
    type: string;
    status: string;
  };
  property: {
    propertyId: number;
    address: string;
    district: string;
  };
  tenant: {
    tenantId: number;
    fullName: string;
    email: string;
  };
  landlord: {
    landlordId: number;
    fullName: string;
  };
}

export interface BillingLeaseOption {
  leaseId: number;
  status: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  propertyAddress: string;
  propertyDistrict: string;
  tenantName: string;
}
