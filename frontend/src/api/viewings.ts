import { apiClient } from "./client";
import type {
    CreateViewingPayload,
    PropertyViewing,
    UpdateViewingStatusPayload,
} from "../types/property";

export const viewingsApi = {
    schedule: async (payload: CreateViewingPayload): Promise<PropertyViewing> => {
        const { data } = await apiClient.post<PropertyViewing>("/viewings", payload);
        return data;
    },

    getMyViewings: async (): Promise<PropertyViewing[]> => {
        const { data } = await apiClient.get<PropertyViewing[]>("/viewings/my");
        return data;
    },

    getLandlordViewings: async (status?: string): Promise<PropertyViewing[]> => {
        const { data } = await apiClient.get<PropertyViewing[]>("/viewings/landlord", {
            params: status ? { status } : undefined,
        });
        return data;
    },

    getAllAdmin: async (status?: string): Promise<PropertyViewing[]> => {
        const { data } = await apiClient.get<PropertyViewing[]>("/viewings/all", {
            params: status ? { status } : undefined,
        });
        return data;
    },

    updateStatus: async (
        propertyId: number,
        tenantId: number,
        viewingDate: string,
        payload: UpdateViewingStatusPayload
    ): Promise<PropertyViewing> => {
        const { data } = await apiClient.put<PropertyViewing>(
            `/viewings/${propertyId}/${tenantId}/${viewingDate}`,
            payload
        );
        return data;
    },
};