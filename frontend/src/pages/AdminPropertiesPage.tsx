import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { amenitiesApi, propertiesApi } from "../api/properties";
import { viewingsApi } from "../api/viewings";
import type {
    Amenity,
    PropertyItem,
    PropertyStatus,
    PropertyViewing,
} from "../types/property";

function getStatusClass(status: string) {
    return `status-badge status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

export const AdminPropertiesPage: React.FC = () => {
    const [activeTab, setActiveTab] = useState<"properties" | "amenities" | "viewings">("properties");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Properties state
    const [properties, setProperties] = useState<PropertyItem[]>([]);
    const [statusFilter, setStatusFilter] = useState("");
    const [search, setSearch] = useState("");
    const [loadingProps, setLoadingProps] = useState(true);

    // Amenities state
    const [amenities, setAmenities] = useState<Amenity[]>([]);
    const [loadingAmenities, setLoadingAmenities] = useState(false);
    const [editingAmenity, setEditingAmenity] = useState<Amenity | null>(null);
    const [amenityName, setAmenityName] = useState("");
    const [amenityDesc, setAmenityDesc] = useState("");

    // Viewings state
    const [viewings, setViewings] = useState<PropertyViewing[]>([]);
    const [viewingFilter, setViewingFilter] = useState("");
    const [loadingViewings, setLoadingViewings] = useState(false);

    const fetchProperties = async () => {
        setLoadingProps(true);
        setError("");
        try {
            const data = await propertiesApi.getAllAdmin({
                status: statusFilter || undefined,
                search: search.trim() || undefined,
            });
            setProperties(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load properties.");
        } finally {
            setLoadingProps(false);
        }
    };

    const fetchAmenities = async () => {
        setLoadingAmenities(true);
        setError("");
        try {
            const data = await amenitiesApi.getAll();
            setAmenities(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load amenities.");
        } finally {
            setLoadingAmenities(false);
        }
    };

    const fetchViewings = async () => {
        setLoadingViewings(true);
        setError("");
        try {
            const data = await viewingsApi.getAllAdmin(viewingFilter || undefined);
            setViewings(data);
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load viewings.");
        } finally {
            setLoadingViewings(false);
        }
    };

    useEffect(() => {
        if (activeTab === "properties") fetchProperties();
    }, [activeTab, statusFilter]);

    useEffect(() => {
        if (activeTab === "amenities") fetchAmenities();
    }, [activeTab]);

    useEffect(() => {
        if (activeTab === "viewings") fetchViewings();
    }, [activeTab, viewingFilter]);

    const handleStatusChange = async (
        id: number,
        status: PropertyStatus,
        customAction?: string
    ) => {
        setError("");
        setSuccess("");
        try {
            const updated = await propertiesApi.updateStatus(id, status);
            if (status === "Available" && updated.status === "Rented") {
                setSuccess(
                    `Property #${id} reactivated as "Rented" because it has an active lease.`
                );
            } else if (customAction) {
                setSuccess(`Property #${id} ${customAction}.`);
            } else {
                setSuccess(`Property #${id} status updated to "${updated.status}".`);
            }
            fetchProperties();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to update property status.");
        }
    };

    const handleDeleteProperty = async (id: number) => {
        if (!window.confirm(`Delete property #${id}?`)) return;
        setError("");
        setSuccess("");
        try {
            await propertiesApi.remove(id);
            setSuccess(`Property #${id} deleted.`);
            fetchProperties();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to delete property.");
        }
    };

    const handleSaveAmenity = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setSuccess("");
        try {
            if (editingAmenity) {
                await amenitiesApi.update(editingAmenity.amenityId, {
                    name: amenityName,
                    description: amenityDesc || null,
                });
                setSuccess("Amenity updated.");
            } else {
                await amenitiesApi.create({
                    name: amenityName,
                    description: amenityDesc || null,
                });
                setSuccess("Amenity created.");
            }
            setEditingAmenity(null);
            setAmenityName("");
            setAmenityDesc("");
            fetchAmenities();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to save amenity.");
        }
    };

    const handleDeleteAmenity = async (id: number) => {
        if (!window.confirm("Delete this amenity?")) return;
        setError("");
        setSuccess("");
        try {
            await amenitiesApi.remove(id);
            setSuccess("Amenity deleted.");
            fetchAmenities();
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to delete amenity.");
        }
    };

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h2>Property & Marketplace Admin</h2>
                    <p className="subtitle">Approve listings, manage amenities, and monitor viewings</p>
                </div>
            </div>

            <div className="tabs">
                <button
                    className={`tab-btn ${activeTab === "properties" ? "active" : ""}`}
                    onClick={() => setActiveTab("properties")}
                >
                    Properties Approval
                </button>
                <button
                    className={`tab-btn ${activeTab === "amenities" ? "active" : ""}`}
                    onClick={() => setActiveTab("amenities")}
                >
                    Manage Amenities
                </button>
                <button
                    className={`tab-btn ${activeTab === "viewings" ? "active" : ""}`}
                    onClick={() => setActiveTab("viewings")}
                >
                    All Viewings
                </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            {activeTab === "properties" && (
                <div className="card">
                    <div className="toolbar">
                        <input
                            placeholder="Search address, district, or landlord..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && fetchProperties()}
                        />
                        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                            <option value="">All Statuses</option>
                            <option value="Pending Approval">Pending Approval</option>
                            <option value="Available">Available</option>
                            <option value="Rented">Rented</option>
                            <option value="Under Maintenance">Under Maintenance</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                        <button className="btn btn-outline" onClick={fetchProperties}>
                            Search
                        </button>
                    </div>

                    {loadingProps ? (
                        <p>Loading properties...</p>
                    ) : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Property</th>
                                        <th>Landlord</th>
                                        <th>Price</th>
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
                                                <div className="field-hint">{p.district}</div>
                                            </td>
                                            <td>
                                                <Link to={`/users/${p.landlordId}`}>{p.landlordName}</Link>
                                            </td>
                                            <td>{p.price.toLocaleString()} EGP</td>
                                            <td>
                                                <span className={getStatusClass(p.status)}>{p.status}</span>
                                            </td>
                                            <td>
                                                <div className="action-row">
                                                    {p.status === "Pending Approval" ? (
                                                        <>
                                                            <button
                                                                className="btn btn-success btn-sm"
                                                                onClick={() =>
                                                                    handleStatusChange(p.propertyId, "Available", "approved")
                                                                }
                                                            >
                                                                Approve
                                                            </button>
                                                            <button
                                                                className="btn btn-danger btn-sm"
                                                                onClick={() =>
                                                                    handleStatusChange(p.propertyId, "Inactive", "rejected")
                                                                }
                                                            >
                                                                Reject
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            {p.status !== "Inactive" && (
                                                                <button
                                                                    className="btn btn-outline btn-sm"
                                                                    onClick={() => handleStatusChange(p.propertyId, "Inactive")}
                                                                >
                                                                    Deactivate
                                                                </button>
                                                            )}
                                                            {p.status === "Inactive" && (
                                                                <button
                                                                    className="btn btn-primary btn-sm"
                                                                    onClick={() => handleStatusChange(p.propertyId, "Available")}
                                                                >
                                                                    Activate
                                                                </button>
                                                            )}
                                                            <button
                                                                className="btn btn-danger btn-sm"
                                                                onClick={() => handleDeleteProperty(p.propertyId)}
                                                            >
                                                                Delete
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {activeTab === "amenities" && (
                <div className="grid-two">
                    <div className="card" style={{ alignSelf: "start" }}>
                        <h3 style={{ marginBottom: "1rem" }}>
                            {editingAmenity ? `Edit Amenity #${editingAmenity.amenityId}` : "Add New Amenity"}
                        </h3>
                        <form onSubmit={handleSaveAmenity} className="form">
                            <label>
                                Name
                                <input
                                    required
                                    placeholder="e.g. Private Garden"
                                    value={amenityName}
                                    onChange={(e) => setAmenityName(e.target.value)}
                                />
                            </label>
                            <label>
                                Description (Optional)
                                <textarea
                                    rows={3}
                                    placeholder="Short description..."
                                    value={amenityDesc}
                                    onChange={(e) => setAmenityDesc(e.target.value)}
                                />
                            </label>
                            <div className="action-row">
                                <button type="submit" className="btn btn-primary">
                                    {editingAmenity ? "Save Changes" : "+ Add Amenity"}
                                </button>
                                {editingAmenity && (
                                    <button
                                        type="button"
                                        className="btn btn-outline"
                                        onClick={() => {
                                            setEditingAmenity(null);
                                            setAmenityName("");
                                            setAmenityDesc("");
                                        }}
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>

                    <div className="card">
                        <h3 style={{ marginBottom: "1rem" }}>Existing Amenities ({amenities.length})</h3>
                        {loadingAmenities ? (
                            <p>Loading amenities...</p>
                        ) : (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Description</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {amenities.map((a) => (
                                            <tr key={a.amenityId}>
                                                <td><strong>{a.name}</strong></td>
                                                <td>{a.description || "—"}</td>
                                                <td>
                                                    <div className="action-row">
                                                        <button
                                                            className="btn btn-outline btn-sm"
                                                            onClick={() => {
                                                                setEditingAmenity(a);
                                                                setAmenityName(a.name);
                                                                setAmenityDesc(a.description || "");
                                                            }}
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            className="btn btn-danger btn-sm"
                                                            onClick={() => handleDeleteAmenity(a.amenityId)}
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
                </div>
            )}

            {activeTab === "viewings" && (
                <div className="card">
                    <div className="toolbar">
                        <select value={viewingFilter} onChange={(e) => setViewingFilter(e.target.value)}>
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
                        <p>Loading viewings...</p>
                    ) : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Property</th>
                                        <th>Tenant</th>
                                        <th>Landlord</th>
                                        <th>Date & Time</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {viewings.map((v) => (
                                        <tr key={`${v.propertyId}-${v.tenantId}-${v.viewingDate}`}>
                                            <td>
                                                <Link to={`/properties/${v.propertyId}`}>{v.propertyAddress}</Link>
                                            </td>
                                            <td>
                                                <Link to={`/users/${v.tenantId}`}>{v.tenantName}</Link>
                                            </td>
                                            <td>
                                                <Link to={`/users/${v.landlordId}`}>{v.landlordName}</Link>
                                            </td>
                                            <td>
                                                {v.viewingDate} ({v.viewingTime})
                                            </td>
                                            <td>
                                                <span className={getStatusClass(v.status)}>{v.status}</span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};