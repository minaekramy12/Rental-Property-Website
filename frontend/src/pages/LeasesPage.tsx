import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { extractErrorMessage, getAuthUserName, rentalsApi } from "../api/rentals";
import type { LeaseDetail, LeaseSummary } from "../types/rental";

export const LeasesPage: React.FC = () => {
  const { leaseId: routeLeaseId } = useParams<{ leaseId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const detectedUserName = getAuthUserName(user);
  const [userName, setUserName] = useState<string>(
    detectedUserName || sessionStorage.getItem("module3_username") || ""
  );

  const [leases, setLeases] = useState<LeaseSummary[]>([]);
  const [selectedLease, setSelectedLease] = useState<LeaseDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Add occupant form state
  const [fname, setFname] = useState("");
  const [lname, setLname] = useState("");
  const [relationship, setRelationship] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const loadLeaseDetail = async (id: number) => {
    setError("");
    try {
      const detail = await rentalsApi.getLeaseById(id);
      setSelectedLease(detail);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load lease details."));
    }
  };

  const loadLeasesList = async (activeUserName: string) => {
    if (!activeUserName.trim()) return;
    setLoading(true);
    setError("");
    try {
      const list = await rentalsApi.getUserLeases(activeUserName.trim());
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
    if (userName.trim()) {
      void loadLeasesList(userName);
    } else if (routeLeaseId) {
      void loadLeaseDetail(Number(routeLeaseId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeLeaseId]);

  const handleSaveUserName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    sessionStorage.setItem("module3_username", userName.trim());
    void loadLeasesList(userName.trim());
  };

  const handleAddOccupant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLease) return;
    setError("");
    setSuccess("");

    if (!userName.trim()) {
      setError("Please enter your UserName first.");
      return;
    }

    try {
      await rentalsApi.addOccupant(selectedLease.leaseId, {
        userName: userName.trim(),
        fname: fname.trim(),
        lname: lname.trim(),
        relationship: relationship.trim() || null,
        dateOfBirth: dateOfBirth || null,
      });
      setSuccess("Occupant added successfully.");
      setFname("");
      setLname("");
      setRelationship("");
      setDateOfBirth("");
      await loadLeaseDetail(selectedLease.leaseId);
      if (userName.trim()) {
        const list = await rentalsApi.getUserLeases(userName.trim());
        setLeases(list);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to add occupant."));
    }
  };

  const handleRemoveOccupant = async (occupantNo: number) => {
    if (!selectedLease || !userName.trim()) return;
    setError("");
    setSuccess("");
    try {
      await rentalsApi.removeOccupant(selectedLease.leaseId, occupantNo, userName.trim());
      setSuccess("Occupant removed successfully.");
      await loadLeaseDetail(selectedLease.leaseId);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to remove occupant."));
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Lease Contracts &amp; Occupants</h1>
          <p className="subtitle">View contract details and manage lease occupants.</p>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => void loadLeasesList(userName)}
          disabled={loading || !userName}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {!detectedUserName && (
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
          <h2>My Leases</h2>
          <div className="review-list">
            {leases.length === 0 ? (
              <p className="subtitle">No lease contracts found yet.</p>
            ) : (
              leases.map((lease) => (
                <div
                  key={lease.leaseId}
                  className="review-item"
                  style={{
                    cursor: "pointer",
                    borderColor: selectedLease?.leaseId === lease.leaseId ? "#2563eb" : undefined,
                  }}
                  onClick={() => {
                    navigate(`/leases/${lease.leaseId}`);
                    void loadLeaseDetail(lease.leaseId);
                  }}
                >
                  <div className="review-top">
                    <strong>Lease #{lease.leaseId}</strong>
                    <span className="role-badge role-tenant">{lease.status}</span>
                  </div>
                  <div>{lease.propertyAddress} ({lease.propertyDistrict})</div>
                  <div className="field-hint">
                    {lease.startDate} to {lease.endDate} • Occupants: {lease.occupantsCount}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* تفاصيل العقد المختار + المرافقين */}
        <div className="card">
          {!selectedLease ? (
            <p className="subtitle">Select a lease from the left to view details and add occupants.</p>
          ) : (
            <>
              <div className="review-top">
                <h2>Lease #{selectedLease.leaseId}</h2>
                <span className="role-badge role-tenant">{selectedLease.status}</span>
              </div>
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
                  <strong>Monthly Rent:</strong> {selectedLease.monthlyRent ?? "-"}
                </div>
                <div>
                  <strong>Security Deposit:</strong> {selectedLease.securityDeposit ?? 0}
                </div>
              </div>

              {selectedLease.termsAndConditions && (
                <div style={{ marginBottom: "1rem" }}>
                  <strong>Terms &amp; Conditions:</strong>
                  <p className="subtitle">{selectedLease.termsAndConditions}</p>
                </div>
              )}

              <hr className="divider" />

              <h3>
                Occupants ({selectedLease.occupants.length}
                {selectedLease.property.maxOccupants
                  ? ` / ${selectedLease.property.maxOccupants}`
                  : ""}
                )
              </h3>

              <div className="table-wrap" style={{ margin: "0.75rem 0 1.25rem" }}>
                {selectedLease.occupants.length === 0 ? (
                  <p className="subtitle">No occupants added yet.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Name</th>
                        <th>Relationship</th>
                        <th>DOB</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLease.occupants.map((occ) => (
                        <tr key={occ.occupantNo}>
                          <td>{occ.occupantNo}</td>
                          <td>
                            {occ.fname} {occ.lname}
                          </td>
                          <td>{occ.relationship || "-"}</td>
                          <td>{occ.dateOfBirth || "-"}</td>
                          <td>
                            <button
                              className="btn btn-outline"
                              onClick={() => void handleRemoveOccupant(occ.occupantNo)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <h3>Add Occupant</h3>
              <form className="form" onSubmit={handleAddOccupant} style={{ marginTop: "0.75rem" }}>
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
                    <input
                      type="text"
                      maxLength={50}
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      placeholder="e.g. Spouse, Brother, Roommate"
                    />
                  </label>
                  <label>
                    Date of Birth
                    <input
                      type="date"
                      max={new Date().toISOString().split("T")[0]}
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                    />
                  </label>
                </div>

                <button type="submit" className="btn btn-primary">
                  Add Occupant
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};