import React, { useCallback, useEffect, useState } from "react";
import { billingApi, extractBillingError } from "../api/billing";
import {
  BillingNavTabs,
  formatCurrency,
  formatShortDate,
  getInvoiceStatusBadgeClass,
  getPaymentStatusBadgeClass,
} from "../components/BillingNavTabs";
import { useAuth } from "../context/AuthContext";
import type {
  PaymentHistoryItem,
  PaymentHistorySummary,
  PaymentMethod,
  PaymentReceiptDetail,
  PaymentStatus,
} from "../types/billing";

const PAYMENT_METHODS: PaymentMethod[] = [
  "Credit Card",
  "Debit Card",
  "Bank Transfer",
  "Digital Wallet",
  "Cash",
];

const PAYMENT_STATUSES: PaymentStatus[] = ["Completed", "Pending", "Failed", "Refunded"];

export const PaymentHistoryPage: React.FC = () => {
  const { user } = useAuth();

  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);
  const [summary, setSummary] = useState<PaymentHistorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Receipt modal
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [receipt, setReceipt] = useState<PaymentReceiptDetail | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await billingApi.getPayments({
        search: debouncedSearch || undefined,
        method: methodFilter,
        status: statusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setPayments(res.items);
      setSummary(res.summary);
    } catch (err) {
      setError(extractBillingError(err, "Failed to load payment history."));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, methodFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const openReceipt = async (paymentId: number) => {
    setReceiptOpen(true);
    setReceiptLoading(true);
    setReceiptError("");
    setReceipt(null);
    try {
      const data = await billingApi.getPaymentById(paymentId);
      setReceipt(data);
    } catch (err) {
      setReceiptError(extractBillingError(err, "Failed to load payment receipt."));
    } finally {
      setReceiptLoading(false);
    }
  };

  const hasFilters =
    Boolean(debouncedSearch) ||
    methodFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const resetFilters = () => {
    setSearchInput("");
    setMethodFilter("all");
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Payment History</h1>
          <p className="page-subtitle">
            Searchable log of rent and lease payments, transaction references, and receipts.
          </p>
        </div>
      </div>

      <BillingNavTabs />

      {error && (
        <div className="alert alert-error billing-error-row">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadPayments}>
            Retry
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <section className="billing-kpi-grid billing-kpi-grid-3" aria-label="Payment history summary">
        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Total Logged Payments</span>
          <strong className="billing-kpi-value">{summary ? summary.totalPayments : "—"}</strong>
          <span className="billing-kpi-sub">Matching current filters</span>
        </div>

        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Completed Transactions</span>
          <strong className="billing-kpi-value">{summary ? summary.completedCount : "—"}</strong>
          <span className="billing-kpi-sub">Verified &amp; settled</span>
        </div>

        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Total Completed Volume</span>
          <strong className="billing-kpi-value">
            {summary ? formatCurrency(summary.totalCompletedAmount) : "—"}
          </strong>
          <span className="billing-kpi-sub">Applied toward invoices</span>
        </div>
      </section>

      {/* Filters */}
      <section className="card billing-toolbar-card">
        <div className="billing-controls-grid billing-controls-grid-5">
          <label className="form-group">
            <span>Search</span>
            <input
              type="text"
              placeholder="Receipt #, Invoice #, Tx Ref, property..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="form-group">
            <span>Payment Method</span>
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
              <option value="all">All Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="form-group">
            <span>Status</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="form-group">
            <span>From Date</span>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>

          <label className="form-group">
            <span>To Date</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
        </div>

        {hasFilters && (
          <div className="billing-filter-footer">
            <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
              Clear Filters
            </button>
          </div>
        )}
      </section>

      {/* Payment Log Table */}
      <section className="card">
        {loading ? (
          <div className="billing-loading-box">Loading payment history...</div>
        ) : payments.length === 0 ? (
          <div className="billing-empty-state">
            <h3>No payments recorded</h3>
            <p>
              {hasFilters
                ? "No payment records match your active filters."
                : "Completed and pending rent payments will appear here."}
            </p>
            {hasFilters && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Date</th>
                  <th>Invoice &amp; Property</th>
                  <th>Method &amp; Ref</th>
                  <th>Amount Paid</th>
                  <th>Status</th>
                  <th className="text-right">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.paymentId}>
                    <td>
                      <div className="billing-cell-primary">{p.receiptNumber}</div>
                      <div className="billing-cell-sub">Lease #{p.leaseId}</div>
                    </td>
                    <td>
                      <div className="billing-cell-primary">{formatShortDate(p.paymentDate)}</div>
                    </td>
                    <td>
                      <div className="billing-cell-primary">
                        {p.invoiceNumber} &middot; {p.invoiceType}
                      </div>
                      <div className="billing-cell-sub">
                        {p.propertyAddress} ({p.propertyDistrict})
                        {user?.role !== "Tenant" ? ` · ${p.tenantName}` : ""}
                      </div>
                    </td>
                    <td>
                      <div className="billing-cell-primary">{p.method}</div>
                      <div className="billing-cell-sub mono">{p.transactionRef || "—"}</div>
                    </td>
                    <td>
                      <div className="billing-cell-primary">{formatCurrency(p.amountPaid)}</div>
                      <div className="billing-cell-sub">
                        of {formatCurrency(p.invoiceAmount)}
                      </div>
                    </td>
                    <td>
                      <span className={getPaymentStatusBadgeClass(p.status)}>{p.status}</span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openReceipt(p.paymentId)}
                      >
                        View Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Receipt Detail Modal */}
      {receiptOpen && (
        <div
          className="billing-modal-backdrop"
          onClick={() => setReceiptOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="billing-modal-card billing-modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <div>
                <h2>{receipt ? `Receipt ${receipt.receiptNumber}` : "Payment Receipt"}</h2>
                {receipt && (
                  <p className="billing-modal-subtitle">
                    Paid on {formatShortDate(receipt.paymentDate)}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setReceiptOpen(false)}
              >
                Close
              </button>
            </div>

            {receiptLoading && <div className="billing-loading-box">Loading receipt...</div>}
            {!receiptLoading && receiptError && (
              <div className="alert alert-error">{receiptError}</div>
            )}

            {!receiptLoading && !receiptError && receipt && (
              <div className="billing-modal-body">
                <div className="billing-detail-banner">
                  <div>
                    <span className={getPaymentStatusBadgeClass(receipt.status)}>
                      {receipt.status}
                    </span>
                  </div>
                  <div className="billing-detail-balance">
                    <span>Amount Paid</span>
                    <strong>{formatCurrency(receipt.amountPaid)}</strong>
                  </div>
                </div>

                <dl className="billing-kv-list">
                  <div>
                    <dt>Transaction Ref</dt>
                    <dd className="mono">{receipt.transactionRef || "—"}</dd>
                  </div>
                  <div>
                    <dt>Payment Method</dt>
                    <dd>{receipt.method}</dd>
                  </div>
                  <div>
                    <dt>Invoice</dt>
                    <dd>
                      {receipt.invoiceNumber} ({receipt.invoice.type}) —{" "}
                      <span className={getInvoiceStatusBadgeClass(receipt.invoice.status)}>
                        {receipt.invoice.status}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Property</dt>
                    <dd>
                      {receipt.property.address} ({receipt.property.district})
                    </dd>
                  </div>
                  <div>
                    <dt>Tenant</dt>
                    <dd>{receipt.tenant.fullName}</dd>
                  </div>
                  <div>
                    <dt>Landlord</dt>
                    <dd>{receipt.landlord.fullName}</dd>
                  </div>
                </dl>

                <div className="billing-modal-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => window.print()}
                  >
                    Print Receipt
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
