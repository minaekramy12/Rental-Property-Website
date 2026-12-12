import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { amenitiesApi, propertiesApi } from "../api/properties";
import { viewingsApi } from "../api/viewings";
import { ApplicationsPanel } from "../components/ApplicationsPanel";
import type {
    Amenity,
    PropertyItem,
    PropertyStatus,
    PropertyViewing,
    ViewingStatus,
} from "../types/property";

type LandlordTab = "properties" | "viewings" | "applications";

function getStatusClass(status: string) {
    return `status-badge status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

const emptyForm = {
    address: "",
    district: "",
    roomsCount: "3",
    bathroomsCount: "2",
    size: "120",
    price: "15000",
    maxOccupants: "4",
    status: "Available" as PropertyStatus,
    description: "",
    amenityIds: [] as number[],
};

export const LandlordPropertiesPage: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get("tab");
    const activeTab: LandlordTab =
        tabParam === "viewings" || tabParam === "applications" ? tabParam : "properties";

    // Properties state
    const [properties, setProperties] = useState<PropertyItem[]>([]);
    const [amenities, setAmenities] = useState<Amenity[]>([]);
    const [loadingProps, setLoadingProps] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingProperty, setEditingProperty] = useState<PropertyItem | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);

    // Viewings state
    const [viewings, setViewings] = useState<PropertyViewing[]>([]);
    const [loadingViewings, setLoadingViewings] = useState(false);
    const [viewingStatusFilter, setViewingStatusFilter] = useState("");
    const [editingViewingKey, setEditingViewingKey] = useState<string | null>(null);
    const [viewingEditStatus, setViewingEditStatus] = useState<ViewingStatus>("Completed");
    const [viewingEditNotes, setViewingEditNotes] = useState("");

    const setActiveTab = (tab: LandlordTab) => {
        setError("");
        setSuccess("");
        if (tab === "properties") {
            setSearchParams({});
        } else {
            setSearchParams({ tab });
        }
    };

    const fetchProperties = async () => {
        setLoadingProps(true);
        setError("");
        try {
            const data = await propertiesApi.getMyProperties();
            setProperties(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load your properties.");
        } finally {
            setLoadingProps(false);
        }
    };

    const fetchViewings = async () => {
        setLoadingViewings(true);
        setError("");
        try {
            const data = await viewingsApi.getLandlordViewings(viewingStatusFilter || undefined);
            setViewings(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load viewing requests.");
        } finally {
            setLoadingViewings(false);
        }
    };

    useEffect(() => {
        amenitiesApi.getAll().then(setAmenities).catch(() => { });
        if (activeTab !== "properties") {
            fetchProperties();
        }
    }, []);

    useEffect(() => {
        if (activeTab === "properties") {
            fetchProperties();
        }
    }, [activeTab]);

    useEffect(() => {
        if (activeTab === "viewings") {
            fetchViewings();
        }
    }, [activeTab, viewingStatusFilter]);

    const toggleAmenity = (amenityId: number) => {
        setForm((prev) => ({
            ...prev,
            amenityIds: prev.amenityIds.includes(amenityId)
                ? prev.amenityIds.filter((id) => id !== amenityId)
                : [...prev.amenityIds, amenityId],
        }));
    };

    const openCreateForm = () => {
        setEditingProperty(null);
        setForm(emptyForm);
        setShowForm(true);
        setError("");
        setSuccess("");
    };

    const openEditForm = (p: PropertyItem) => {
        setEditingProperty(p);
        setForm({
            address: p.address,
            district: p.district,
            roomsCount: String(p.roomsCount),
            bathroomsCount: String(p.bathroomsCount),
            size: String(p.size),
            price: String(p.price),
            maxOccupants: p.maxOccupants ? String(p.maxOccupants) : "",
            status: p.status,
            description: p.description || "",
            amenityIds: p.amenities.map((a) => a.amenityId),
        });
        setShowForm(true);
        setError("");
        setSuccess("");
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const isEditingRented = editingProperty?.status === "Rented";
    const isEditingInactive = editingProperty?.status === "Inactive";
    const isMaxOccupantsLockedUnlimited = isEditingRented && editingProperty?.maxOccupants == null;
    const minAllowedMaxOccupants =
        isEditingRented && editingProperty?.maxOccupants != null
            ? editingProperty.maxOccupants
            : 1;
    const canChangeStatus =
        editingProperty &&
        editingProperty.status !== "Pending Approval" &&
        editingProperty.status !== "Rented";

    const handleSaveProperty = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setSuccess("");

        const parsedMaxOccupants = form.maxOccupants ? Number(form.maxOccupants) : null;

        if (isEditingRented && editingProperty) {
            if (editingProperty.maxOccupants == null && parsedMaxOccupants != null) {
                setError("Cannot add a Max Occupants limit while this property is rented.");
                return;
            }
            if (
                editingProperty.maxOccupants != null &&
                parsedMaxOccupants != null &&
                parsedMaxOccupants < editingProperty.maxOccupants
            ) {
                setError(
                    `Cannot lower Max Occupants below ${editingProperty.maxOccupants} while this property is rented.`
                );
                return;
            }
        }

        setSaving(true);
        try {
            const basePayload =
                isEditingRented && editingProperty
                    ? {
                          address: editingProperty.address,
                          district: editingProperty.district,
                          roomsCount: editingProperty.roomsCount,
                          bathroomsCount: editingProperty.bathroomsCount,
                          size: editingProperty.size,
                          price: editingProperty.price,
                          maxOccupants: isMaxOccupantsLockedUnlimited ? null : parsedMaxOccupants,
                          description: form.description.trim() || null,
                          amenityIds: form.amenityIds,
                      }
                    : {
                          address: form.address,
                          district: form.district,
                          roomsCount: Number(form.roomsCount),
                          bathroomsCount: Number(form.bathroomsCount),
                          size: Number(form.size),
                          price: Number(form.price),
                          maxOccupants: parsedMaxOccupants,
                          description: form.description.trim() || null,
                          amenityIds: form.amenityIds,
                      };

            if (editingProperty) {
                const isResubmitting =
                    editingProperty.status === "Inactive" && form.status === "Pending Approval";

                await propertiesApi.update(editingProperty.propertyId, {
                    ...basePayload,
                    status: canChangeStatus ? form.status : undefined,
                });
                setSuccess(
                    isResubmitting
                        ? "Property updated and resubmitted for Admin approval."
                        : "Property updated successfully."
                );
            } else {
                await propertiesApi.create(basePayload);
                setSuccess("Property created and sent for Admin approval.");
            }

            setShowForm(false);
            setEditingProperty(null);
            setForm(emptyForm);
            fetchProperties();
        } catch (err: any) {
            setError(
                err?.response?.data?.message ||
                err?.response?.data?.title ||
                "Failed to save property."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteProperty = async (id: number) => {
        if (!window.confirm("Are you sure you want to delete this property?")) return;
        setError("");
        setSuccess("");
        try {
            await propertiesApi.remove(id);
            setSuccess("Property deleted successfully.");
            fetchProperties();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to delete property.");
        }
    };

    const startEditViewing = (v: PropertyViewing) => {
        const key = `${v.propertyId}-${v.tenantId}-${v.viewingDate}`;
        setEditingViewingKey(key);
        setViewingEditStatus(v.status);
        setViewingEditNotes(v.feedbackNotes || "");
    };

    const handleUpdateViewing = async (v: PropertyViewing) => {
        setError("");
        setSuccess("");
        try {
            await viewingsApi.updateStatus(v.propertyId, v.tenantId, v.viewingDate, {
                status: viewingEditStatus,
                feedbackNotes: viewingEditNotes,
            });
            setEditingViewingKey(null);
            setSuccess("Viewing appointment updated.");
            fetchViewings();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to update viewing.");
        }
    };

    const lockedFieldStyle: React.CSSProperties | undefined = isEditingRented
        ? { opacity: 0.65, cursor: "not-allowed" }
        : undefined;

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h2>Landlord Dashboard</h2>
                    <p className="subtitle">
                        Manage your listed properties, viewing requests, and incoming rental applications
                    </p>
                </div>
                {activeTab === "properties" && (
                    <button
                        className="btn btn-primary"
                        onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
                    >
                        {showForm ? "Close Form" : "+ Add Property"}
                    </button>
                )}
            </div>

            <div className="tabs">
                <button
                    className={`tab-btn ${activeTab === "properties" ? "active" : ""}`}
                    onClick={() => setActiveTab("properties")}
                >
                    My Properties ({properties.length})
                </button>
                <button
                    className={`tab-btn ${activeTab === "viewings" ? "active" : ""}`}
                    onClick={() => setActiveTab("viewings")}
                >
                    Viewing Requests
                </button>
                <button
                    className={`tab-btn ${activeTab === "applications" ? "active" : ""}`}
                    onClick={() => setActiveTab("applications")}
                >
                    Incoming Applications
                </button>
            </div>

            {activeTab !== "applications" && error && <div className="alert alert-error">{error}</div>}
            {activeTab !== "applications" && success && <div className="alert alert-success">{success}</div>}

            {activeTab === "properties" && (
                <>
                    {showForm && (
                        <div className="card" style={{ marginBottom: "1.5rem" }}>
                            <h3 style={{ marginBottom: "1rem" }}>
                                {editingProperty ? `Edit Property #${editingProperty.propertyId}` : "Add New Property"}
                            </h3>

                            {isEditingRented && (
                                <div
                                    className="alert"
                                    style={{
                                        background: "var(--accent-soft-bg)",
                                        color: "var(--accent-soft-text)",
                                        border: "1px solid var(--accent-soft-border)",
                                    }}
                                >
                                    This property is currently <strong>Rented</strong>. Core specs (address,
                                    district, price, size, rooms, and bathrooms) are locked until the lease
                                    ends. You can still update the description, amenities, or increase Max
                                    Occupants.
                                </div>
                            )}

                            <form onSubmit={handleSaveProperty} className="form">
                                <div className="form-row">
                                    <label>
                                        Address
                                        <input
                                            required
                                            maxLength={255}
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            placeholder="15 Nile St, Unit 501, Maadi"
                                            value={form.address}
                                            onChange={(e) => setForm({ ...form, address: e.target.value })}
                                        />
                                    </label>
                                    <label>
                                        District
                                        <input
                                            required
                                            maxLength={100}
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            placeholder="Maadi"
                                            value={form.district}
                                            onChange={(e) => setForm({ ...form, district: e.target.value })}
                                        />
                                    </label>
                                </div>

                                <div className="form-row">
                                    <label>
                                        Monthly Price (EGP)
                                        <input
                                            type="number"
                                            min={1}
                                            max={100000000}
                                            step="0.01"
                                            required
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            value={form.price}
                                            onChange={(e) => setForm({ ...form, price: e.target.value })}
                                        />
                                    </label>
                                    <label>
                                        Size (m²)
                                        <input
                                            type="number"
                                            min={1}
                                            max={100000}
                                            step="0.5"
                                            required
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            value={form.size}
                                            onChange={(e) => setForm({ ...form, size: e.target.value })}
                                        />
                                    </label>
                                </div>

                                <div className="form-row">
                                    <label>
                                        Rooms
                                        <input
                                            type="number"
                                            min={1}
                                            max={50}
                                            required
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            value={form.roomsCount}
                                            onChange={(e) => setForm({ ...form, roomsCount: e.target.value })}
                                        />
                                    </label>
                                    <label>
                                        Bathrooms
                                        <input
                                            type="number"
                                            min={1}
                                            max={30}
                                            required
                                            disabled={isEditingRented}
                                            style={lockedFieldStyle}
                                            value={form.bathroomsCount}
                                            onChange={(e) => setForm({ ...form, bathroomsCount: e.target.value })}
                                        />
                                    </label>
                                </div>

                                <div className="form-row">
                                    <label>
                                        Max Occupants (Optional)
                                        <input
                                            type="number"
                                            min={minAllowedMaxOccupants}
                                            max={100}
                                            disabled={isMaxOccupantsLockedUnlimited}
                                            style={
                                                isMaxOccupantsLockedUnlimited
                                                    ? { opacity: 0.65, cursor: "not-allowed" }
                                                    : undefined
                                            }
                                            placeholder={
                                                isMaxOccupantsLockedUnlimited ? "Unlimited (locked while rented)" : ""
                                            }
                                            value={form.maxOccupants}
                                            onChange={(e) => setForm({ ...form, maxOccupants: e.target.value })}
                                        />
                                        {isEditingRented && editingProperty?.maxOccupants != null && (
                                            <span className="field-hint">
                                                Minimum {editingProperty.maxOccupants} while rented (or clear for unlimited).
                                            </span>
                                        )}
                                    </label>
                                    {canChangeStatus && (
                                        <label>
                                            Status
                                            <select
                                                value={form.status}
                                                onChange={(e) => setForm({ ...form, status: e.target.value as PropertyStatus })}
                                            >
                                                {isEditingInactive ? (
                                                    <>
                                                        <option value="Inactive">Inactive</option>
                                                        <option value="Pending Approval">Resubmit for Admin Approval</option>
                                                    </>
                                                ) : (
                                                    <>
                                                        <option value="Available">Available</option>
                                                        <option value="Under Maintenance">Under Maintenance</option>
                                                        <option value="Inactive">Inactive</option>
                                                    </>
                                                )}
                                            </select>
                                        </label>
                                    )}
                                </div>

                                <label>
                                    Description
                                    <textarea
                                        rows={3}
                                        maxLength={500}
                                        placeholder="Describe the apartment, floor, view, finishing..."
                                        value={form.description}
                                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    />
                                </label>

                                <div>
                                    <span style={{ fontSize: "0.88rem", fontWeight: 500, display: "block", marginBottom: "0.5rem" }}>
                                        Amenities
                                    </span>
                                    <div className="amenity-checkbox-grid">
                                        {amenities.map((a) => (
                                            <label key={a.amenityId} className="checkbox-item">
                                                <input
                                                    type="checkbox"
                                                    checked={form.amenityIds.includes(a.amenityId)}
                                                    onChange={() => toggleAmenity(a.amenityId)}
                                                />
                                                <span>{a.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                <div className="action-row">
                                    <button type="submit" className="btn btn-primary" disabled={saving}>
                                        {saving ? "Saving..." : editingProperty ? "Save Changes" : "Create Property"}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-outline"
                                        onClick={() => setShowForm(false)}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    <div className="card">
                        {loadingProps ? (
                            <p>Loading your properties...</p>
                        ) : properties.length === 0 ? (
                            <p className="subtitle" style={{ margin: 0 }}>
                                You have not listed any properties yet. Click "+ Add Property" to get started.
                            </p>
                        ) : (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Address</th>
                                            <th>District</th>
                                            <th>Price</th>
                                            <th>Specs</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {properties.map((p) => (
                                            <tr key={p.propertyId}>
                                                <td>#{p.propertyId}</td>
                                                <td>
                                                    <Link to={`/properties/${p.propertyId}`}>{p.address}</Link>
                                                </td>
                                                <td>{p.district}</td>
                                                <td>{p.price.toLocaleString()} EGP</td>
                                                <td>
                                                    {p.roomsCount}R / {p.bathroomsCount}B / {p.size}m²
                                                </td>
                                                <td>
                                                    <span className={getStatusClass(p.status)}>{p.status}</span>
                                                </td>
                                                <td>
                                                    <div className="action-row">
                                                        <button
                                                            className="btn btn-outline btn-sm"
                                                            onClick={() => openEditForm(p)}
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            className="btn btn-danger btn-sm"
                                                            onClick={() => handleDeleteProperty(p.propertyId)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            {activeTab === "viewings" && (
                <div className="card">
                    <div className="toolbar">
                        <select
                            value={viewingStatusFilter}
                            onChange={(e) => setViewingStatusFilter(e.target.value)}
                        >
                            <option value="">All Statuses</option>
                            <option value="Scheduled">Scheduled</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                            <option value="No-Show">No-Show</option>
                        </select>
                        <button className="btn btn-outline" onClick={fetchViewings}>
                            Refresh
                        </button>
                    </div>

                    {loadingViewings ? (
                        <p>Loading viewing requests...</p>
                    ) : viewings.length === 0 ? (
                        <p className="subtitle" style={{ margin: 0 }}>
                            No viewing requests found.
                        </p>
                    ) : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Property</th>
                                        <th>Tenant</th>
                                        <th>Date & Time</th>
                                        <th>Status</th>
                                        <th>Feedback Notes</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {viewings.map((v) => {
                                        const key = `${v.propertyId}-${v.tenantId}-${v.viewingDate}`;
                                        const isEditing = editingViewingKey === key;

                                        return (
                                            <tr key={key}>
                                                <td>
                                                    <Link to={`/properties/${v.propertyId}`}>{v.propertyAddress}</Link>
                                                    <div className="field-hint">{v.propertyDistrict}</div>
                                                </td>
                                                <td>
                                                    <Link to={`/users/${v.tenantId}`}>{v.tenantName}</Link>
                                                    {v.tenantPhone && <div className="field-hint">{v.tenantPhone}</div>}
                                                </td>
                                                <td>
                                                    {v.viewingDate}
                                                    <div className="field-hint">{v.viewingTime}</div>
                                                </td>
                                                <td>
                                                    {isEditing ? (
                                                        <select
                                                            value={viewingEditStatus}
                                                            onChange={(e) =>
                                                                setViewingEditStatus(e.target.value as ViewingStatus)
                                                            }
                                                        >
                                                            <option value="Scheduled">Scheduled</option>
                                                            <option value="Completed">Completed</option>
                                                            <option value="Cancelled">Cancelled</option>
                                                            <option value="No-Show">No-Show</option>
                                                        </select>
                                                    ) : (
                                                        <span className={getStatusClass(v.status)}>{v.status}</span>
                                                    )}
                                                </td>
                                                <td>
                                                    {isEditing ? (
                                                        <input
                                                            value={viewingEditNotes}
                                                            onChange={(e) => setViewingEditNotes(e.target.value)}
                                                            placeholder="Feedback notes..."
                                                        />
                                                    ) : (
                                                        v.feedbackNotes || "—"
                                                    )}
                                                </td>
                                                <td>
                                                    {isEditing ? (
                                                        <div className="action-row">
                                                            <button
                                                                className="btn btn-primary btn-sm"
                                                                onClick={() => handleUpdateViewing(v)}
                                                            >
                                                                Save
                                                            </button>
                                                            <button
                                                                className="btn btn-outline btn-sm"
                                                                onClick={() => setEditingViewingKey(null)}
                                                            >
                                                                Cancel
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            className="btn btn-outline btn-sm"
                                                            onClick={() => startEditViewing(v)}
                                                        >
                                                            Update
                                                        </button>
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
            )}

            {activeTab === "applications" && <ApplicationsPanel />}
        </div>
    );
};