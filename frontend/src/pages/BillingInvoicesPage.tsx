import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { billingApi, extractBillingError } from "../api/billing";
import {
  BillingNavTabs,
  formatCurrency,
  formatShortDate,
  getInvoiceStatusBadgeClass,
} from "../components/BillingNavTabs";
import { InvoiceDetailModal } from "../components/InvoiceDetailModal";
import { useAuth } from "../context/AuthContext";
import type {
  BillingLeaseOption,
  InvoiceDetail,
  InvoiceItem,
  InvoiceSummaryStats,
  InvoiceType,
} from "../types/billing";

const STATUS_FILTERS = [
  { key: "all", label: "All Invoices" },
  { key: "due", label: "Due / Open" },
  { key: "overdue", label: "Overdue" },
  { key: "partially-paid", label: "Partially Paid" },
  { key: "paid", label: "Paid" },
  { key: "cancelled", label: "Cancelled" },
] as const;

const INVOICE_TYPES: InvoiceType[] = [
  "Monthly Rent",
  "Security Deposit",
  "Utility",
  "Penalty Adjustment",
  "Inspection Settlement",
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const BillingInvoicesPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isTenantOrAdmin = user?.role === "Tenant" || user?.role === "Admin";
  const isAdmin = user?.role === "Admin";

  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [summary, setSummary] = useState<InvoiceSummaryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Filters & sorting
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"dueDate" | "amountDue" | "issueDate" | "status">("dueDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Invoice detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDetail | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  // Create invoice modal (Landlord / Admin)
  const [createOpen, setCreateOpen] = useState(false);
  const [leases, setLeases] = useState<BillingLeaseOption[]>([]);
  const [loadingLeases, setLoadingLeases] = useState(false);
  const [newLeaseId, setNewLeaseId] = useState<string>("");
  const [newType, setNewType] = useState<InvoiceType>("Monthly Rent");
  const [newIssueDate, setNewIssueDate] = useState(getTodayDateString());
  const [newDueDate, setNewDueDate] = useState(getTodayDateString());
  const [newAmount, setNewAmount] = useState("");
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await billingApi.getInvoices({
        status: statusFilter,
        type: typeFilter,
        search: debouncedSearch || undefined,
        sortBy,
        sortDir,
      });
      setInvoices(data.items);
      setSummary(data.summary);
    } catch (err) {
      setError(extractBillingError(err, "Failed to load invoices."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, debouncedSearch, sortBy, sortDir]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const openInvoiceDetail = async (invoiceId: number) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError("");
    setSelectedInvoice(null);
    try {
      const detail = await billingApi.getInvoiceById(invoiceId);
      setSelectedInvoice(detail);
    } catch (err) {
      setDetailError(extractBillingError(err, "Failed to load invoice details."));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCancelInvoice = async (invoiceId: number) => {
    setCancellingId(invoiceId);
    setSuccessMsg("");
    try {
      await billingApi.cancelInvoice(invoiceId);
      setSuccessMsg(`Invoice INV-${String(invoiceId).padStart(5, "0")} has been cancelled.`);
      setDetailOpen(false);
      await loadInvoices();
    } catch (err) {
      setDetailError(extractBillingError(err, "Failed to cancel invoice."));
    } finally {
      setCancellingId(null);
    }
  };

  const openCreateModal = async () => {
    setCreateOpen(true);
    setCreateError("");
    setLoadingLeases(true);
    try {
      const leaseList = await billingApi.getBillingLeases();
      const active = leaseList.filter((l) => l.status.toLowerCase() === "active");
      setLeases(active);
      if (active.length > 0) {
        setNewLeaseId(String(active[0].leaseId));
        setNewAmount(String(active[0].monthlyRent || ""));
      } else {
        setNewLeaseId("");
        setNewAmount("");
      }
    } catch (err) {
      setCreateError(extractBillingError(err, "Failed to load active leases."));
    } finally {
      setLoadingLeases(false);
    }
  };

  const handleLeaseChange = (leaseIdStr: string) => {
    setNewLeaseId(leaseIdStr);
    const found = leases.find((l) => String(l.leaseId) === leaseIdStr);
    if (found && newType === "Monthly Rent") {
      setNewAmount(String(found.monthlyRent || ""));
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");

    const leaseId = Number(newLeaseId);
    const amount = Number(newAmount);

    if (!leaseId || leaseId < 1) {
      setCreateError("Please select an active lease.");
      return;
    }
    if (!newDueDate) {
      setCreateError("Due date is required.");
      return;
    }
    if (newIssueDate && newDueDate < newIssueDate) {
      setCreateError("Due date cannot be earlier than the issue date.");
      return;
    }
    if (!amount || amount <= 0) {
      setCreateError("Amount must be greater than 0.");
      return;
    }

    setCreatingInvoice(true);
    try {
      const res = await billingApi.createInvoice({
        leaseId,
        issueDate: newIssueDate || undefined,
        dueDate: newDueDate,
        amountToPay: amount,
        type: newType,
      });
      setCreateOpen(false);
      setSuccessMsg(`Created ${res.invoiceNumber} (${formatCurrency(amount)}) due ${formatShortDate(newDueDate)}.`);
      await loadInvoices();
    } catch (err) {
      setCreateError(extractBillingError(err, "Failed to create invoice."));
    } finally {
      setCreatingInvoice(false);
    }
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Billing &amp; Invoices</h1>
          <p className="page-subtitle">
            Track upcoming, due, overdue, and settled invoices across your rental leases.
          </p>
        </div>
        <div className="billing-header-actions">
          {isAdmin && (
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              + Issue Invoice
            </button>
          )}
          {user?.role === "Tenant" && summary && summary.totalDueAmount > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate("/billing/pay")}
            >
              Pay Rent Now
            </button>
          )}
        </div>
      </div>

      <BillingNavTabs />

      {successMsg && <div className="alert alert-success">{successMsg}</div>}
      {error && (
        <div className="alert alert-error billing-error-row">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadInvoices}>
            Retry
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section className="billing-kpi-grid" aria-label="Billing summary">
        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Total Balance Due</span>
          <strong className="billing-kpi-value">
            {summary ? formatCurrency(summary.totalDueAmount) : "—"}
          </strong>
          <span className="billing-kpi-sub">
            {summary ? `${summary.dueCount} open invoice${summary.dueCount === 1 ? "" : "s"}` : ""}
          </span>
        </div>

        <div className={`billing-kpi-card${summary && summary.overdueCount > 0 ? " kpi-danger" : ""}`}>
          <span className="billing-kpi-label">Overdue</span>
          <strong className="billing-kpi-value">
            {summary ? formatCurrency(summary.overdueAmount) : "—"}
          </strong>
          <span className="billing-kpi-sub">
            {summary
              ? `${summary.overdueCount} overdue invoice${summary.overdueCount === 1 ? "" : "s"}`
              : ""}
          </span>
        </div>

        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Total Paid</span>
          <strong className="billing-kpi-value">
            {summary ? formatCurrency(summary.paidTotalAmount) : "—"}
          </strong>
          <span className="billing-kpi-sub">
            {summary
              ? `${summary.paidCount} settled invoice${summary.paidCount === 1 ? "" : "s"}`
              : ""}
          </span>
        </div>

        <div className="billing-kpi-card">
          <span className="billing-kpi-label">Total Invoices</span>
          <strong className="billing-kpi-value">{summary ? summary.totalInvoices : "—"}</strong>
          <span className="billing-kpi-sub">Across all active &amp; past leases</span>
        </div>
      </section>

      {/* Filter & Sort Toolbar */}
      <section className="card billing-toolbar-card">
        <div className="billing-pill-row" role="group" aria-label="Filter invoices by status">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`billing-filter-pill${statusFilter === f.key ? " active" : ""}`}
              onClick={() => setStatusFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="billing-controls-grid">
          <label className="form-group">
            <span>Search</span>
            <input
              type="text"
              placeholder="Invoice #, property, lease #, tenant..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="form-group">
            <span>Invoice Type</span>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All Types</option>
              {INVOICE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="form-group">
            <span>Sort By</span>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "dueDate" | "amountDue" | "issueDate" | "status")
              }
            >
              <option value="dueDate">Due Date</option>
              <option value="amountDue">Amount Due</option>
              <option value="issueDate">Issue Date</option>
              <option value="status">Status</option>
            </select>
          </label>

          <label className="form-group">
            <span>Order</span>
            <select
              value={sortDir}
              onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </label>
        </div>
      </section>

      {/* Invoices List */}
      <section className="card">
        {loading ? (
          <div className="billing-loading-box">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="billing-empty-state">
            <h3>No invoices found</h3>
            <p>
              {statusFilter !== "all" || typeFilter !== "all" || debouncedSearch
                ? "Try adjusting your filters or search query to see more invoices."
                : "There are no invoices associated with your account yet."}
            </p>
            {(statusFilter !== "all" || typeFilter !== "all" || debouncedSearch) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setStatusFilter("all");
                  setTypeFilter("all");
                  setSearchInput("");
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Property &amp; Lease</th>
                  <th>Period &amp; Type</th>
                  <th>Due Date</th>
                  <th>Amount Due</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const canPayThis =
                    isTenantOrAdmin &&
                    inv.remainingBalance > 0 &&
                    inv.status !== "Paid" &&
                    inv.status !== "Cancelled";

                  return (
                    <tr key={inv.invoiceId}>
                      <td>
                        <div className="billing-cell-primary">{inv.invoiceNumber}</div>
                        <div className="billing-cell-sub">
                          Issued {formatShortDate(inv.issueDate)}
                        </div>
                      </td>
                      <td>
                        <div className="billing-cell-primary">{inv.propertyAddress}</div>
                        <div className="billing-cell-sub">
                          {inv.propertyDistrict} &middot; Lease #{inv.leaseId}
                          {user?.role !== "Tenant" ? ` · ${inv.tenantName}` : ""}
                        </div>
                      </td>
                      <td>
                        <div className="billing-cell-primary">{inv.billingPeriod}</div>
                        <div className="billing-cell-sub">{inv.type}</div>
                      </td>
                      <td>
                        <div className="billing-cell-primary">{formatShortDate(inv.dueDate)}</div>
                        {inv.isOverdue && inv.daysOverdue > 0 && (
                          <div className="billing-cell-overdue">
                            {inv.daysOverdue}d overdue
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="billing-cell-primary">
                          {formatCurrency(inv.remainingBalance)}
                        </div>
                        {inv.amountPaid > 0 && inv.remainingBalance > 0 && (
                          <div className="billing-cell-sub">
                            Paid {formatCurrency(inv.amountPaid)} of {formatCurrency(inv.amountToPay)}
                          </div>
                        )}
                        {inv.remainingBalance === 0 && (
                          <div className="billing-cell-sub">
                            Total {formatCurrency(inv.amountToPay)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={getInvoiceStatusBadgeClass(inv.status)}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="billing-row-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openInvoiceDetail(inv.invoiceId)}
                          >
                            Details
                          </button>
                          {canPayThis && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => navigate(`/billing/pay/${inv.invoiceId}`)}
                            >
                              Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailOpen && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          loading={detailLoading}
          error={detailError}
          userRole={user?.role}
          cancellingId={cancellingId}
          onClose={() => setDetailOpen(false)}
          onCancelInvoice={handleCancelInvoice}
        />
      )}

      {/* Issue Invoice Modal (Landlord / Admin) */}
      {createOpen && (
        <div
          className="billing-modal-backdrop"
          onClick={() => setCreateOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="billing-modal-card billing-modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="billing-modal-header">
              <div>
                <h2>Issue New Invoice</h2>
                <p className="billing-modal-subtitle">
                  Create a rent, deposit, or utility invoice for an active lease.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setCreateOpen(false)}
              >
                Close
              </button>
            </div>

            {createError && <div className="alert alert-error">{createError}</div>}

            {loadingLeases ? (
              <div className="billing-loading-box">Loading active leases...</div>
            ) : leases.length === 0 ? (
              <div className="billing-empty-state">
                <p>No active leases available to invoice.</p>
              </div>
            ) : (
              <form className="billing-form-stack" onSubmit={handleCreateInvoice}>
                <label className="form-group">
                  <span>Active Lease</span>
                  <select
                    value={newLeaseId}
                    onChange={(e) => handleLeaseChange(e.target.value)}
                    required
                  >
                    {leases.map((l) => (
                      <option key={l.leaseId} value={l.leaseId}>
                        Lease #{l.leaseId} — {l.propertyAddress} ({l.tenantName})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-group">
                  <span>Invoice Type</span>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as InvoiceType)}
                    required
                  >
                    {INVOICE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="billing-form-row">
                  <label className="form-group">
                    <span>Issue Date</span>
                    <input
                      type="date"
                      value={newIssueDate}
                      onChange={(e) => setNewIssueDate(e.target.value)}
                      required
                    />
                  </label>

                  <label className="form-group">
                    <span>Due Date</span>
                    <input
                      type="date"
                      value={newDueDate}
                      min={newIssueDate || undefined}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      required
                    />
                  </label>
                </div>

                <label className="form-group">
                  <span>Amount (EGP)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100000000"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    placeholder="e.g. 8500.00"
                    required
                  />
                </label>

                <div className="billing-modal-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={creatingInvoice}>
                    {creatingInvoice ? "Issuing..." : "Issue Invoice"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
