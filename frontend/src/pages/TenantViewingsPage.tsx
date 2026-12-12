import React, { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { viewingsApi } from "../api/viewings";
import type { PropertyViewing } from "../types/property";

interface PanelProps {
    onBrowseProperties?: () => void;
}

function getStatusClass(status: string) {
    return `status-badge status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

function getViewingKey(v: PropertyViewing) {
    return `${v.propertyId}-${v.tenantId}-${v.viewingDate}`;
}

export const TenantViewingsPanel: React.FC<PanelProps> = ({ onBrowseProperties }) => {
    const [viewings, setViewings] = useState<PropertyViewing[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [confirmCancelKey, setConfirmCancelKey] = useState<string | null>(null);
    const [cancellingKey, setCancellingKey] = useState<string | null>(null);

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
        void fetchMyViewings();
    }, []);

    const handleConfirmCancel = async (v: PropertyViewing) => {
        const key = getViewingKey(v);
        setError("");
        setSuccess("");
        setCancellingKey(key);
        try {
            await viewingsApi.updateStatus(v.propertyId, v.tenantId, v.viewingDate, {
                status: "Cancelled",
                feedbackNotes: "Cancelled by tenant.",
            });
            setConfirmCancelKey(null);
            setSuccess("Viewing cancelled successfully.");
            await fetchMyViewings();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to cancel viewing.");
        } finally {
            setCancellingKey(null);
        }
    };

    return (
        <div>
            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            <div className="card">
                <div className="page-header" style={{ marginBottom: "1rem" }}>
                    <div>
                        <h3>My Viewing Appointments</h3>
                        <p className="subtitle" style={{ margin: 0 }}>
                            Track or cancel your scheduled property visits.
                        </p>
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                        {onBrowseProperties && (
                            <button className="btn btn-primary" onClick={onBrowseProperties}>
                                + Schedule a Viewing
                            </button>
                        )}
                        <button
                            className="btn btn-outline"
                            onClick={() => void fetchMyViewings()}
                            disabled={loading}
                        >
                            {loading ? "Refreshing..." : "Refresh"}
                        </button>
                    </div>
                </div>

                {loading ? (
                    <p>Loading appointments...</p>
                ) : viewings.length === 0 ? (
                    <p className="subtitle" style={{ margin: 0 }}>
                        You haven't scheduled any property viewings yet. Open any available property to book one.
                    </p>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Property</th>
                                    <th>Landlord</th>
                                    <th>Date &amp; Time</th>
                                    <th>Status</th>
                                    <th>Notes</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {viewings.map((v) => {
                                    const key = getViewingKey(v);
                                    const isConfirming = confirmCancelKey === key;
                                    const isCancelling = cancellingKey === key;

                                    return (
                                        <tr key={key}>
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
                                                    isConfirming ? (
                                                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                            <button
                                                                className="btn btn-danger btn-sm"
                                                                disabled={isCancelling}
                                                                onClick={() => void handleConfirmCancel(v)}
                                                            >
                                                                {isCancelling ? "Cancelling..." : "Yes, Cancel"}
                                                            </button>
                                                            <button
                                                                className="btn btn-outline btn-sm"
                                                                disabled={isCancelling}
                                                                onClick={() => setConfirmCancelKey(null)}
                                                            >
                                                                Keep
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            className="btn btn-danger btn-sm"
                                                            onClick={() => setConfirmCancelKey(key)}
                                                        >
                                                            Cancel
                                                        </button>
                                                    )
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export const TenantViewingsPage: React.FC = () => {
    return <Navigate to="/properties?tab=viewings" replace />;
};