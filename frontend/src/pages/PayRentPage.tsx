import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { billingApi, extractBillingError } from "../api/billing";
import {
  BillingNavTabs,
  formatCurrency,
  formatShortDate,
  getInvoiceStatusBadgeClass,
} from "../components/BillingNavTabs";
import type {
  CreateRentPaymentResponse,
  InvoiceItem,
  PaymentMethod,
} from "../types/billing";

const PAYMENT_METHODS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: "Credit Card", label: "Credit Card", hint: "Visa, Mastercard, or Meeza" },
  { value: "Debit Card", label: "Debit Card", hint: "Direct bank debit card" },
  { value: "Bank Transfer", label: "Bank Transfer", hint: "IBAN / InstaPay / Wire" },
  { value: "Digital Wallet", label: "Digital Wallet", hint: "Mobile wallet transfer" },
  { value: "Cash", label: "Cash", hint: "Recorded cash settlement" },
];

export const PayRentPage: React.FC = () => {
  const { invoiceId: routeInvoiceId } = useParams<{ invoiceId?: string }>();
  const navigate = useNavigate();

  const [openInvoices, setOpenInvoices] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [paymentMode, setPaymentMode] = useState<"full" | "partial">("full");
  const [customAmount, setCustomAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Credit Card");
  const [transactionRef, setTransactionRef] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirmation, setConfirmation] = useState<CreateRentPaymentResponse | null>(null);

  const loadOpenInvoices = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await billingApi.getInvoices({ status: "due", sortBy: "dueDate", sortDir: "asc" });
      const payable = res.items.filter((i) => i.remainingBalance > 0 && i.status !== "Cancelled");
      setOpenInvoices(payable);

      if (payable.length > 0) {
        const requestedId = routeInvoiceId ? Number(routeInvoiceId) : null;
        const matched = requestedId ? payable.find((i) => i.invoiceId === requestedId) : null;
        const initial = matched ?? payable[0];
        setSelectedInvoiceId(initial.invoiceId);
        setCustomAmount(initial.remainingBalance.toFixed(2));
        setPaymentMode("full");
      } else {
        setSelectedInvoiceId(null);
      }
    } catch (err) {
      setLoadError(extractBillingError(err, "Failed to load due invoices."));
    } finally {
      setLoading(false);
    }
  }, [routeInvoiceId]);

  useEffect(() => {
    loadOpenInvoices();
  }, [loadOpenInvoices]);

  const selectedInvoice = useMemo(
    () => openInvoices.find((i) => i.invoiceId === selectedInvoiceId) ?? null,
    [openInvoices, selectedInvoiceId]
  );

  const handleSelectInvoice = (inv: InvoiceItem) => {
    setSelectedInvoiceId(inv.invoiceId);
    setPaymentMode("full");
    setCustomAmount(inv.remainingBalance.toFixed(2));
    setSubmitError("");
    setConfirmation(null);
  };

  const amountToSubmit = useMemo(() => {
    if (!selectedInvoice) return 0;
    if (paymentMode === "full") return selectedInvoice.remainingBalance;
    const parsed = Number(customAmount);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
  }, [selectedInvoice, paymentMode, customAmount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    if (!selectedInvoice) {
      setSubmitError("Please select an invoice to pay.");
      return;
    }

    if (amountToSubmit <= 0) {
      setSubmitError("Payment amount must be greater than 0.");
      return;
    }

    if (amountToSubmit > selectedInvoice.remainingBalance) {
      setSubmitError(
        `Payment amount cannot exceed the remaining balance of ${formatCurrency(
          selectedInvoice.remainingBalance
        )}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await billingApi.createPayment({
        invoiceId: selectedInvoice.invoiceId,
        amountPaid: amountToSubmit,
        method,
        transactionRef: transactionRef.trim() || undefined,
      });

      setConfirmation(res);
      setTransactionRef("");
      await loadOpenInvoices();
    } catch (err) {
      setSubmitError(extractBillingError(err, "Payment failed. Please verify your details and try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Pay Rent</h1>
          <p className="page-subtitle">
            Complete full or partial payments against your due and overdue invoices.
          </p>
        </div>
        <Link to="/billing" className="btn btn-outline">
          Back to Due Invoices
        </Link>
      </div>

      <BillingNavTabs />

      {loadError && (
        <div className="alert alert-error billing-error-row">
          <span>{loadError}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadOpenInvoices}>
            Retry
          </button>
        </div>
      )}

      {confirmation && (
        <section className="card billing-confirmation-card" aria-live="polite">
          <div className="billing-confirmation-badge">Payment Confirmed</div>
          <h2>{confirmation.message}</h2>
          <p className="billing-muted-text">
            Your payment has been recorded and your invoice status has been updated immediately.
          </p>

          <div className="billing-confirmation-grid">
            <div>
              <span>Receipt Number</span>
              <strong>RCP-{String(confirmation.payment.paymentId).padStart(5, "0")}</strong>
            </div>
            <div>
              <span>Transaction Reference</span>
              <strong className="mono">{confirmation.payment.transactionRef || "—"}</strong>
            </div>
            <div>
              <span>Invoice</span>
              <strong>{confirmation.invoice.invoiceNumber}</strong>
            </div>
            <div>
              <span>Amount Paid</span>
              <strong>{formatCurrency(confirmation.payment.amountPaid)}</strong>
            </div>
            <div>
              <span>Payment Method</span>
              <strong>{confirmation.payment.method}</strong>
            </div>
            <div>
              <span>Updated Invoice Status</span>
              <strong>
                <span className={getInvoiceStatusBadgeClass(confirmation.invoice.status)}>
                  {confirmation.invoice.status}
                </span>
              </strong>
            </div>
          </div>

          <div className="billing-confirmation-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate("/billing/history")}
            >
              View Payment History
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate("/billing")}
            >
              Back to Due Invoices
            </button>
            {openInvoices.length > 0 && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setConfirmation(null)}
              >
                Pay Another Invoice
              </button>
            )}
          </div>
        </section>
      )}

      {loading ? (
        <div className="card billing-loading-box">Loading open invoices...</div>
      ) : openInvoices.length === 0 ? (
        !confirmation && (
          <div className="card billing-empty-state">
            <h3>All caught up!</h3>
            <p>You have no due or overdue invoices awaiting payment.</p>
            <div className="billing-empty-actions">
              <Link to="/billing" className="btn btn-outline">
                View All Invoices
              </Link>
              <Link to="/billing/history" className="btn btn-primary">
                View Payment History
              </Link>
            </div>
          </div>
        )
      ) : (
        <div className="billing-pay-layout">
          {/* Left: Select Invoice */}
          <section className="card">
            <div className="billing-section-head">
              <h2>1. Select Invoice to Pay</h2>
              <span className="billing-muted-text">{openInvoices.length} open</span>
            </div>

            <div className="billing-invoice-selector">
              {openInvoices.map((inv) => {
                const isSelected = inv.invoiceId === selectedInvoiceId;
                return (
                  <button
                    key={inv.invoiceId}
                    type="button"
                    className={`billing-invoice-option${isSelected ? " selected" : ""}`}
                    onClick={() => handleSelectInvoice(inv)}
                  >
                    <div className="billing-invoice-option-top">
                      <strong>{inv.invoiceNumber}</strong>
                      <span className={getInvoiceStatusBadgeClass(inv.status)}>{inv.status}</span>
                    </div>
                    <div className="billing-invoice-option-prop">
                      {inv.propertyAddress} &middot; {inv.propertyDistrict}
                    </div>
                    <div className="billing-invoice-option-meta">
                      <span>
                        {inv.type} &middot; Due {formatShortDate(inv.dueDate)}
                      </span>
                      <strong>{formatCurrency(inv.remainingBalance)}</strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Payment Form */}
          <section className="card">
            <div className="billing-section-head">
              <h2>2. Payment Details</h2>
              {selectedInvoice && (
                <span className="billing-muted-text">{selectedInvoice.invoiceNumber}</span>
              )}
            </div>

            {selectedInvoice && (
              <form className="billing-form-stack" onSubmit={handleSubmit}>
                {submitError && <div className="alert alert-error">{submitError}</div>}

                <div className="billing-summary-box">
                  <div className="billing-summary-row">
                    <span>Property</span>
                    <strong>{selectedInvoice.propertyAddress}</strong>
                  </div>
                  <div className="billing-summary-row">
                    <span>Original Invoice Amount</span>
                    <span>{formatCurrency(selectedInvoice.amountToPay)}</span>
                  </div>
                  {selectedInvoice.amountPaid > 0 && (
                    <div className="billing-summary-row">
                      <span>Already Paid</span>
                      <span>-{formatCurrency(selectedInvoice.amountPaid)}</span>
                    </div>
                  )}
                  <div className="billing-summary-row total">
                    <span>Remaining Balance</span>
                    <strong>{formatCurrency(selectedInvoice.remainingBalance)}</strong>
                  </div>
                </div>

                <div className="form-group">
                  <span>Payment Amount Option</span>
                  <div className="role-toggle">
                    <button
                      type="button"
                      className={`role-option${paymentMode === "full" ? " active" : ""}`}
                      onClick={() => {
                        setPaymentMode("full");
                        setCustomAmount(selectedInvoice.remainingBalance.toFixed(2));
                      }}
                    >
                      Pay Full Balance ({formatCurrency(selectedInvoice.remainingBalance)})
                    </button>
                    <button
                      type="button"
                      className={`role-option${paymentMode === "partial" ? " active" : ""}`}
                      onClick={() => setPaymentMode("partial")}
                    >
                      Partial / Custom Amount
                    </button>
                  </div>
                </div>

                {paymentMode === "partial" && (
                  <label className="form-group">
                    <span>Amount to Pay (EGP)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={selectedInvoice.remainingBalance}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      required
                    />
                    <small className="billing-field-hint">
                      Enter an amount between 0.01 EGP and{" "}
                      {formatCurrency(selectedInvoice.remainingBalance)}.
                    </small>
                  </label>
                )}

                <div className="form-group">
                  <span>Payment Method</span>
                  <div className="billing-method-grid">
                    {PAYMENT_METHODS.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        className={`billing-method-card${method === m.value ? " active" : ""}`}
                        onClick={() => setMethod(m.value)}
                      >
                        <strong>{m.label}</strong>
                        <span>{m.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <label className="form-group">
                  <span>Transaction Reference (Optional)</span>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Leave blank to auto-generate (e.g. TXN-20261215-...)"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                  />
                </label>

                <button
                  type="submit"
                  className="btn btn-primary full-width"
                  disabled={submitting}
                >
                  {submitting
                    ? "Processing Payment..."
                    : `Confirm Payment of ${formatCurrency(amountToSubmit)}`}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
};
