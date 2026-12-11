import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { amenitiesApi, propertiesApi } from "../api/properties";
import { useAuth } from "../context/AuthContext";
import type { Amenity, PropertyItem } from "../types/property";

export const PropertiesPage: React.FC = () => {
    const { user } = useAuth();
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

    const fetchProperties = async (overrides?: { reset?: boolean }) => {
        setLoading(true);
        setError("");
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
        } catch (err: any) {
            setError(err?.response?.data?.message || "Failed to load properties.");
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

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h2>Available Properties</h2>
                    <p className="subtitle">Browse verified apartments ready for viewing and rent</p>
                </div>
                {user?.role === "Landlord" && (
                    <Link to="/landlord/properties" className="btn btn-primary">
                        Manage My Properties
                    </Link>
                )}
            </div>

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
                        placeholder="Min Price (EGP)"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                    />
                    <input
                        type="number"
                        min={0}
                        placeholder="Max Price (EGP)"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                    />
                    <input
                        type="number"
                        min={1}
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
        </div>
    );
};