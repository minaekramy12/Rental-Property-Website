export type PropertyStatus =
    | "Pending Approval"
    | "Available"
    | "Rented"
    | "Under Maintenance"
    | "Inactive";

export type ViewingStatus =
    | "Scheduled"
    | "Completed"
    | "Cancelled"
    | "No-Show";

export interface Amenity {
    amenityId: number;
    name: string;
    description: string | null;
}

export interface AmenityPayload {
    name: string;
    description?: string | null;
}

export interface PropertyItem {
    propertyId: number;
    landlordId: number;
    landlordName: string;
    landlordUserName: string;
    landlordPhone: string | null;
    adminId: number | null;
    address: string;
    district: string;
    roomsCount: number;
    bathroomsCount: number;
    size: number;
    price: number;
    maxOccupants: number | null;
    status: PropertyStatus;
    description: string | null;
    avgRating: number;
    reviewCount: number;
    amenities: Amenity[];
}

export interface PropertyFilters {
    district?: string;
    minPrice?: number;
    maxPrice?: number;
    minRooms?: number;
    amenityId?: number;
    search?: string;
}

export interface CreatePropertyPayload {
    address: string;
    district: string;
    roomsCount: number;
    bathroomsCount: number;
    size: number;
    price: number;
    maxOccupants?: number | null;
    description?: string | null;
    amenityIds: number[];
}

export interface UpdatePropertyPayload extends CreatePropertyPayload {
    status?: PropertyStatus;
}

export interface PropertyViewing {
    tenantId: number;
    tenantName: string;
    tenantPhone: string | null;
    propertyId: number;
    propertyAddress: string;
    propertyDistrict: string;
    propertyPrice: number;
    landlordId: number;
    landlordName: string;
    landlordPhone: string | null;
    viewingDate: string;
    viewingTime: string;
    status: ViewingStatus;
    feedbackNotes: string | null;
}

export interface CreateViewingPayload {
    propertyId: number;
    viewingDate: string;
    viewingTime: string;
    feedbackNotes?: string | null;
}

export interface UpdateViewingStatusPayload {
    status: ViewingStatus;
    feedbackNotes?: string | null;
}