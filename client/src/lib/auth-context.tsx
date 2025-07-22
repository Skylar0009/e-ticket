import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (cnic: string, password: string) => Promise<void>;
  register: (cnic: string, password: string, fullName: string, phoneNumber: string) => Promise<void>;
  logout: () => void;
  checkCnic: (cnic: string) => Promise<{ exists: boolean; cnic: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// API helper functions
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Check for existing token on app load
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      // Verify token is still valid
      apiCall("/api/auth/user")
        .then((userData) => {
          setUser(userData);
        })
        .catch(() => {
          localStorage.removeItem("token");
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, []);

  const checkCnic = async (cnic: string) => {
    return apiCall("/api/auth/check-cnic", {
      method: "POST",
      body: JSON.stringify({ cnic }),
    });
  };

  const login = async (cnic: string, password: string) => {
    try {
      const response = await apiCall("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ cnic, password }),
      });

      localStorage.setItem("token", response.token);
      setUser(response.user);
      
      toast({
        title: "Login successful",
        description: `Welcome back, ${response.user.fullName}!`,
      });
    } catch (error) {
      toast({
        title: "Login failed",
        description: error instanceof Error ? error.message : "Login failed",
        variant: "destructive",
      });
      throw error;
    }
  };

  const register = async (cnic: string, password: string, fullName: string, phoneNumber: string) => {
    try {
      const response = await apiCall("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ cnic, password, fullName, phoneNumber }),
      });

      localStorage.setItem("token", response.token);
      setUser(response.user);
      
      toast({
        title: "Registration successful",
        description: `Welcome to E-Challan Assistant, ${response.user.fullName}!`,
      });
    } catch (error) {
      toast({
        title: "Registration failed",
        description: error instanceof Error ? error.message : "Registration failed",
        variant: "destructive",
      });
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("selectedVehicle");
    setUser(null);
    queryClient.clear();
    
    toast({
      title: "Logged out successfully",
      description: "You have been logged out of your account",
    });
  };

  return (
    <AuthContext.Provider value={{
      user,
      isLoading,
      login,
      register,
      logout,
      checkCnic,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}