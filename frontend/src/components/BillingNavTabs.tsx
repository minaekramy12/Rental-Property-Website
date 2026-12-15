import React from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function formatCurrency(amount: number | null | undefined): string {
  const val = typeof amount === "number" && !Number.isNaN(amount) ? amount : 0;
  return `${val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} EGP`;
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function getInvoiceStatusBadgeClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "paid") return "status-badge status-available";
  if (s === "partially paid") return "status-badge status-pending-approval";
  if (s === "overdue") return "status-badge status-cancelled";
  if (s === "cancelled") return "status-badge status-under-maintenance";
  return "status-badge status-rented";
}

export function getPaymentStatusBadgeClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "completed") return "status-badge status-available";
  if (s === "pending") return "status-badge status-pending-approval";
  if (s === "refunded") return "status-badge status-rented";
  return "status-badge status-cancelled";
}

export const BillingNavTabs: React.FC = () => {
  const { user } = useAuth();
  const canPay = user?.role === "Tenant" || user?.role === "Admin";

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `billing-tab${isActive ? " active" : ""}`;

  return (
    <div className="billing-tabs" role="navigation" aria-label="Billing sections">
      <NavLink to="/billing" end className={tabClass}>
        Due Invoices
      </NavLink>
      {canPay && (
        <NavLink to="/billing/pay" className={tabClass}>
          Pay Rent
        </NavLink>
      )}
      <NavLink to="/billing/history" className={tabClass}>
        Payment History
      </NavLink>
    </div>
  );
};
