export interface AvailableProperty {
  propertyId: number;
  landlordId: number;
  address: string;
  district: string;
  roomsCount: number;
  bathroomsCount: number;
  size: number;
  price: number;
  maxOccupants?: number | null;
  status: string;
  description?: string | null;
}

export interface RentalApplicationItem {
  applicationId: number;
  tenantId?: number;
  propertyId: number;
  propertyAddress: string;
  propertyDistrict?: string;
  applicationDate: string;
  moveInDate?: string | null;
  monthlyRent?: number | null;
  status: string;
  notes?: string | null;
  leaseId?: number | null;
}

export interface CreateApplicationPayload {
  userName: string;
  propertyId: number;
  moveInDate?: string | null;
  monthlyRent?: number | null;
  notes?: string | null;
}

export interface DecideApplicationPayload {
  userName: string;
  isApproved: boolean;
  startDate?: string | null;
  endDate?: string | null;
  securityDeposit?: number | null;
  termsAndConditions?: string | null;
  notes?: string | null;
}

export interface LeaseSummary {
  leaseId: number;
  applicationId: number;
  startDate: string;
  endDate: string;
  securityDeposit?: number | null;
  termsAndConditions?: string | null;
  status: string;
  monthlyRent?: number | null;
  propertyAddress: string;
  propertyDistrict: string;
  occupantsCount: number;
}

export interface LeaseOccupantItem {
  occupantNo: number;
  fname: string;
  lname: string;
  relationship?: string | null;
  dateOfBirth?: string | null;
}

export interface LeaseDetail {
  leaseId: number;
  applicationId: number;
  startDate: string;
  endDate: string;
  securityDeposit?: number | null;
  termsAndConditions?: string | null;
  status: string;
  monthlyRent?: number | null;
  tenantId: number;
  property: {
    propertyId: number;
    landlordId: number;
    address: string;
    district: string;
    maxOccupants?: number | null;
  };
  occupants: LeaseOccupantItem[];
}

export interface AddOccupantPayload {
  userName: string;
  fname: string;
  lname: string;
  relationship?: string | null;
  dateOfBirth?: string | null;
}