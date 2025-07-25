import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import PageContainer, { MainContent } from '@/components/ui/PageContainer';
import { useAuth } from '@/components/AuthContext';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Plus, Car, Trash2, ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { insertVehicleSchema, type InsertVehicle, type Vehicle } from '@shared/schema';

const VehicleManagement: React.FC = () => {
  const { user, token } = useAuth();
  const [, setLocation] = useLocation();
  const [showAddForm, setShowAddForm] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch user's vehicles with user-specific cache key
  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ["/api/vehicles", user?.id],
    queryFn: async () => {
      const response = await apiRequest('/api/vehicles');
      return response.json();
    },
    enabled: !!token && !!user,
  });

  const addVehicleMutation = useMutation({
    mutationFn: async (vehicleData: Omit<InsertVehicle, 'userId'>) => {
      const response = await apiRequest('/api/vehicles', 'POST', vehicleData);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles', user?.id] });
      setShowAddForm(false);
      toast({
        title: "Success",
        description: "Vehicle added successfully",
      });
      // Don't auto-redirect anymore - let user add multiple vehicles
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add vehicle",
        variant: "destructive",
      });
    },
  });

  const deleteVehicleMutation = useMutation({
    mutationFn: async (registrationNumber: string) => {
      const response = await apiRequest(`/api/vehicles/${registrationNumber}`, 'DELETE');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles', user?.id] });
      toast({
        title: "Success",
        description: "Vehicle deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete vehicle",
        variant: "destructive",
      });
    },
  });

  const form = useForm<Omit<InsertVehicle, 'userId'>>({
    resolver: zodResolver(insertVehicleSchema.omit({ userId: true })),
    defaultValues: {
      registrationNumber: '',
      make: '',
      model: '',
      vehicleType: 'Car',
    },
  });

  const onSubmit = (data: Omit<InsertVehicle, 'userId'>) => {
    addVehicleMutation.mutate(data);
  };

  const handleDelete = (registrationNumber: string) => {
    if (window.confirm('Are you sure you want to delete this vehicle?')) {
      deleteVehicleMutation.mutate(registrationNumber);
    }
  };

  const getVehicleTypeIcon = (type: string) => {
    switch (type) {
      case 'Car':
        return <Car className="w-5 h-5" />;
      case 'Motorcycle':
        return <Car className="w-5 h-5" />;
      case 'Truck':
        return <Car className="w-5 h-5" />;
      case 'Bus':
        return <Car className="w-5 h-5" />;
      case 'Auto-rickshaw':
        return <Car className="w-5 h-5" />;
      default:
        return <Car className="w-5 h-5" />;
    }
  };

  if (isLoading) {
    return (
      <PageContainer>
        <MainContent>
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading vehicles...</p>
            </div>
          </div>
        </MainContent>
      </PageContainer>
    );
  }

  const handleProceedToChat = () => {
    localStorage.removeItem('isNewSignup');
    setLocation('/chat');
  };

  const isNewSignup = localStorage.getItem('isNewSignup') === 'true';

  return (
    <PageContainer>
      <MainContent>
        <div className="max-w-2xl mx-auto p-4">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (isNewSignup) {
                    // For new users, stay on vehicle management until they proceed
                    return;
                  }
                  setLocation('/vehicles');
                }}
                className="flex items-center gap-2"
                disabled={isNewSignup}
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <h1 className="text-2xl font-bold text-gray-900">
                {isNewSignup ? 'Add Your Vehicles' : 'My Vehicles'}
              </h1>
            </div>
            <Button
              onClick={() => setShowAddForm(true)}
              disabled={vehicles.length >= 5}
              className="flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Vehicle
            </Button>
          </div>

          {/* New Signup Instructions */}
          {isNewSignup && (
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h3 className="font-semibold text-blue-800 mb-2">Welcome! Add Your Vehicles</h3>
              <p className="text-sm text-blue-700 mb-3">
                To get started with the E-Challan Assistant, please add your vehicles. You can add up to 5 vehicles and proceed to the chat when ready.
              </p>
              {vehicles.length > 0 && (
                <Button
                  onClick={handleProceedToChat}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Proceed to Chat ({vehicles.length} vehicle{vehicles.length !== 1 ? 's' : ''} added)
                </Button>
              )}
            </div>
          )}

          {vehicles.length >= 5 && (
            <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm text-yellow-800">
                You have reached the maximum limit of 5 vehicles.
              </p>
            </div>
          )}

          {showAddForm && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Add New Vehicle</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div>
                    <Input
                      label="Registration Number"
                      placeholder="ABC 1234"
                      {...form.register('registrationNumber')}
                      error={form.formState.errors.registrationNumber?.message}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Vehicle Type
                    </label>
                    <select
                      {...form.register('vehicleType')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Car">Car</option>
                      <option value="Motorcycle">Motorcycle</option>
                      <option value="Truck">Truck</option>
                      <option value="Bus">Bus</option>
                      <option value="Auto-rickshaw">Auto-rickshaw</option>
                    </select>
                    {form.formState.errors.vehicleType && (
                      <p className="mt-1 text-sm text-red-600">
                        {form.formState.errors.vehicleType.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Input
                      label="Make (Optional)"
                      placeholder="Toyota"
                      {...form.register('make')}
                      error={form.formState.errors.make?.message}
                    />
                  </div>

                  <div>
                    <Input
                      label="Model (Optional)"
                      placeholder="Corolla"
                      {...form.register('model')}
                      error={form.formState.errors.model?.message}
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowAddForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      isLoading={addVehicleMutation.isPending}
                    >
                      Add Vehicle
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="space-y-4">
            {vehicles.length === 0 ? (
              <Card>
                <CardContent className="py-8">
                  <div className="text-center">
                    <Car className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                      {isNewSignup ? 'Add your first vehicle' : 'No vehicles added yet'}
                    </h3>
                    <p className="text-gray-600 mb-4">
                      {isNewSignup 
                        ? 'To use the E-Challan Assistant, please add at least one vehicle. You can add more later.'
                        : 'Add your first vehicle to get started with managing your traffic records.'
                      }
                    </p>
                    <Button
                      onClick={() => setShowAddForm(true)}
                      className="flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add Your First Vehicle
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              vehicles.map((vehicle: Vehicle) => (
                <Card key={vehicle.id}>
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getVehicleTypeIcon(vehicle.vehicleType)}
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {vehicle.registrationNumber}
                          </h3>
                          <p className="text-sm text-gray-600">
                            {vehicle.vehicleType}
                            {vehicle.make && vehicle.model && (
                              <span> • {vehicle.make} {vehicle.model}</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(vehicle.registrationNumber)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        disabled={isNewSignup && vehicles.length === 1}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}

          {/* Proceed Button for New Signups */}
          {isNewSignup && vehicles.length > 0 && (
            <Card className="mt-6">
              <CardContent className="py-6">
                <div className="text-center">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Ready to get started?
                  </h3>
                  <p className="text-gray-600 mb-4">
                    You've added {vehicles.length} vehicle{vehicles.length !== 1 ? 's' : ''}. 
                    You can add more later or proceed to start using the E-Challan Assistant.
                  </p>
                  <Button
                    onClick={handleProceedToChat}
                    className="bg-green-600 hover:bg-green-700 text-white px-6 py-2"
                  >
                    Proceed to Chat
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          </div>
        </div>
      </MainContent>
    </PageContainer>
  );
};

export default VehicleManagement;