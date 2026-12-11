import { apiClient } from "./client";
import type {
    Amenity,
    AmenityPayload,
    CreatePropertyPayload,
    PropertyFilters,
    PropertyItem,
    PropertyStatus,
    UpdatePropertyPayload,
} from "../types/property";

export const propertiesApi = {
    getAvailable: async (params?: PropertyFilters): Promise<PropertyItem[]> => {
        const { data } = await apiClient.get<PropertyItem[]>("/properties", { params });
        return data;
    },

    getAllAdmin: async (params?: { status?: string; search?: string }): Promise<PropertyItem[]> => {
        const { data } = await apiClient.get<PropertyItem[]>("/properties/all", { params });
        return data;
    },

    getMyProperties: async (): Promise<PropertyItem[]> => {
        const { data } = await apiClient.get<PropertyItem[]>("/properties/my");
        return data;
    },

    getById: async (id: number): Promise<PropertyItem> => {
        const { data } = await apiClient.get<PropertyItem>(`/properties/${id}`);
        return data;
    },

    create: async (payload: CreatePropertyPayload): Promise<PropertyItem> => {
        const { data } = await apiClient.post<PropertyItem>("/properties", payload);
        return data;
    },

    update: async (id: number, payload: UpdatePropertyPayload): Promise<PropertyItem> => {
        const { data } = await apiClient.put<PropertyItem>(`/properties/${id}`, payload);
        return data;
    },

    updateStatus: async (id: number, status: PropertyStatus): Promise<PropertyItem> => {
        const { data } = await apiClient.patch<PropertyItem>(`/properties/${id}/status`, { status });
        return data;
    },

    remove: async (id: number): Promise<{ message: string }> => {
        const { data } = await apiClient.delete<{ message: string }>(`/properties/${id}`);
        return data;
    },
};

export const amenitiesApi = {
    getAll: async (): Promise<Amenity[]> => {
        const { data } = await apiClient.get<Amenity[]>("/amenities");
        return data;
    },

    create: async (payload: AmenityPayload): Promise<Amenity> => {
        const { data } = await apiClient.post<Amenity>("/amenities", payload);
        return data;
    },

    update: async (id: number, payload: AmenityPayload): Promise<Amenity> => {
        const { data } = await apiClient.put<Amenity>(`/amenities/${id}`, payload);
        return data;
    },

    remove: async (id: number): Promise<{ message: string }> => {
        const { data } = await apiClient.delete<{ message: string }>(`/amenities/${id}`);
        return data;
    },
};