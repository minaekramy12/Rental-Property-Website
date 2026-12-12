import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage, getAuthUserName, rentalsApi } from "../api/rentals";
import type { RentalApplicationItem } from "../types/rental";

interface Props {
  onBrowseProperties?: () => void;
}

const MAX_MONEY = 100000000;

function getStatusBadgeClass(status: string) {
  if (status === "Approved") return "role-badge role-tenant";
  if (status === "Rejected" || status === "Withdrawn") return "role-badge role-admin";
  return "role-badge role-landlord";
}

export const ApplicationsPanel: React.FC<Props> = ({ onBrowseProperties }) => {
  const { user } = useAuth();
  const detectedUserName = getAuthUserName(user);
  const [userName, setUserName] = useState<string>(
    detectedUserName || sessionStorage.getItem("module3_username") || ""
  );

  const [applications, setApplications] = useState<RentalApplicationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Tenant inline cancel confirmation state
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  // Landlord approval form state
  const [approvingAppId, setApprovingAppId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [securityDeposit, setSecurityDeposit] = useState("0");
  const [terms, setTerms] = useState("");
  const [approveNotes, setApproveNotes] = useState("");

  // Landlord rejection form state
  const [rejectingAppId, setRejectingAppId] = useState<number | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const isTenant = user?.role === "Tenant";
  const isLandlord = user?.role === "Landlord";

  const approvingApp = applications.find((a) => a.applicationId === approvingAppId) ?? null;
  const rejectingApp = applications.find((a) => a.applicationId === rejectingAppId) ?? null;

  const resetApprovalForm = (app?: RentalApplicationItem) => {
    setApprovingAppId(app ? app.applicationId : null);
    setStartDate(app?.moveInDate || "");
    setEndDate("");
    setSecurityDeposit("0");
    setTerms("");
    setApproveNotes("");
  };

  const loadApplications = async (activeUserName: string) => {
    if (!activeUserName.trim()) return;
    setLoading(true);
    setError("");
    try {
      if (isTenant) {
        const appsList = await rentalsApi.getTenantApplications(activeUserName.trim());
        setApplications(appsList);
      } else if (isLandlord) {
        const appsList = await rentalsApi.getLandlordApplications(activeUserName.trim());
        setApplications(appsList);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load applications."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (detectedUserName) {
      setUserName(detectedUserName);
    }
  }, [detectedUserName]);

  useEffect(() => {
    if (userName.trim()) {
      void loadApplications(userName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, detectedUserName]);

  const handleSaveUserName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    sessionStorage.setItem("module3_username", userName.trim());
    void loadApplications(userName.trim());
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rejectingAppId === null) return;

    setError("");
    setSuccess("");
    setSubmittingDecision(true);
    try {
      await rentalsApi.decideApplication(rejectingAppId, {
        userName: userName.trim(),
        isApproved: false,
        notes: rejectNotes.trim() || null,
      });
      setSuccess(`Application #${rejectingAppId} rejected.`);
      setRejectingAppId(null);
      setRejectNotes("");
      await loadApplications(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to reject application."));
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleConfirmCancel = async (appId: number) => {
    if (!userName.trim()) {
      setError("Please enter your UserName first.");
      return;
    }

    setError("");
    setSuccess("");
    setCancellingId(appId);
    try {
      await rentalsApi.cancelApplication(appId, userName.trim(), "Withdrawn by tenant.");
      setConfirmCancelId(null);
      setSuccess(`Application #${appId} withdrawn.`);
      await loadApplications(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to cancel application."));
    } finally {
      setCancellingId(null);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (approvingAppId === null) return;
    setError("");
    setSuccess("");

    if (!startDate || !endDate || endDate <= startDate) {
      setError("End date must be after start date.");
      return;
    }

    const numericDeposit = securityDeposit ? Number(securityDeposit) : 0;
    if (Number.isNaN(numericDeposit) || numericDeposit < 0 || numericDeposit > MAX_MONEY) {
      setError(`Security deposit must be between 0 and ${MAX_MONEY.toLocaleString()} EGP.`);
      return;
    }

    setSubmittingDecision(true);
    try {
      await rentalsApi.decideApplication(approvingAppId, {
        userName: userName.trim(),
        isApproved: true,
        startDate: startDate || null,
        endDate: endDate || null,
        securityDeposit: numericDeposit,
        termsAndConditions: terms.trim() || null,
        notes: approveNotes.trim() || null,
      });
      setSuccess(`Application #${approvingAppId} approved and lease contract created.`);
      resetApprovalForm();
      await loadApplications(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to approve application."));
    } finally {
      setSubmittingDecision(false);
    }
  };

  return (
    <div>
      {!detectedUserName && (
        <form className="card toolbar" onSubmit={handleSaveUserName}>
          <input
            type="text"
            placeholder="Enter your exact UserName (e.g. ahmed_tenant)"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Load My Applications
          </button>
        </form>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {isLandlord && approvingAppId !== null && (
        <div className="card" style={{ marginBottom: "1.5rem", borderColor: "var(--accent, #2563eb)" }}>
          <h3>Approve Application #{approvingAppId} &amp; Create Lease</h3>
          <p className="subtitle">Enter lease details to finalize approval.</p>
          {approvingApp?.notes && (
            <p className="field-hint" style={{ marginBottom: "0.75rem" }}>
              Current note: &ldquo;{approvingApp.notes}&rdquo;
            </p>
          )}

          <form className="form" onSubmit={handleApproveSubmit}>
            <div className="form-row">
              <label>
                Lease Start Date
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </label>

              <label>
                Lease End Date
                <input
                  type="date"
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </label>
            </div>

            <label>
              Security Deposit (EGP)
              <input
                type="number"
                step="0.01"
                min={0}
                max={MAX_MONEY}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
              />
            </label>

            <label>
              Terms and Conditions
              <input
                type="text"
                maxLength={1000}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="e.g. No pets, rent due on 1st of each month"
              />
            </label>

            <label>
              Note for Tenant (Optional)
              <textarea
                rows={3}
                maxLength={500}
                value={approveNotes}
                onChange={(e) => setApproveNotes(e.target.value)}
                placeholder="Optional note (leave blank to keep any existing note)..."
              />
              <small className="field-hint">{approveNotes.length}/500 characters</small>
            </label>

            <div className="otp-actions">
              <button type="submit" className="btn btn-primary" disabled={submittingDecision}>
                {submittingDecision ? "Approving..." : "Confirm Approval & Create Lease"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={submittingDecision}
                onClick={() => resetApprovalForm()}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {isLandlord && rejectingAppId !== null && (
        <div className="card" style={{ marginBottom: "1.5rem", borderColor: "#dc2626" }}>
          <h3>Reject Application #{rejectingAppId}</h3>
          <p className="subtitle">Optionally add a note or reason before rejecting.</p>
          {rejectingApp?.notes && (
            <p className="field-hint" style={{ marginBottom: "0.75rem" }}>
              Current note: &ldquo;{rejectingApp.notes}&rdquo;
            </p>
          )}

          <form className="form" onSubmit={handleRejectSubmit}>
            <label>
              Rejection Note (Optional)
              <textarea
                rows={3}
                maxLength={500}
                value={rejectNotes}
                onChange={(e) => setRejectNotes(e.target.value)}
                placeholder="e.g. Selected another applicant, move-in date doesn't match availability..."
              />
              <small className="field-hint">{rejectNotes.length}/500 characters</small>
            </label>

            <div className="otp-actions">
              <button type="submit" className="btn btn-danger" disabled={submittingDecision}>
                {submittingDecision ? "Rejecting..." : "Confirm Rejection"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={submittingDecision}
                onClick={() => {
                  setRejectingAppId(null);
                  setRejectNotes("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="page-header" style={{ marginBottom: "1rem" }}>
          <div>
            <h3>{isTenant ? "My Rental Applications" : "Incoming Rental Applications"}</h3>
            <p className="subtitle" style={{ margin: 0 }}>
              {isTenant
                ? "Track requests you submitted from property listings."
                : "Approve requests to generate a lease contract, or reject them."}
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {isTenant && onBrowseProperties && (
              <button className="btn btn-primary" onClick={onBrowseProperties}>
                + Apply for a Property
              </button>
            )}
            <button
              className="btn btn-outline"
              onClick={() => void loadApplications(userName)}
              disabled={loading || !userName}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-wrap">
          {loading ? (
            <p>Loading applications...</p>
          ) : applications.length === 0 ? (
            <p className="subtitle" style={{ margin: 0 }}>
              {isTenant
                ? "You haven't submitted any rental applications yet. Open any available property to apply."
                : "No incoming applications on your properties yet."}
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Property</th>
                  <th>Applied On</th>
                  <th>Move-In</th>
                  <th>Monthly Rent</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app.applicationId}>
                    <td>#{app.applicationId}</td>
                    <td>
                      <Link to={`/properties/${app.propertyId}`}>
                        #{app.propertyId} - {app.propertyAddress}
                      </Link>
                      {app.propertyDistrict && (
                        <div className="field-hint">{app.propertyDistrict}</div>
                      )}
                    </td>
                    <td>{app.applicationDate}</td>
                    <td>{app.moveInDate || "—"}</td>
                    <td>
                      {app.monthlyRent != null
                        ? `${app.monthlyRent.toLocaleString()} EGP`
                        : "—"}
                    </td>
                    <td>
                      <span className={getStatusBadgeClass(app.status)}>
                        {app.status}
                      </span>
                    </td>
                    <td style={{ maxWidth: "240px", wordBreak: "break-word" }}>
                      {app.notes || "—"}
                    </td>
                    <td>
                      {app.leaseId ? (
                        <Link
                          to={`/leases/${app.leaseId}`}
                          className="btn btn-outline btn-sm"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            whiteSpace: "nowrap",
                            textDecoration: "none",
                          }}
                        >
                          View Lease
                        </Link>
                      ) : isLandlord && app.status === "Pending" ? (
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button
                            className="btn btn-primary"
                            onClick={() => {
                              setError("");
                              setSuccess("");
                              setRejectingAppId(null);
                              setRejectNotes("");
                              resetApprovalForm(app);
                            }}
                          >
                            Approve
                          </button>
                          <button
                            className="btn btn-outline"
                            onClick={() => {
                              setError("");
                              setSuccess("");
                              resetApprovalForm();
                              setRejectingAppId(app.applicationId);
                              setRejectNotes("");
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : isTenant && app.status === "Pending" ? (
                        confirmCancelId === app.applicationId ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                            <button
                              className="btn btn-danger btn-sm"
                              disabled={cancellingId === app.applicationId}
                              onClick={() => void handleConfirmCancel(app.applicationId)}
                            >
                              {cancellingId === app.applicationId ? "Cancelling..." : "Yes, Cancel"}
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              disabled={cancellingId === app.applicationId}
                              onClick={() => setConfirmCancelId(null)}
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => setConfirmCancelId(app.applicationId)}
                          >
                            Cancel
                          </button>
                        )
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};