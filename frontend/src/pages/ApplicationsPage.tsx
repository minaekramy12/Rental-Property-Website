import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage, getAuthUserName, rentalsApi } from "../api/rentals";
import type { AvailableProperty, RentalApplicationItem } from "../types/rental";

export const ApplicationsPage: React.FC = () => {
  const { user } = useAuth();
  const detectedUserName = getAuthUserName(user);
  const [userName, setUserName] = useState<string>(
    detectedUserName || sessionStorage.getItem("module3_username") || ""
  );

  const [properties, setProperties] = useState<AvailableProperty[]>([]);
  const [applications, setApplications] = useState<RentalApplicationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Tenant form state
  const [propertyId, setPropertyId] = useState("");
  const [moveInDate, setMoveInDate] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("");

  // Landlord approval modal/form state
  const [approvingAppId, setApprovingAppId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [securityDeposit, setSecurityDeposit] = useState("0");
  const [terms, setTerms] = useState("");

  const isTenant = user?.role === "Tenant";
  const isLandlord = user?.role === "Landlord";

  const loadData = async (activeUserName: string) => {
    if (!activeUserName.trim()) return;
    setLoading(true);
    setError("");
    try {
      if (isTenant) {
        const [propsList, appsList] = await Promise.all([
          rentalsApi.getAvailableProperties(),
          rentalsApi.getTenantApplications(activeUserName.trim()),
        ]);
        setProperties(propsList);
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
    if (userName.trim()) {
      void loadData(userName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const handleSaveUserName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    sessionStorage.setItem("module3_username", userName.trim());
    void loadData(userName.trim());
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!userName.trim()) {
      setError("Please enter your UserName first.");
      return;
    }
    if (!propertyId) {
      setError("Please select a property.");
      return;
    }
    if (monthlyRent && Number(monthlyRent) <= 0) {
      setError("Monthly rent must be greater than 0.");
      return;
    }

    try {
      await rentalsApi.createApplication({
        userName: userName.trim(),
        propertyId: Number(propertyId),
        moveInDate: moveInDate || null,
        monthlyRent: monthlyRent ? Number(monthlyRent) : null,
      });
      setSuccess("Rental application submitted successfully.");
      setPropertyId("");
      setMoveInDate("");
      setMonthlyRent("");
      await loadData(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to submit application."));
    }
  };

  const handleReject = async (appId: number) => {
    setError("");
    setSuccess("");
    try {
      await rentalsApi.decideApplication(appId, {
        userName: userName.trim(),
        isApproved: false,
      });
      setSuccess(`Application #${appId} rejected.`);
      if (approvingAppId === appId) setApprovingAppId(null);
      await loadData(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to reject application."));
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
    if (securityDeposit && Number(securityDeposit) < 0) {
      setError("Security deposit cannot be negative.");
      return;
    }

    try {
      await rentalsApi.decideApplication(approvingAppId, {
        userName: userName.trim(),
        isApproved: true,
        startDate: startDate || null,
        endDate: endDate || null,
        securityDeposit: securityDeposit ? Number(securityDeposit) : 0,
        termsAndConditions: terms.trim() || null,
      });
      setSuccess(`Application #${approvingAppId} approved and lease contract created.`);
      setApprovingAppId(null);
      setStartDate("");
      setEndDate("");
      setSecurityDeposit("0");
      setTerms("");
      await loadData(userName);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to approve application."));
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Rental Applications</h1>
          <p className="subtitle">
            {isTenant
              ? "Apply for available properties and track your applications."
              : "Review incoming rental applications and create lease contracts."}
          </p>
        </div>
        <button className="btn btn-outline" onClick={() => void loadData(userName)} disabled={loading || !userName}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* يظهر فقط لو AuthResponse مش بيرجع حقل userName */}
      {!detectedUserName && (
        <form className="card toolbar" onSubmit={handleSaveUserName}>
          <input
            type="text"
            placeholder="Enter your exact UserName (e.g. ahmed_tenant)"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Load My Data
          </button>
        </form>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {isTenant && (
        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h2>Submit New Application</h2>
          <p className="subtitle">Select an available property to submit a rental request.</p>

          <form className="form" onSubmit={handleApply}>
            <label>
              Available Property
              <select
                value={propertyId}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  setPropertyId(selectedId);
                  const found = properties.find((p) => String(p.propertyId) === selectedId);
                  if (found) setMonthlyRent(String(found.price));
                }}
                required
              >
                <option value="">-- Choose a property --</option>
                {properties.map((p) => (
                  <option key={p.propertyId} value={p.propertyId}>
                    #{p.propertyId} - {p.address} ({p.district}) - {p.price}/mo
                  </option>
                ))}
              </select>
            </label>

            <div className="form-row">
              <label>
                Move-In Date
                <input
                  type="date"
                  value={moveInDate}
                  onChange={(e) => setMoveInDate(e.target.value)}
                />
              </label>

              <label>
                Proposed Monthly Rent
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(e.target.value)}
                  placeholder="Defaults to property price"
                />
              </label>
            </div>

            <button type="submit" className="btn btn-primary">
              Submit Application
            </button>
          </form>
        </div>
      )}

      {isLandlord && approvingAppId !== null && (
        <div className="card" style={{ marginBottom: "1.5rem", borderColor: "#2563eb" }}>
          <h2>Approve Application #{approvingAppId} &amp; Create Lease</h2>
          <p className="subtitle">Enter lease details to finalize approval.</p>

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
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </label>
            </div>

            <label>
              Security Deposit
              <input
                type="number"
                step="0.01"
                min="0"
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

            <div className="otp-actions">
              <button type="submit" className="btn btn-primary">
                Confirm Approval &amp; Create Lease
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setApprovingAppId(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h2>{isTenant ? "My Applications" : "Incoming Applications"}</h2>
        <div className="table-wrap" style={{ marginTop: "1rem" }}>
          {applications.length === 0 ? (
            <p className="subtitle">No applications found.</p>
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
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app.applicationId}>
                    <td>#{app.applicationId}</td>
                    <td>
                      #{app.propertyId} - {app.propertyAddress}
                    </td>
                    <td>{app.applicationDate}</td>
                    <td>{app.moveInDate || "-"}</td>
                    <td>{app.monthlyRent ?? "-"}</td>
                    <td>
                      <span
                        className={`role-badge ${
                          app.status === "Approved"
                            ? "role-tenant"
                            : app.status === "Rejected"
                            ? "role-admin"
                            : "role-landlord"
                        }`}
                      >
                        {app.status}
                      </span>
                    </td>
                    <td>
                      {app.leaseId ? (
                        <Link to={`/leases/${app.leaseId}`} className="btn btn-outline">
                          View Lease #{app.leaseId}
                        </Link>
                      ) : isLandlord && app.status === "Pending" ? (
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button
                            className="btn btn-primary"
                            onClick={() => {
                              setApprovingAppId(app.applicationId);
                              setStartDate(app.moveInDate || "");
                            }}
                          >
                            Approve
                          </button>
                          <button
                            className="btn btn-outline"
                            onClick={() => void handleReject(app.applicationId)}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        "-"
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