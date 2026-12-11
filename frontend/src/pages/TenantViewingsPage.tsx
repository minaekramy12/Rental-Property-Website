import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { viewingsApi } from "../api/viewings";
import type { PropertyViewing } from "../types/property";

function getStatusClass(status: string) {
    return `status-badge status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

export const TenantViewingsPage: React.FC = () => {
    const [viewings, setViewings] = useState<PropertyViewing[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const fetchMyViewings = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await viewingsApi.getMyViewings();
            setViewings(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load your viewings.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMyViewings();
    }, []);

    const handleCancelViewing = async (v: PropertyViewing) => {
        if (!window.confirm("Cancel this viewing appointment?")) return;
        setError("");
        setSuccess("");
        try {
            await viewingsApi.updateStatus(v.propertyId, v.tenantId, v.viewingDate, {
                status: "Cancelled",
                feedbackNotes: "Cancelled by tenant.",
            });
            setSuccess("Viewing cancelled successfully.");
            fetchMyViewings();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to cancel viewing.");
        }
    };

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h2>My Viewing Appointments</h2>
                    <p className="subtitle">Track your scheduled property visits</p>
                </div>
                <Link to="/properties" className="btn btn-primary">
                    Browse Properties
                </Link>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            <div className="card">
                {loading ? (
                    <p>Loading appointments...</p>
                ) : viewings.length === 0 ? (
                    <p className="subtitle" style={{ margin: 0 }}>
                        You haven't scheduled any property viewings yet.
                    </p>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Property</th>
                                    <th>Landlord</th>
                                    <th>Date & Time</th>
                                    <th>Status</th>
                                    <th>Notes</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {viewings.map((v) => (
                                    <tr key={`${v.propertyId}-${v.tenantId}-${v.viewingDate}`}>
                                        <td>
                                            <Link to={`/properties/${v.propertyId}`}>{v.propertyAddress}</Link>
                                            <div className="field-hint">
                                                {v.propertyDistrict} • {v.propertyPrice.toLocaleString()} EGP/mo
                                            </div>
                                        </td>
                                        <td>
                                            <Link to={`/users/${v.landlordId}`}>{v.landlordName}</Link>
                                            {v.landlordPhone && <div className="field-hint">{v.landlordPhone}</div>}
                                        </td>
                                        <td>
                                            {v.viewingDate}
                                            <div className="field-hint">{v.viewingTime}</div>
                                        </td>
                                        <td>
                                            <span className={getStatusClass(v.status)}>{v.status}</span>
                                        </td>
                                        <td>{v.feedbackNotes || "—"}</td>
                                        <td>
                                            {v.status === "Scheduled" ? (
                                                <button
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => handleCancelViewing(v)}
                                                >
                                                    Cancel
                                                </button>
                                            ) : (
                                                "—"
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};