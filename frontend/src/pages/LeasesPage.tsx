import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage, getAuthUserName, rentalsApi } from "../api/rentals";
import type { LeaseDetail, LeaseSummary } from "../types/rental";

const OCCUPANT_RELATIONSHIPS = [
  "Spouse",
  "Child",
  "Son",
  "Daughter",
  "Sibling",
  "Parent",
] as const;

const MAX_MONEY = 100000000;

function getLocalTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getLeaseBadgeProps(status: string): {
  className: string;
  style?: React.CSSProperties;
} {
  const normalized = status.trim().toLowerCase();
  if (normalized === "expired") {
    return {
      className: "role-badge",
      style: {
        backgroundColor: "#374151",
        color: "#f9fafb",
      },
    };
  }
  if (normalized === "terminated" || normalized === "cancelled") {
    return {
      className: "role-badge role-admin",
    };
  }
  return {
    className: "role-badge role-tenant",
  };
}

export const LeasesPage: React.FC = () => {
  const { leaseId: routeLeaseId } = useParams<{ leaseId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isAdmin = user?.role === "Admin";
  const detectedUserName = getAuthUserName(user);
  const [userName, setUserName] = useState<string>(
    detectedUserName || sessionStorage.getItem("module3_username") || ""
  );

  const [leases, setLeases] = useState<LeaseSummary[]>([]);
  const [selectedLease, setSelectedLease] = useState<LeaseDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Admin edit lease form state
  const [editingLease, setEditingLease] = useState(false);
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editSecurityDeposit, setEditSecurityDeposit] = useState("0");
  const [editTerms, setEditTerms] = useState("");
  const [savingLease, setSavingLease] = useState(false);

  // Add occupant form state (Landlord / Admin only)
  const [fname, setFname] = useState("");
  const [lname, setLname] = useState("");
  const [relationship, setRelationship] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [submittingOccupant, setSubmittingOccupant] = useState(false);

  // Inline remove occupant confirmation state
  const [confirmRemoveNo, setConfirmRemoveNo] = useState<number | null>(null);
  const [removingNo, setRemovingNo] = useState<number | null>(null);

  // Inline terminate lease confirmation state
  const [confirmTerminate, setConfirmTerminate] = useState(false);
  const [terminatingLease, setTerminatingLease] = useState(false);

  const todayStr = getLocalTodayStr();
  const canManageRole = user?.role === "Landlord" || isAdmin;
  const canManageActiveLease = canManageRole && selectedLease?.status === "Active";
  const isAtMaxOccupants =
    selectedLease?.property.maxOccupants != null &&
    selectedLease.occupants.length >= selectedLease.property.maxOccupants;

  const minEditEndDate =
    editStartDate && editStartDate > todayStr ? editStartDate : todayStr;

  const fetchLeasesForCurrentUser = async (activeUserName: string): Promise<LeaseSummary[]> => {
    if (isAdmin) {
      return rentalsApi.getAllLeases();
    }
    return rentalsApi.getUserLeases(activeUserName.trim());
  };

  const loadLeaseDetail = async (id: number) => {
    setError("");
    setConfirmRemoveNo(null);
    setConfirmTerminate(false);
    setEditingLease(false);
    try {
      const detail = await rentalsApi.getLeaseById(id);
      setSelectedLease(detail);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load lease details."));
    }
  };

  const loadLeasesList = async (activeUserName: string) => {
    if (!isAdmin && !activeUserName.trim()) return;
    setLoading(true);
    setError("");
    try {
      const list = await fetchLeasesForCurrentUser(activeUserName);
      setLeases(list);

      if (routeLeaseId) {
        await loadLeaseDetail(Number(routeLeaseId));
      } else if (list.length > 0) {
        await loadLeaseDetail(list[0].leaseId);
      } else {
        setSelectedLease(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load leases."));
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
    if (isAdmin || userName.trim()) {
      void loadLeasesList(userName);
    } else if (routeLeaseId) {
      void loadLeaseDetail(Number(routeLeaseId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeLeaseId, detectedUserName, isAdmin]);

  const handleSaveUserName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    sessionStorage.setItem("module3_username", userName.trim());
    void loadLeasesList(userName.trim());
  };

  const handleStartEditLease = () => {
    if (!selectedLease || !isAdmin || selectedLease.status !== "Active") return;
    setError("");
    setSuccess("");
    setConfirmTerminate(false);
    setEditStartDate(selectedLease.startDate);
    setEditEndDate(selectedLease.endDate);
    setEditSecurityDeposit(String(selectedLease.securityDeposit ?? 0));
    setEditTerms(selectedLease.termsAndConditions || "");
    setEditingLease(true);
  };

  const handleSaveLeaseChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLease || !isAdmin || selectedLease.status !== "Active") return;
    setError("");
    setSuccess("");

    if (!editStartDate || !editEndDate || editEndDate <= editStartDate) {
      setError("End date must be after start date.");
      return;
    }

    if (editEndDate < todayStr) {
      setError("End date cannot be in the past for an active lease. Use Terminate Lease to end it early.");
      return;
    }

    const numericDeposit = editSecurityDeposit === "" ? 0 : Number(editSecurityDeposit);
    if (Number.isNaN(numericDeposit) || numericDeposit < 0 || numericDeposit > MAX_MONEY) {
      setError(`Security deposit must be between 0 and ${MAX_MONEY.toLocaleString()} EGP.`);
      return;
    }

    setSavingLease(true);
    try {
      const res = await rentalsApi.updateLease(selectedLease.leaseId, {
        startDate: editStartDate,
        endDate: editEndDate,
        securityDeposit: numericDeposit,
        termsAndConditions: editTerms.trim() || null,
      });
      setEditingLease(false);
      setSuccess(res.message || "Lease contract updated successfully.");
      await loadLeaseDetail(selectedLease.leaseId);
      const list = await fetchLeasesForCurrentUser(userName);
      setLeases(list);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to update lease contract."));
    } finally {
      setSavingLease(false);
    }
  };

  const handleAddOccupant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLease || !canManageActiveLease) return;
    setError("");
    setSuccess("");

    setSubmittingOccupant(true);
    try {
      await rentalsApi.addOccupant(selectedLease.leaseId, {
        userName: userName.trim(),
        fname: fname.trim(),
        lname: lname.trim(),
        relationship: relationship || null,
        dateOfBirth: dateOfBirth || null,
      });
      setSuccess("Occupant added successfully.");
      setFname("");
      setLname("");
      setRelationship("");
      setDateOfBirth("");
      await loadLeaseDetail(selectedLease.leaseId);
      if (isAdmin || userName.trim()) {
        const list = await fetchLeasesForCurrentUser(userName);
        setLeases(list);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to add occupant."));
    } finally {
      setSubmittingOccupant(false);
    }
  };

  const handleConfirmRemoveOccupant = async (occupantNo: number) => {
    if (!selectedLease || !canManageActiveLease) return;
    setError("");
    setSuccess("");
    setRemovingNo(occupantNo);
    try {
      await rentalsApi.removeOccupant(selectedLease.leaseId, occupantNo, userName.trim());
      setConfirmRemoveNo(null);
      setSuccess("Occupant removed successfully.");
      await loadLeaseDetail(selectedLease.leaseId);
      const list = await fetchLeasesForCurrentUser(userName);
      setLeases(list);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to remove occupant."));
    } finally {
      setRemovingNo(null);
    }
  };

  const handleConfirmTerminateLease = async () => {
    if (!selectedLease || !canManageActiveLease) return;
    setError("");
    setSuccess("");
    setTerminatingLease(true);
    try {
      const res = await rentalsApi.terminateLease(selectedLease.leaseId, userName.trim());
      setConfirmTerminate(false);
      setEditingLease(false);
      setSuccess(res.message || "Lease terminated successfully.");
      await loadLeaseDetail(selectedLease.leaseId);
      const list = await fetchLeasesForCurrentUser(userName);
      setLeases(list);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to terminate lease."));
    } finally {
      setTerminatingLease(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Lease Contracts &amp; Occupants</h1>
          <p className="subtitle">
            {isAdmin
              ? "Browse, view, update, and manage all lease contracts and occupants across the platform."
              : canManageRole
              ? "View contract details, manage registered occupants, or terminate active leases."
              : "View your contract details and registered lease occupants."}
          </p>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => void loadLeasesList(userName)}
          disabled={loading || (!isAdmin && !userName)}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {!isAdmin && !detectedUserName && (
        <form className="card toolbar" onSubmit={handleSaveUserName}>
          <input
            type="text"
            placeholder="Enter your exact UserName (e.g. ahmed_tenant)"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Load My Leases
          </button>
        </form>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid-two">
        {/* قائمة العقود */}
        <div className="card">
          <h2>{isAdmin ? `All Platform Leases (${leases.length})` : "My Leases"}</h2>
          <div className="review-list">
            {leases.length === 0 ? (
              <p className="subtitle">No lease contracts found yet.</p>
            ) : (
              leases.map((lease) => {
                const isExpired = lease.status.trim().toLowerCase() === "expired";
                const badgeProps = getLeaseBadgeProps(lease.status);

                return (
                  <div
                    key={lease.leaseId}
                    className="review-item"
                    style={{
                      cursor: "pointer",
                      borderColor:
                        selectedLease?.leaseId === lease.leaseId
                          ? "var(--accent, #2563eb)"
                          : isExpired
                          ? "#4b5563"
                          : undefined,
                    }}
                    onClick={() => {
                      setSuccess("");
                      navigate(`/leases/${lease.leaseId}`);
                      void loadLeaseDetail(lease.leaseId);
                    }}
                  >
                    <div className="review-top">
                      <strong>Lease #{lease.leaseId}</strong>
                      <span className={badgeProps.className} style={badgeProps.style}>
                        {lease.status}
                      </span>
                    </div>
                    <div>
                      {lease.propertyAddress} ({lease.propertyDistrict})
                    </div>
                    <div className="field-hint">
                      {lease.startDate} to {lease.endDate} • Occupants: {lease.occupantsCount}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* تفاصيل العقد المختار + التعديل + المرافقين */}
        <div className="card">
          {!selectedLease ? (
            <p className="subtitle">
              {canManageRole
                ? "Select a lease from the left to view details and manage occupants."
                : "Select a lease from the left to view contract details."}
            </p>
          ) : (
            <>
              {(() => {
                const selectedBadge = getLeaseBadgeProps(selectedLease.status);
                return (
                  <div className="review-top">
                    <h2>Lease #{selectedLease.leaseId}</h2>
                    <span className={selectedBadge.className} style={selectedBadge.style}>
                      {selectedLease.status}
                    </span>
                  </div>
                );
              })()}
              <p className="subtitle">
                {selectedLease.property.address}, {selectedLease.property.district}
              </p>

              <div className="form-row" style={{ marginBottom: "0.75rem" }}>
                <div>
                  <strong>Start Date:</strong> {selectedLease.startDate}
                </div>
                <div>
                  <strong>End Date:</strong> {selectedLease.endDate}
                </div>
                <div>
                  <strong>Monthly Rent:</strong>{" "}
                  {selectedLease.monthlyRent != null
                    ? `${selectedLease.monthlyRent.toLocaleString()} EGP`
                    : "—"}
                </div>
                <div>
                  <strong>Security Deposit:</strong>{" "}
                  {(selectedLease.securityDeposit ?? 0).toLocaleString()} EGP
                </div>
              </div>

              {selectedLease.termsAndConditions && (
                <div style={{ marginBottom: "1rem" }}>
                  <strong>Terms &amp; Conditions:</strong>
                  <p className="subtitle">{selectedLease.termsAndConditions}</p>
                </div>
              )}

              {canManageActiveLease && (
                <div style={{ marginBottom: "1rem" }}>
                  {confirmTerminate ? (
                    <div className="action-row">
                      <span className="field-hint">
                        End this lease early and mark the property Available?
                      </span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={terminatingLease}
                        onClick={() => void handleConfirmTerminateLease()}
                      >
                        {terminatingLease ? "Terminating..." : "Yes, Terminate"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={terminatingLease}
                        onClick={() => setConfirmTerminate(false)}
                      >
                        Keep Active
                      </button>
                    </div>
                  ) : (
                    <div className="action-row">
                      {isAdmin && !editingLease && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={handleStartEditLease}
                        >
                          Edit Lease
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          setEditingLease(false);
                          setConfirmTerminate(true);
                        }}
                      >
                        Terminate Lease
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isAdmin && editingLease && selectedLease.status === "Active" && (
                <form
                  className="form"
                  onSubmit={handleSaveLeaseChanges}
                  style={{
                    marginBottom: "1.25rem",
                    padding: "1rem",
                    border: "1px solid var(--accent, #2563eb)",
                    borderRadius: "8px",
                  }}
                >
                  <h3>Update Lease #{selectedLease.leaseId}</h3>

                  <div className="form-row">
                    <label>
                      Start Date
                      <input
                        type="date"
                        value={editStartDate}
                        onChange={(e) => setEditStartDate(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      End Date
                      <input
                        type="date"
                        min={minEditEndDate}
                        value={editEndDate}
                        onChange={(e) => setEditEndDate(e.target.value)}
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
                      value={editSecurityDeposit}
                      onChange={(e) => setEditSecurityDeposit(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Terms &amp; Conditions
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={editTerms}
                      onChange={(e) => setEditTerms(e.target.value)}
                      placeholder="Contract terms and conditions..."
                    />
                    <small className="field-hint">{editTerms.length}/1000 characters</small>
                  </label>

                  <div className="action-row">
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={savingLease}
                    >
                      {savingLease ? "Saving..." : "Save Lease Changes"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={savingLease}
                      onClick={() => setEditingLease(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <hr className="divider" />

              <h3>
                Registered Occupants ({selectedLease.occupants.length}
                {selectedLease.property.maxOccupants
                  ? ` / ${selectedLease.property.maxOccupants}`
                  : ""}
                )
              </h3>

              <div className="table-wrap" style={{ margin: "0.75rem 0 1.25rem" }}>
                {selectedLease.occupants.length === 0 ? (
                  <p className="subtitle">No co-occupants registered on this lease yet.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Name</th>
                        <th>Relationship</th>
                        <th>DOB</th>
                        {canManageActiveLease && <th>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLease.occupants.map((occ) => (
                        <tr key={occ.occupantNo}>
                          <td>{occ.occupantNo}</td>
                          <td>
                            {occ.fname} {occ.lname}
                          </td>
                          <td>{occ.relationship || "—"}</td>
                          <td>{occ.dateOfBirth || "—"}</td>
                          {canManageActiveLease && (
                            <td>
                              {confirmRemoveNo === occ.occupantNo ? (
                                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                  <button
                                    className="btn btn-danger btn-sm"
                                    disabled={removingNo === occ.occupantNo}
                                    onClick={() => void handleConfirmRemoveOccupant(occ.occupantNo)}
                                  >
                                    {removingNo === occ.occupantNo ? "Removing..." : "Yes, Remove"}
                                  </button>
                                  <button
                                    className="btn btn-outline btn-sm"
                                    disabled={removingNo === occ.occupantNo}
                                    onClick={() => setConfirmRemoveNo(null)}
                                  >
                                    Keep
                                  </button>
                                </div>
                              ) : (
                                <button
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setConfirmRemoveNo(occ.occupantNo)}
                                >
                                  Remove
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {canManageActiveLease && (
                <>
                  <h3>Add Occupant</h3>
                  {isAtMaxOccupants ? (
                    <p className="subtitle" style={{ marginTop: "0.5rem" }}>
                      Maximum occupant capacity ({selectedLease.property.maxOccupants}) has been
                      reached for this property.
                    </p>
                  ) : (
                    <form
                      className="form"
                      onSubmit={handleAddOccupant}
                      style={{ marginTop: "0.75rem" }}
                    >
                      <div className="form-row">
                        <label>
                          First Name
                          <input
                            type="text"
                            maxLength={50}
                            value={fname}
                            onChange={(e) => setFname(e.target.value)}
                            required
                          />
                        </label>
                        <label>
                          Last Name
                          <input
                            type="text"
                            maxLength={50}
                            value={lname}
                            onChange={(e) => setLname(e.target.value)}
                            required
                          />
                        </label>
                      </div>

                      <div className="form-row">
                        <label>
                          Relationship
                          <select
                            value={relationship}
                            onChange={(e) => setRelationship(e.target.value)}
                          >
                            <option value="">Select relationship (Optional)</option>
                            {OCCUPANT_RELATIONSHIPS.map((rel) => (
                              <option key={rel} value={rel}>
                                {rel}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Date of Birth
                          <input
                            type="date"
                            max={todayStr}
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                          />
                        </label>
                      </div>

                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={submittingOccupant}
                      >
                        {submittingOccupant ? "Adding..." : "Add Occupant"}
                      </button>
                    </form>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};