import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "../lib/auth-context";
import { vehicleApi } from "../lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, Trash2, Car, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Vehicle } from "@shared/schema";

export default function VehicleManagementPage() {
  const [, navigate] = useLocation();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({
    registrationNumber: "",
    makeModel: "",
    vehicleType: "",
    year: "",
    color: "",
  });

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ["vehicles"],
    queryFn: vehicleApi.getAll,
  });

  const addVehicleMutation = useMutation({
    mutationFn: vehicleApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      setShowAddForm(false);
      resetForm();
      toast({
        title: "Vehicle added successfully",
        description: "Your vehicle has been added to your account",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to add vehicle",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteVehicleMutation = useMutation({
    mutationFn: vehicleApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      toast({
        title: "Vehicle removed",
        description: "Vehicle has been removed from your account",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to remove vehicle",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      registrationNumber: "",
      makeModel: "",
      vehicleType: "",
      year: "",
      color: "",
    });
  };

  const formatRegistrationNumber = (value: string) => {
    // Remove non-alphanumeric characters and convert to uppercase
    const cleaned = value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    
    // Format as "ABC 1234" pattern
    if (cleaned.length <= 3) {
      return cleaned;
    } else {
      const letters = cleaned.slice(0, 3);
      const numbers = cleaned.slice(3, 7);
      return `${letters} ${numbers}`;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.registrationNumber || !formData.makeModel || !formData.vehicleType) {
      toast({
        title: "Missing information",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    addVehicleMutation.mutate(formData);
  };

  const handleDelete = (registrationNumber: string) => {
    if (window.confirm("Are you sure you want to remove this vehicle?")) {
      deleteVehicleMutation.mutate(registrationNumber);
    }
  };

  const proceedToVehicleSelection = () => {
    if (vehicles.length === 0) {
      toast({
        title: "No vehicles found",
        description: "Please add at least one vehicle to continue",
        variant: "destructive",
      });
      return;
    }
    navigate("/vehicle-selection");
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
            <h1 className="text-3xl font-bold text-gray-900">Vehicle Management</h1>
            <p className="text-gray-600">Manage your registered vehicles (Maximum 5 vehicles)</p>
          </div>
          <div className="flex items-center space-x-2">
            <Button variant="outline" onClick={() => navigate("/vehicle-selection")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Selection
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
                <p className="font-semibold text-gray-900">{user?.fullName}</p>
                <p className="text-sm text-gray-600">CNIC: {user?.cnic}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-600">Vehicles Registered</p>
                <p className="text-2xl font-bold text-green-600">{vehicles.length}/5</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Add Vehicle Button */}
        {!showAddForm && (
          <Card className="mb-6">
            <CardContent className="p-6 text-center">
              <Button
                onClick={() => setShowAddForm(true)}
                disabled={vehicles.length >= 5}
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4 mr-2" />
                {vehicles.length >= 5 ? "Maximum vehicles reached" : "Add New Vehicle"}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Add Vehicle Form */}
        {showAddForm && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Add New Vehicle</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="registrationNumber">Registration Number *</Label>
                    <Input
                      id="registrationNumber"
                      type="text"
                      placeholder="e.g. ABC 1234"
                      value={formData.registrationNumber}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          registrationNumber: formatRegistrationNumber(e.target.value),
                        })
                      }
                      className="font-mono"
                      maxLength={8}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="vehicleType">Vehicle Type *</Label>
                    <Select
                      value={formData.vehicleType}
                      onValueChange={(value) =>
                        setFormData({ ...formData, vehicleType: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select vehicle type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Car">Car</SelectItem>
                        <SelectItem value="Motorcycle">Motorcycle</SelectItem>
                        <SelectItem value="Bus">Bus</SelectItem>
                        <SelectItem value="Truck">Truck</SelectItem>
                        <SelectItem value="Auto-rickshaw">Auto-rickshaw</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="makeModel">Make & Model *</Label>
                    <Input
                      id="makeModel"
                      type="text"
                      placeholder="e.g. Honda Civic"
                      value={formData.makeModel}
                      onChange={(e) =>
                        setFormData({ ...formData, makeModel: e.target.value })
                      }
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="year">Year (Optional)</Label>
                    <Input
                      id="year"
                      type="text"
                      placeholder="e.g. 2020"
                      value={formData.year}
                      onChange={(e) =>
                        setFormData({ ...formData, year: e.target.value })
                      }
                    />
                  </div>
                  
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="color">Color (Optional)</Label>
                    <Input
                      id="color"
                      type="text"
                      placeholder="e.g. White"
                      value={formData.color}
                      onChange={(e) =>
                        setFormData({ ...formData, color: e.target.value })
                      }
                    />
                  </div>
                </div>
                
                <div className="flex space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowAddForm(false);
                      resetForm();
                    }}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={addVehicleMutation.isPending}
                    className="flex-1"
                  >
                    {addVehicleMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Adding...
                      </>
                    ) : (
                      "Add Vehicle"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Vehicle List */}
        {vehicles.length > 0 ? (
          <div className="space-y-4">
            {vehicles.map((vehicle: Vehicle) => (
              <Card key={vehicle.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4">
                      <div className="bg-green-100 p-3 rounded-full">
                        <Car className="h-6 w-6 text-green-600" />
                      </div>
                      <div>
                        <div className="font-semibold text-lg font-mono">
                          {vehicle.registrationNumber}
                        </div>
                        <div className="text-gray-600">
                          {vehicle.makeModel} • {vehicle.vehicleType}
                          {vehicle.year && ` • ${vehicle.year}`}
                          {vehicle.color && ` • ${vehicle.color}`}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(vehicle.registrationNumber)}
                      disabled={deleteVehicleMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-8 text-center">
              <div className="bg-gray-100 p-4 rounded-full w-16 h-16 mx-auto mb-4 flex items-center justify-center">
                <Car className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No vehicles registered</h3>
              <p className="text-gray-600 mb-4">Add your first vehicle to get started</p>
              <Button onClick={() => setShowAddForm(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Vehicle
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Continue Button */}
        {vehicles.length > 0 && (
          <div className="mt-6 text-center">
            <Button onClick={proceedToVehicleSelection} className="w-full sm:w-auto">
              Continue to Vehicle Selection
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}