import type { Vehicle, Challan } from "@shared/schema";

const apiCall = async (url: string, options: RequestInit = {}) => {
  const token = localStorage.getItem("token");
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  };
  
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error || "Request failed");
  }

  return response.json();
};

export const vehicleApi = {
  getAll: (): Promise<Vehicle[]> => apiCall("/api/vehicles"),
  
  create: (vehicle: {
    registrationNumber: string;
    makeModel: string;
    vehicleType: string;
    year?: string;
    color?: string;
  }): Promise<Vehicle> => apiCall("/api/vehicles", {
    method: "POST",
    body: JSON.stringify(vehicle),
  }),
  
  delete: (registrationNumber: string): Promise<{ message: string }> => 
    apiCall(`/api/vehicles/${encodeURIComponent(registrationNumber)}`, {
      method: "DELETE",
    }),
};

export const challanApi = {
  getByVehicle: (vehicleNumber: string): Promise<{
    vehicleNumber: string;
    challans: Challan[];
    totalChallans: number;
    paidChallans: number;
    unpaidChallans: number;
    totalPenalty: number;
    authorized: boolean;
  }> => apiCall(`/api/challans/${encodeURIComponent(vehicleNumber)}`),
  
  raiseDispute: (challanId: number, reason: string): Promise<{ message: string }> =>
    apiCall(`/api/challans/${challanId}/dispute`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  
  getDisputeStatus: (challanId: number): Promise<{
    challanId: number;
    challanNo: string;
    disputeRaised: boolean;
    disputeStatus?: string;
    disputeDate?: string;
  }> => apiCall(`/api/challans/${challanId}/dispute-status`),
  
  getUserDisputes: (): Promise<Challan[]> => apiCall("/api/user/disputes"),
};

export const chatApi = {
  sendMessage: (message: string, vehicleNumber?: string): Promise<{ response: string }> =>
    apiCall("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message, vehicleNumber }),
    }),
  
  getHistory: (limit = 50): Promise<any[]> => 
    apiCall(`/api/chat/history?limit=${limit}`),
};