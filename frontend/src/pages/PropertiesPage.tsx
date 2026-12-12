import React, { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { amenitiesApi, propertiesApi } from "../api/properties";
import { extractErrorMessage } from "../api/rentals";
import { ApplicationsPanel } from "../components/ApplicationsPanel";
import { TenantViewingsPanel } from "./TenantViewingsPage";
import { useAuth } from "../context/AuthContext";
import type { Amenity, PropertyItem } from "../types/property";

type PropertiesTab = "browse" | "applications" | "viewings";

const MAX_MONEY = 100000000;

export const PropertiesPage: React.FC = () => {
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const isTenant = user?.role === "Tenant";
    const tabParam = searchParams.get("tab");
    const activeTab: PropertiesTab =
        isTenant && (tabParam === "applications" || tabParam === "viewings")
            ? tabParam
            : "browse";

    const [properties, setProperties] = useState<PropertyItem[]>([]);
    const [amenities, setAmenities] = useState<Amenity[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [district, setDistrict] = useState("");
    const [minPrice, setMinPrice] = useState("");
    const [maxPrice, setMaxPrice] = useState("");
    const [minRooms, setMinRooms] = useState("");
    const [amenityId, setAmenityId] = useState("");

    const setTab = (tab: PropertiesTab) => {
        if (tab === "browse") {
            setSearchParams({});
        } else {
            setSearchParams({ tab });
        }
    };

    const fetchProperties = async (overrides?: { reset?: boolean }) => {
        setError("");

        if (!overrides?.reset && minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
            setError("Minimum price cannot be greater than maximum price.");
            return;
        }

        setLoading(true);
        try {
            const params = overrides?.reset
                ? {}
                : {
                    search: search.trim() || undefined,
                    district: district.trim() || undefined,
                    minPrice: minPrice ? Number(minPrice) : undefined,
                    maxPrice: maxPrice ? Number(maxPrice) : undefined,
                    minRooms: minRooms ? Number(minRooms) : undefined,
                    amenityId: amenityId ? Number(amenityId) : undefined,
                };
            const data = await propertiesApi.getAvailable(params);
            setProperties(data);
        } catch (err) {
            setError(extractErrorMessage(err, "Failed to load properties."));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        amenitiesApi.getAll().then(setAmenities).catch(() => { });
        fetchProperties();
    }, []);

    const handleFilterSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchProperties();
    };

    const handleReset = () => {
        setSearch("");
        setDistrict("");
        setMinPrice("");
        setMaxPrice("");
        setMinRooms("");
        setAmenityId("");
        fetchProperties({ reset: true });
    };

    if (user?.role === "Landlord" && (tabParam === "applications" || tabParam === "viewings")) {
        return <Navigate to={`/landlord/properties?tab=${tabParam}`} replace />;
    }

    const headerTitle =
        activeTab === "applications"
            ? "My Rental Applications"
            : activeTab === "viewings"
                ? "My Viewing Appointments"
                : "Available Properties";

    const headerSubtitle =
        activeTab === "applications"
            ? "Track the status of your submitted rental applications"
            : activeTab === "viewings"
                ? "Track your scheduled property visits"
                : "Browse verified apartments ready for viewing and rent";

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h2>{headerTitle}</h2>
                    <p className="subtitle">{headerSubtitle}</p>
                </div>
                {user?.role === "Landlord" && (
                    <Link to="/landlord/properties" className="btn btn-primary">
                        Manage My Properties
                    </Link>
                )}
            </div>

            {isTenant && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.25rem" }}>
                    <button
                        type="button"
                        className={`btn ${activeTab === "browse" ? "btn-primary" : "btn-outline"}`}
                        onClick={() => setTab("browse")}
                    >
                        Available Properties
                    </button>
                    <button
                        type="button"
                        className={`btn ${activeTab === "applications" ? "btn-primary" : "btn-outline"}`}
                        onClick={() => setTab("applications")}
                    >
                        My Applications
                    </button>
                    <button
                        type="button"
                        className={`btn ${activeTab === "viewings" ? "btn-primary" : "btn-outline"}`}
                        onClick={() => setTab("viewings")}
                    >
                        My Viewings
                    </button>
                </div>
            )}

            {activeTab === "applications" ? (
                <ApplicationsPanel onBrowseProperties={() => setTab("browse")} />
            ) : activeTab === "viewings" ? (
                <TenantViewingsPanel onBrowseProperties={() => setTab("browse")} />
            ) : (
                <>
                    <div className="card" style={{ marginBottom: "1.5rem" }}>
                        <form onSubmit={handleFilterSubmit} className="filter-grid">
                            <input
                                placeholder="Search address or description..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <input
                                placeholder="District (e.g. Maadi)"
                                value={district}
                                onChange={(e) => setDistrict(e.target.value)}
                            />
                            <input
                                type="number"
                                min={0}
                                max={MAX_MONEY}
                                step="0.01"
                                placeholder="Min Price (EGP)"
                                value={minPrice}
                                onChange={(e) => setMinPrice(e.target.value)}
                            />
                            <input
                                type="number"
                                min={0}
                                max={MAX_MONEY}
                                step="0.01"
                                placeholder="Max Price (EGP)"
                                value={maxPrice}
                                onChange={(e) => setMaxPrice(e.target.value)}
                            />
                            <input
                                type="number"
                                min={1}
                                max={50}
                                placeholder="Min Rooms"
                                value={minRooms}
                                onChange={(e) => setMinRooms(e.target.value)}
                            />
                            <select value={amenityId} onChange={(e) => setAmenityId(e.target.value)}>
                                <option value="">Any Amenity</option>
                                {amenities.map((a) => (
                                    <option key={a.amenityId} value={a.amenityId}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                            <div className="filter-actions">
                                <button type="submit" className="btn btn-primary">
                                    Apply Filters
                                </button>
                                <button type="button" className="btn btn-outline" onClick={handleReset}>
                                    Reset
                                </button>
                            </div>
                        </form>
                    </div>

                    {error && <div className="alert alert-error">{error}</div>}

                    {loading ? (
                        <p>Loading properties...</p>
                    ) : properties.length === 0 ? (
                        <div className="card">
                            <p className="subtitle" style={{ margin: 0 }}>
                                No available properties match your filters.
                            </p>
                        </div>
                    ) : (
                        <div className="property-grid">
                            {properties.map((p) => (
                                <div key={p.propertyId} className="card property-card">
                                    <div className="property-card-top">
                                        <span className="district-tag">{p.district}</span>
                                        <span className="stars">
                                            ★ {p.avgRating.toFixed(1)} ({p.reviewCount})
                                        </span>
                                    </div>

                                    <h3 className="property-title">{p.address}</h3>
                                    <div className="property-price">
                                        {p.price.toLocaleString()} EGP <span>/ month</span>
                                    </div>

                                    <div className="property-specs">
                                        <span>{p.roomsCount} Rooms</span>
                                        <span>{p.bathroomsCount} Baths</span>
                                        <span>{p.size} m²</span>
                                        {p.maxOccupants && <span>Max {p.maxOccupants}</span>}
                                    </div>

                                    {p.description && <p className="property-desc">{p.description}</p>}

                                    {p.amenities.length > 0 && (
                                        <div className="amenity-pills">
                                            {p.amenities.slice(0, 3).map((a) => (
                                                <span key={a.amenityId} className="amenity-pill">
                                                    {a.name}
                                                </span>
                                            ))}
                                            {p.amenities.length > 3 && (
                                                <span className="amenity-pill">+{p.amenities.length - 3} more</span>
                                            )}
                                        </div>
                                    )}

                                    <div className="property-card-footer">
                                        <span className="field-hint">Landlord: {p.landlordName}</span>
                                        <Link to={`/properties/${p.propertyId}`} className="btn btn-primary">
                                            View Details
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};