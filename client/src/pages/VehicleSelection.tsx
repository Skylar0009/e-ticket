
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/AuthContext';
import { useLocation } from 'wouter';
import { Car, Plus, Settings, ArrowLeft } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import logoPath from '@assets/Frame 2_1750804210656.png';

interface Vehicle {
  id: number;
  registrationNumber: string;
  make?: string;
  model?: string;
  vehicleType: string;
  createdAt: Date;
}

export default function VehicleSelection() {
  const { user, token } = useAuth();
  const [, setLocation] = useLocation();

  // Fetch user's vehicles
  const { data: vehicles, isLoading: vehiclesLoading } = useQuery<Vehicle[]>({
    queryKey: ["/api/vehicles"],
    enabled: !!token,
  });

  // Auto-redirect to chat when vehicles are loaded
  useEffect(() => {
    if (!vehiclesLoading && vehicles) {
      if (vehicles.length === 0) {
        // No vehicles, redirect to vehicle management
        setLocation('/vehicle-management');
      } else {
        // Has vehicles, redirect to chat
        setLocation('/chat');
      }
    }
  }, [vehicles, vehiclesLoading, setLocation]);

  const handleVehicleToggle = (vehicleNumber: string, checked: boolean) => {
    if (!user) return;

    // Verify this vehicle belongs to the current user
    const vehicleExists = vehicles?.find(v => v.registrationNumber === vehicleNumber);
    if (!vehicleExists) {
      console.error('Attempted to select vehicle not owned by current user');
      return;
    }

    setSelectedVehicles(prev => {
      if (checked) {
        return prev.includes(vehicleNumber) ? prev : [...prev, vehicleNumber];
      } else {
        return prev.filter(v => v !== vehicleNumber);
      }
    });
  };

  const handleProceedToChat = () => {
    if (!user || selectedVehicles.length === 0) return;

    console.log('Selected vehicles:', selectedVehicles, 'navigating to chat...');
    
    // Set multiple vehicle selection in localStorage with user verification
    localStorage.setItem('selectedVehicles', JSON.stringify(selectedVehicles));
    localStorage.setItem('selectedVehicleUserCnic', user.cnic);
    localStorage.setItem('selectedVehicleUserId', user.id.toString());
    
    // Navigate to chat page with a small delay to ensure localStorage is set
    setTimeout(() => {
      setLocation('/chat');
    }, 100);
  };

  const handleAddVehicle = () => {
    setLocation('/vehicle-management');
  };

  if (vehiclesLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-b from-green-50 to-white">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-b from-green-50 to-white">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Loading your vehicles...</p>
      </div>
    </div>
  );
}
