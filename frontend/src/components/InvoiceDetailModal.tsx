import React from "react";
import { useNavigate } from "react-router-dom";
import type { InvoiceDetail } from "../types/billing";
import {
  formatCurrency,
  formatShortDate,
  getInvoiceStatusBadgeClass,
  getPaymentStatusBadgeClass,
} from "./BillingNavTabs";

interface InvoiceDetailModalProps {
  invoice: InvoiceDetail | null;
  loading: boolean;
  error: string;
  userRole?: string;
  cancellingId: number | null;
  onClose: () => void;
  onCancelInvoice: (invoiceId: number) => void;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  invoice,
  loading,
  error,
  userRole,
  cancellingId,
  onClose,
  onCancelInvoice,
}) => {
  const navigate = useNavigate();

  const canPay =
    (userRole === "Tenant" || userRole === "Admin") &&
    invoice &&
    invoice.remainingBalance > 0 &&
    invoice.status !== "Cancelled" &&
    invoice.status !== "Paid";

  const canCancel =
    userRole === "Admin" &&
    invoice &&
    invoice.status !== "Cancelled" &&
    invoice.status !== "Paid" &&
    invoice.amountPaid === 0;

  return (
    <div className="billing-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="billing-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="billing-modal-header">
          <div>
            <h2>{invoice ? `Invoice ${invoice.invoiceNumber}` : "Invoice Breakdown"}</h2>
            {invoice && (
              <p className="billing-modal-subtitle">
                {invoice.type} &middot; Lease #{invoice.leaseId} &middot; {invoice.billingPeriod}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            Close
          </button>
        </div>

        {loading && <div className="billing-loading-box">Loading invoice breakdown...</div>}

        {!loading && error && <div className="alert alert-error">{error}</div>}

        {!loading && !error && invoice && (
          <div className="billing-modal-body">
            <div className="billing-detail-banner">
              <div>
                <span className={getInvoiceStatusBadgeClass(invoice.status)}>{invoice.status}</span>
                {invoice.isOverdue && invoice.daysOverdue > 0 && (
                  <span className="billing-overdue-note">
                    {invoice.daysOverdue} {invoice.daysOverdue === 1 ? "day" : "days"} overdue
                  </span>
                )}
              </div>
              <div className="billing-detail-balance">
                <span>Remaining Balance</span>
                <strong>{formatCurrency(invoice.remainingBalance)}</strong>
              </div>
            </div>

            <div className="billing-detail-grid">
              <div className="billing-detail-section">
                <h3>Invoice Details</h3>
                <dl className="billing-kv-list">
                  <div>
                    <dt>Issue Date</dt>
                    <dd>{formatShortDate(invoice.issueDate)}</dd>
                  </div>
                  <div>
                    <dt>Due Date</dt>
                    <dd>{formatShortDate(invoice.dueDate)}</dd>
                  </div>
                  <div>
                    <dt>Total Amount</dt>
                    <dd>{formatCurrency(invoice.amountToPay)}</dd>
                  </div>
                  <div>
                    <dt>Total Paid</dt>
                    <dd>{formatCurrency(invoice.amountPaid)}</dd>
                  </div>
                </dl>
              </div>

              <div className="billing-detail-section">
                <h3>Property &amp; Parties</h3>
                <dl className="billing-kv-list">
                  <div>
                    <dt>Property</dt>
                    <dd>
                      {invoice.property.address} ({invoice.property.district})
                    </dd>
                  </div>
                  <div>
                    <dt>Lease Term</dt>
                    <dd>
                      {formatShortDate(invoice.lease.startDate)} – {formatShortDate(invoice.lease.endDate)} (
                      {invoice.lease.status})
                    </dd>
                  </div>
                  <div>
                    <dt>Tenant</dt>
                    <dd>{invoice.tenant.fullName}</dd>
                  </div>
                  <div>
                    <dt>Landlord</dt>
                    <dd>{invoice.landlord.fullName}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {invoice.penalty && (
              <div className="billing-penalty-box">
                <strong>Linked Penalty ({invoice.penalty.type}):</strong>{" "}
                {formatCurrency(invoice.penalty.amount)}
                {invoice.penalty.reason ? ` — ${invoice.penalty.reason}` : ""}
              </div>
            )}

            <div className="billing-detail-section">
              <h3>Payments Applied ({invoice.payments.length})</h3>
              {invoice.payments.length === 0 ? (
                <p className="billing-muted-text">No payments have been recorded for this invoice yet.</p>
              ) : (
                <div className="billing-table-wrap">
                  <table className="billing-table">
                    <thead>
                      <tr>
                        <th>Payment ID</th>
                        <th>Date</th>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoice.payments.map((p) => (
                        <tr key={p.paymentId}>
                          <td>RCP-{String(p.paymentId).padStart(5, "0")}</td>
                          <td>{formatShortDate(p.paymentDate)}</td>
                          <td>{p.method}</td>
                          <td className="mono">{p.transactionRef || "—"}</td>
                          <td>{formatCurrency(p.amountPaid)}</td>
                          <td>
                            <span className={getPaymentStatusBadgeClass(p.status)}>{p.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="billing-modal-actions">
              {canCancel && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={cancellingId === invoice.invoiceId}
                  onClick={() => onCancelInvoice(invoice.invoiceId)}
                >
                  {cancellingId === invoice.invoiceId ? "Cancelling..." : "Cancel Invoice"}
                </button>
              )}
              {canPay && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onClose();
                    navigate(`/billing/pay/${invoice.invoiceId}`);
                  }}
                >
                  Pay {formatCurrency(invoice.remainingBalance)}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
