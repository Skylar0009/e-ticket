import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "../lib/auth-context";
import { vehicleApi } from "../lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Car, Settings, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Vehicle } from "@shared/schema";

export default function VehicleSelectionPage() {
  const [, navigate] = useLocation();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [selectedVehicle, setSelectedVehicle] = useState<string>("");

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ["vehicles"],
    queryFn: vehicleApi.getAll,
  });

  const handleVehicleSelect = (vehicle: Vehicle) => {
    setSelectedVehicle(vehicle.registrationNumber);
    // Store selected vehicle in localStorage for persistence
    localStorage.setItem("selectedVehicle", JSON.stringify(vehicle));
    
    toast({
      title: "Vehicle selected",
      description: `Selected ${vehicle.registrationNumber} - ${vehicle.makeModel}`,
    });
    
    // Navigate to chat page
    setTimeout(() => {
      navigate("/chat");
    }, 500);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-green-600" />
          <p className="mt-2 text-gray-600">Loading your vehicles...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-4">
      <div className="max-w-4xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Select Vehicle</h1>
            <p className="text-gray-600">Choose a vehicle to access E-Challan services</p>
          </div>
          <div className="flex items-center space-x-2">
            <Button variant="outline" onClick={() => navigate("/vehicles")}>
              <Settings className="h-4 w-4 mr-2" />
              Manage Vehicles
            </Button>
            <Button variant="outline" onClick={logout}>
              Logout
            </Button>
          </div>
        </div>

        {/* User Info */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-gray-900">Welcome, {user?.fullName}</p>
                <p className="text-sm text-gray-600">CNIC: {user?.cnic}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-600">Registered Vehicles</p>
                <p className="text-2xl font-bold text-green-600">{vehicles.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Vehicle Selection */}
        {vehicles.length > 0 ? (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Your Vehicles</h2>
            
            {vehicles.map((vehicle: Vehicle) => (
              <Card 
                key={vehicle.id}
                className={`cursor-pointer transition-all hover:shadow-lg hover:scale-[1.02] ${
                  selectedVehicle === vehicle.registrationNumber 
                    ? "ring-2 ring-green-500 bg-green-50" 
                    : "hover:bg-green-50"
                }`}
                onClick={() => handleVehicleSelect(vehicle)}
              >
                <CardContent className="p-6">
                  <div className="flex items-center space-x-4">
                    <div className="bg-green-100 p-4 rounded-full">
                      <Car className="h-8 w-8 text-green-600" />
                    </div>
                    <div className="flex-1">
                      <div className="font-bold text-xl font-mono text-gray-900">
                        {vehicle.registrationNumber}
                      </div>
                      <div className="text-gray-600 text-lg">
                        {vehicle.makeModel}
                      </div>
                      <div className="text-gray-500 text-sm">
                        {vehicle.vehicleType}
                        {vehicle.year && ` • ${vehicle.year}`}
                        {vehicle.color && ` • ${vehicle.color}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVehicleSelect(vehicle);
                        }}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        Select Vehicle
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          // No vehicles state
          <Card>
            <CardContent className="p-8 text-center">
              <div className="bg-gray-100 p-6 rounded-full w-20 h-20 mx-auto mb-6 flex items-center justify-center">
                <Car className="h-10 w-10 text-gray-400" />
              </div>
              <h3 className="text-2xl font-semibold text-gray-900 mb-3">No vehicles registered</h3>
              <p className="text-gray-600 mb-6">
                You need to add at least one vehicle to access E-Challan services
              </p>
              <Button onClick={() => navigate("/vehicles")} className="w-full sm:w-auto">
                <Plus className="h-4 w-4 mr-2" />
                Add Your First Vehicle
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          <Card>
            <CardContent className="p-4 text-center">
              <div className="text-2xl mb-2">🚗</div>
              <div className="font-semibold text-gray-900">View Challans</div>
              <div className="text-sm text-gray-600">Check violations and penalties</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4 text-center">
              <div className="text-2xl mb-2">💳</div>
              <div className="font-semibold text-gray-900">Pay Online</div>
              <div className="text-sm text-gray-600">Secure payment options</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4 text-center">
              <div className="text-2xl mb-2">🤖</div>
              <div className="font-semibold text-gray-900">AI Assistant</div>
              <div className="text-sm text-gray-600">Get help and raise disputes</div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}