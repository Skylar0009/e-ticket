
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/AuthContext';
import { useLocation } from 'wouter';
import { Car, Plus, Settings, ArrowLeft } from 'lucide-react';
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

  // Check if this is a new signup and redirect to vehicle management
  useEffect(() => {
    const isNewSignup = localStorage.getItem('isNewSignup');
    if (isNewSignup === 'true' && !vehiclesLoading) {
      if (!vehicles || vehicles.length === 0) {
        setLocation('/vehicle-management');
      }
    }
  }, [vehicles, vehiclesLoading, setLocation]);

  const handleVehicleSelect = (vehicleNumber: string) => {
    if (!user) return;

    // Verify this vehicle belongs to the current user
    const vehicleExists = vehicles?.find(v => v.registrationNumber === vehicleNumber);
    if (!vehicleExists) {
      console.error('Attempted to select vehicle not owned by current user');
      return;
    }

    localStorage.setItem('selectedVehicle', vehicleNumber);
    localStorage.setItem('selectedVehicleUserCnic', user.cnic);
    setLocation('/chat');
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
    <div className="flex flex-col h-screen bg-gradient-to-b from-green-50 to-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-600 via-green-700 to-green-800 text-white shadow-xl border-b border-green-500/20">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="w-12 h-12 bg-white/95 rounded-2xl p-2 shadow-lg backdrop-blur-sm">
                  <img
                    src={logoPath}
                    alt="E-Challan Assistant Logo"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full border-2 border-white animate-pulse"></div>
              </div>
              <div className="flex flex-col">
                <h1 className="font-bold tracking-tight text-[#ffffff]">
                  E-Challan Assistant
                </h1>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 bg-green-300 rounded-full animate-pulse"></span>
                    <span className="text-green-100 text-sm font-medium">
                      Online
                    </span>
                  </div>
                  <span className="text-green-200/70 text-sm">•</span>
                  <span className="text-green-100 text-sm">
                    Select Your Vehicle
                  </span>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setLocation('/profile-settings')}
              className="bg-white/50 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
            >
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>
        <div className="h-1 bg-gradient-to-r from-green-400 via-green-300 to-green-500"></div>
      </div>

      {/* Welcome Message */}
      <div className="p-4">
        <Card className="p-4 shadow-sm border border-gray-100 rounded-2xl bg-white">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <Car className="w-3.5 h-3.5 text-green-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                السلام علیکم {user?.fullName}! Welcome to E-Challan Assistant. Please select one of your vehicles below to view its challans.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Vehicle Selection */}
      <div className="flex-1 overflow-y-auto p-4 pt-0">
        {vehicles && vehicles.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-500 mb-4 text-center font-medium">
              Select a vehicle to view its challans:
            </p>
            {vehicles.map((vehicle: Vehicle) => (
              <Card
                key={vehicle.id}
                className="p-4 border border-green-200 hover:bg-green-50 hover:border-green-400 transition-all duration-200 rounded-xl shadow-sm hover:shadow-md cursor-pointer"
                onClick={() => handleVehicleSelect(vehicle.registrationNumber)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                    <Car className="w-5 h-5 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-green-700">
                      {vehicle.registrationNumber}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {vehicle.vehicleType} {vehicle.make && `• ${vehicle.make}`} {vehicle.model && `${vehicle.model}`}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
            
            {/* Add Vehicle Button */}
            <Card
              className="p-4 border-2 border-dashed border-green-300 hover:border-green-400 hover:bg-green-50 transition-all duration-200 rounded-xl cursor-pointer"
              onClick={handleAddVehicle}
            >
              <div className="flex items-center justify-center gap-3 text-green-600">
                <Plus className="w-5 h-5" />
                <span className="font-medium">Add Another Vehicle</span>
              </div>
            </Card>
          </div>
        ) : (
          <div className="text-center py-8">
            <Car className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No vehicles added yet
            </h3>
            <p className="text-gray-600 mb-6">
              Add your first vehicle to get started with managing your traffic records.
            </p>
            <Button
              onClick={handleAddVehicle}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Your First Vehicle
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
