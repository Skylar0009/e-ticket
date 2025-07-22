import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import PageContainer, { MainContent } from '@/components/ui/PageContainer';
import { useAuth } from '@/components/AuthContext';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, User, Car, LogOut, Save, Edit, Trash2 } from 'lucide-react';
import { Link } from 'wouter';
import { z } from 'zod';

const vehicleTypes = ['Car', 'Motorcycle', 'Truck', 'Bus', 'Auto-rickshaw'] as const;

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  phoneNumber: z.string().min(10, 'Phone number must be at least 10 digits'),
});

const vehicleSchema = z.object({
  registrationNumber: z.string().regex(/^[A-Z]{3} \d{3,4}$/, 'Format: ABC 1234'),
  vehicleType: z.enum(vehicleTypes),
  make: z.string().optional(),
  model: z.string().optional(),
});

type ProfileForm = z.infer<typeof profileSchema>;
type VehicleForm = z.infer<typeof vehicleSchema>;

export default function ProfileSettings() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isAddingVehicle, setIsAddingVehicle] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any>(null);
  
  const [profileForm, setProfileForm] = useState<ProfileForm>({
    fullName: user?.fullName || '',
    phoneNumber: user?.phoneNumber || '',
  });
  
  const [vehicleForm, setVehicleForm] = useState<VehicleForm>({
    registrationNumber: '',
    vehicleType: 'Car',
    make: '',
    model: '',
  });

  // Fetch vehicles
  const { data: vehicles = [], isLoading: vehiclesLoading } = useQuery({
    queryKey: ['/api/vehicles'],
    enabled: !!user,
  });

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: (data: ProfileForm) => apiRequest('/api/auth/update-profile', 'PUT', data),
    onSuccess: () => {
      toast({ title: 'Profile updated successfully' });
      setIsEditingProfile(false);
      queryClient.invalidateQueries({ queryKey: ['/api/auth/verify'] });
    },
    onError: (error: any) => {
      toast({ title: 'Error updating profile', description: error.message, variant: 'destructive' });
    },
  });

  // Add vehicle mutation
  const addVehicleMutation = useMutation({
    mutationFn: (data: VehicleForm) => apiRequest('/api/vehicles', 'POST', data),
    onSuccess: () => {
      toast({ title: 'Vehicle added successfully' });
      setIsAddingVehicle(false);
      setVehicleForm({ registrationNumber: '', vehicleType: 'Car', make: '', model: '' });
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
    },
    onError: (error: any) => {
      toast({ title: 'Error adding vehicle', description: error.message, variant: 'destructive' });
    },
  });

  // Delete vehicle mutation
  const deleteVehicleMutation = useMutation({
    mutationFn: (registrationNumber: string) => apiRequest(`/api/vehicles/${registrationNumber}`, 'DELETE'),
    onSuccess: () => {
      toast({ title: 'Vehicle deleted successfully' });
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
    },
    onError: (error: any) => {
      toast({ title: 'Error deleting vehicle', description: error.message, variant: 'destructive' });
    },
  });

  const handleProfileSubmit = () => {
    try {
      const validatedData = profileSchema.parse(profileForm);
      updateProfileMutation.mutate(validatedData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({ title: 'Validation error', description: error.errors[0].message, variant: 'destructive' });
      }
    }
  };

  const handleVehicleSubmit = () => {
    try {
      const validatedData = vehicleSchema.parse(vehicleForm);
      addVehicleMutation.mutate(validatedData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({ title: 'Validation error', description: error.errors[0].message, variant: 'destructive' });
      }
    }
  };

  const vehicleCount = vehicles.length;
  const canAddVehicle = vehicleCount < 5;

  return (
    <PageContainer>
      <MainContent className="min-h-screen bg-gradient-to-b from-green-50 to-white p-4">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button 
                variant="outline" 
                size="sm" 
                className="rounded-xl"
                onClick={() => {
                  const shouldReturnToChat = localStorage.getItem('returnToChatAfterNavigation');
                  const selectedVehicle = localStorage.getItem('selectedVehicle');
                  
                  if (shouldReturnToChat === 'true' && selectedVehicle) {
                    // Return to chat with selected vehicle preserved
                    localStorage.removeItem('returnToChatAfterNavigation');
                    window.location.href = '/chat';
                  } else {
                    // Default navigation to vehicles page
                    window.location.href = '/vehicles';
                  }
                }}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Back to Chat
              </Button>
              <h1 className="text-2xl font-bold text-gray-900">Profile Settings</h1>
            </div>
          </div>

          {/* Profile Information */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5" />
                Profile Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isEditingProfile ? (
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input
                      id="fullName"
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="phoneNumber">Phone Number</Label>
                    <Input
                      id="phoneNumber"
                      value={profileForm.phoneNumber}
                      onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>CNIC</Label>
                    <Input value={user?.cnic} disabled className="mt-1 bg-gray-50" />
                    <p className="text-xs text-gray-500 mt-1">CNIC cannot be changed</p>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      onClick={handleProfileSubmit}
                      disabled={updateProfileMutation.isPending}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <Save className="w-4 h-4 mr-1" />
                      Save Changes
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => setIsEditingProfile(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <Label>Full Name</Label>
                    <p className="text-sm text-gray-900 mt-1">{user?.fullName}</p>
                  </div>
                  <div>
                    <Label>Phone Number</Label>
                    <p className="text-sm text-gray-900 mt-1">{user?.phoneNumber}</p>
                  </div>
                  <div>
                    <Label>CNIC</Label>
                    <p className="text-sm text-gray-900 mt-1">{user?.cnic}</p>
                  </div>
                  <Button 
                    onClick={() => setIsEditingProfile(true)}
                    variant="outline"
                    className="mt-4"
                  >
                    <Edit className="w-4 h-4 mr-1" />
                    Edit Profile
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Vehicle Management */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Car className="w-5 h-5" />
                Vehicle Management
                <span className="text-sm font-normal text-gray-500">({vehicleCount}/5)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Vehicle Form */}
              {isAddingVehicle && (
                <div className="border border-green-200 rounded-xl p-4 bg-green-50">
                  <h3 className="font-semibold text-green-800 mb-4">Add New Vehicle</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="registrationNumber">Registration Number</Label>
                      <Input
                        id="registrationNumber"
                        value={vehicleForm.registrationNumber}
                        onChange={(e) => setVehicleForm({ ...vehicleForm, registrationNumber: e.target.value.toUpperCase() })}
                        placeholder="ABC 1234"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="vehicleType">Vehicle Type</Label>
                      <select
                        id="vehicleType"
                        value={vehicleForm.vehicleType}
                        onChange={(e) => setVehicleForm({ ...vehicleForm, vehicleType: e.target.value as any })}
                        className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                      >
                        {vehicleTypes.map(type => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="make">Make (Optional)</Label>
                      <Input
                        id="make"
                        value={vehicleForm.make}
                        onChange={(e) => setVehicleForm({ ...vehicleForm, make: e.target.value })}
                        placeholder="e.g., Toyota"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="model">Model (Optional)</Label>
                      <Input
                        id="model"
                        value={vehicleForm.model}
                        onChange={(e) => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                        placeholder="e.g., Corolla"
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <Button 
                      onClick={handleVehicleSubmit}
                      disabled={addVehicleMutation.isPending}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <Save className="w-4 h-4 mr-1" />
                      Add Vehicle
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => setIsAddingVehicle(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {/* Vehicle List */}
              <div className="space-y-3">
                {vehiclesLoading ? (
                  <p className="text-center text-gray-500 py-8">Loading vehicles...</p>
                ) : vehicles.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">No vehicles added yet</p>
                ) : (
                  vehicles.map((vehicle: any) => (
                    <div key={vehicle.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-xl bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                          <Car className="w-5 h-5 text-green-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{vehicle.registrationNumber}</p>
                          <p className="text-sm text-gray-500">
                            {vehicle.vehicleType}
                            {vehicle.make && ` • ${vehicle.make}`}
                            {vehicle.model && ` ${vehicle.model}`}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteVehicleMutation.mutate(vehicle.registrationNumber)}
                        disabled={deleteVehicleMutation.isPending}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Vehicle Button */}
              {!isAddingVehicle && (
                <Button
                  onClick={() => setIsAddingVehicle(true)}
                  disabled={!canAddVehicle}
                  variant="outline"
                  className="w-full border-dashed border-2 border-green-300 hover:border-green-400 hover:bg-green-50"
                >
                  <Car className="w-4 h-4 mr-2" />
                  {canAddVehicle ? 'Add Vehicle' : 'Maximum 5 vehicles allowed'}
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Logout Section */}
          <Card className="shadow-sm">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">Logout</h3>
                  <p className="text-sm text-gray-500">Sign out of your account</p>
                </div>
                <Button 
                  onClick={logout}
                  variant="outline"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Logout
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </MainContent>
    </PageContainer>
  );
}