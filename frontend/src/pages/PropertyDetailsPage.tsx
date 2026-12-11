import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { propertiesApi } from "../api/properties";
import { viewingsApi } from "../api/viewings";
import { useAuth } from "../context/AuthContext";
import type { PropertyItem } from "../types/property";

function getStatusClass(status: string) {
    return `status-badge status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

export const PropertyDetailsPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const { user, isAuthenticated } = useAuth();

    const [property, setProperty] = useState<PropertyItem | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [viewingDate, setViewingDate] = useState("");
    const [viewingTime, setViewingTime] = useState("14:00");
    const [feedbackNotes, setFeedbackNotes] = useState("");
    const [booking, setBooking] = useState(false);
    const [bookingError, setBookingError] = useState("");
    const [bookingSuccess, setBookingSuccess] = useState("");

    const todayStr = new Date().toISOString().split("T")[0];

    useEffect(() => {
        if (!id) return;
        setLoading(true);
        setError("");
        propertiesApi
            .getById(Number(id))
            .then(setProperty)
            .catch((err: any) => {
                setError(err?.response?.data?.message || "Failed to load property details.");
            })
            .finally(() => setLoading(false));
    }, [id]);

    const handleBookViewing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!property) return;

        setBooking(true);
        setBookingError("");
        setBookingSuccess("");
        try {
            await viewingsApi.schedule({
                propertyId: property.propertyId,
                viewingDate,
                viewingTime,
                feedbackNotes: feedbackNotes.trim() || undefined,
            });
            setBookingSuccess("Viewing scheduled successfully! You can track it in My Viewings.");
            setViewingDate("");
            setFeedbackNotes("");
        } catch (err: any) {
            setBookingError(
                err?.response?.data?.message ||
                err?.response?.data?.title ||
                "Failed to schedule viewing."
            );
        } finally {
            setBooking(false);
        }
    };

    if (loading) {
        return (
            <div className="page-container">
                <p>Loading property details...</p>
            </div>
        );
    }

    if (error || !property) {
        return (
            <div className="page-container">
                <div className="alert alert-error">{error || "Property not found."}</div>
                <Link to="/properties" className="btn btn-outline">
                    ← Back to Properties
                </Link>
            </div>
        );
    }

    return (
        <div className="page-container">
            <div style={{ marginBottom: "1rem" }}>
                <Link to="/properties">← Back to Available Properties</Link>
            </div>

            <div className="grid-two">
                <div className="card">
                    <div className="property-card-top" style={{ marginBottom: "0.75rem" }}>
                        <span className="district-tag">{property.district}</span>
                        <span className={getStatusClass(property.status)}>{property.status}</span>
                    </div>

                    <h2 style={{ marginBottom: "0.4rem" }}>{property.address}</h2>
                    <div className="property-price" style={{ marginBottom: "1rem" }}>
                        {property.price.toLocaleString()} EGP <span>/ month</span>
                    </div>

                    <div className="spec-boxes">
                        <div className="spec-box">
                            <strong>{property.roomsCount}</strong>
                            <span>Rooms</span>
                        </div>
                        <div className="spec-box">
                            <strong>{property.bathroomsCount}</strong>
                            <span>Bathrooms</span>
                        </div>
                        <div className="spec-box">
                            <strong>{property.size} m²</strong>
                            <span>Size</span>
                        </div>
                        <div className="spec-box">
                            <strong>{property.maxOccupants ?? "—"}</strong>
                            <span>Max Occupants</span>
                        </div>
                    </div>

                    <hr className="divider" />

                    <h3>Description</h3>
                    <p style={{ marginTop: "0.4rem", color: "#475569" }}>
                        {property.description || "No description provided."}
                    </p>

                    <hr className="divider" />

                    <h3>Amenities ({property.amenities.length})</h3>
                    {property.amenities.length === 0 ? (
                        <p className="subtitle" style={{ marginTop: "0.4rem" }}>
                            No amenities listed for this property.
                        </p>
                    ) : (
                        <div className="amenity-pills" style={{ marginTop: "0.65rem" }}>
                            {property.amenities.map((a) => (
                                <span key={a.amenityId} className="amenity-pill" title={a.description || ""}>
                                    {a.name}
                                </span>
                            ))}
                        </div>
                    )}

                    <hr className="divider" />

                    <div className="profile-header" style={{ marginBottom: 0 }}>
                        <div>
                            <h3>Landlord</h3>
                            <p style={{ marginTop: "0.2rem" }}>
                                <strong>{property.landlordName}</strong>{" "}
                                <span className="field-hint">(@{property.landlordUserName})</span>
                            </p>
                            {property.landlordPhone && (
                                <p className="field-hint">Phone: {property.landlordPhone}</p>
                            )}
                            <div style={{ marginTop: "0.5rem" }}>
                                <Link to={`/users/${property.landlordId}`}>View Landlord Profile →</Link>
                            </div>
                        </div>
                        <div className="rating-box">
                            <div className="rating-score">★ {property.avgRating.toFixed(2)}</div>
                            <div className="rating-count">{property.reviewCount} property reviews</div>
                        </div>
                    </div>
                </div>

                <div className="card" style={{ alignSelf: "start" }}>
                    <h3>Schedule a Property Viewing</h3>
                    <p className="subtitle">Book an appointment to inspect this unit in person</p>

                    {!isAuthenticated ? (
                        <div>
                            <p style={{ marginBottom: "1rem", color: "#475569" }}>
                                Please log in as a <strong>Tenant</strong> to schedule a viewing.
                            </p>
                            <Link to="/login" className="btn btn-primary full-width" style={{ display: "block", textAlign: "center" }}>
                                Go to Login
                            </Link>
                        </div>
                    ) : user?.role !== "Tenant" ? (
                        <div className="alert" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                            Logged in as <strong>{user?.role}</strong>. Only Tenants can schedule property viewings.
                        </div>
                    ) : property.status !== "Available" ? (
                        <div className="alert alert-error">
                            This property is currently <strong>{property.status}</strong> and cannot be booked for viewing.
                        </div>
                    ) : (
                        <form onSubmit={handleBookViewing} className="form">
                            {bookingError && <div className="alert alert-error">{bookingError}</div>}
                            {bookingSuccess && (
                                <div className="alert alert-success">
                                    {bookingSuccess}{" "}
                                    <Link to="/my-viewings" style={{ fontWeight: 600 }}>
                                        View My Appointments
                                    </Link>
                                </div>
                            )}

                            <label>
                                Viewing Date
                                <input
                                    type="date"
                                    min={todayStr}
                                    required
                                    value={viewingDate}
                                    onChange={(e) => setViewingDate(e.target.value)}
                                />
                            </label>

                            <label>
                                Preferred Time
                                <input
                                    type="time"
                                    required
                                    value={viewingTime}
                                    onChange={(e) => setViewingTime(e.target.value)}
                                />
                            </label>

                            <label>
                                Notes (Optional)
                                <textarea
                                    rows={3}
                                    maxLength={500}
                                    placeholder="Any questions or timing preferences..."
                                    value={feedbackNotes}
                                    onChange={(e) => setFeedbackNotes(e.target.value)}
                                />
                            </label>

                            <button type="submit" className="btn btn-primary full-width" disabled={booking}>
                                {booking ? "Scheduling..." : "Confirm Viewing Appointment"}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
};