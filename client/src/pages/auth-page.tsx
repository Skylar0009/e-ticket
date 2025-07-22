import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "../lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Loader2, Shield, Car } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function AuthPage() {
  const [, navigate] = useLocation();
  const { user, checkCnic, login, register } = useAuth();
  const { toast } = useToast();
  
  const [currentStep, setCurrentStep] = useState<"cnic" | "login" | "register">("cnic");
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    cnic: "",
    password: "",
    fullName: "",
    phoneNumber: "",
  });

  // Redirect if already logged in
  if (user) {
    navigate("/vehicle-selection");
    return null;
  }

  const formatCnic = (value: string) => {
    // Remove all non-digit characters and limit to 13 digits
    const digits = value.replace(/\D/g, "").slice(0, 13);
    return digits;
  };

  const formatPhoneNumber = (value: string) => {
    // Remove all non-digit characters
    let digits = value.replace(/\D/g, "");
    
    // Handle Pakistani numbers starting with +92 or 0
    if (digits.startsWith("92")) {
      digits = digits.slice(2);
    } else if (digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    
    // Ensure it starts with 3 and is max 10 digits
    if (digits.startsWith("3")) {
      return digits.slice(0, 10);
    }
    
    return digits.slice(0, 10);
  };

  const handleCnicSubmit = async () => {
    if (formData.cnic.length !== 13) {
      toast({
        title: "Invalid CNIC",
        description: "CNIC must be exactly 13 digits",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      const result = await checkCnic(formData.cnic);
      if (result.exists) {
        setCurrentStep("login");
      } else {
        setCurrentStep("register");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to check CNIC. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!formData.password) {
      toast({
        title: "Password required",
        description: "Please enter your password",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await login(formData.cnic, formData.password);
      navigate("/vehicle-selection");
    } catch (error) {
      // Error handling is done in the login function
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!formData.password || !formData.fullName || !formData.phoneNumber) {
      toast({
        title: "Missing information",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    if (formData.password.length < 6) {
      toast({
        title: "Invalid password",
        description: "Password must be at least 6 characters long",
        variant: "destructive",
      });
      return;
    }

    const phonePattern = /^3\d{9}$/;
    if (!phonePattern.test(formData.phoneNumber)) {
      toast({
        title: "Invalid phone number",
        description: "Please enter a valid Pakistani mobile number",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await register(formData.cnic, formData.password, formData.fullName, formData.phoneNumber);
      navigate("/vehicles");
    } catch (error) {
      // Error handling is done in the register function
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setCurrentStep("cnic");
    setFormData({
      cnic: "",
      password: "",
      fullName: "",
      phoneNumber: "",
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        
        {/* Left side - Authentication Form */}
        <Card className="w-full max-w-md mx-auto">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="bg-green-100 p-3 rounded-full">
                <Shield className="h-8 w-8 text-green-600" />
              </div>
            </div>
            <CardTitle className="text-2xl font-bold text-gray-900">
              E-Challan Assistant
            </CardTitle>
            <p className="text-gray-600">
              {currentStep === "cnic" && "Enter your CNIC to continue"}
              {currentStep === "login" && "Welcome back! Please sign in"}
              {currentStep === "register" && "Create your account"}
            </p>
          </CardHeader>
          
          <CardContent className="space-y-4">
            {currentStep === "cnic" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="cnic">CNIC Number</Label>
                  <Input
                    id="cnic"
                    type="text"
                    placeholder="e.g. 3520084929282"
                    value={formData.cnic}
                    onChange={(e) =>
                      setFormData({ ...formData, cnic: formatCnic(e.target.value) })
                    }
                    className="text-center text-lg"
                    maxLength={13}
                  />
                  <p className="text-sm text-gray-500">Enter your 13-digit CNIC number</p>
                </div>
                
                <Button
                  onClick={handleCnicSubmit}
                  disabled={isLoading || formData.cnic.length !== 13}
                  className="w-full"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Checking CNIC...
                    </>
                  ) : (
                    "Continue"
                  )}
                </Button>
              </>
            )}

            {currentStep === "login" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="cnic-display">CNIC</Label>
                  <div className="bg-gray-50 p-3 rounded-md text-center font-mono">
                    {formData.cnic}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                  />
                </div>
                
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    onClick={resetForm}
                    className="flex-1"
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleLogin}
                    disabled={isLoading}
                    className="flex-1"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      "Sign In"
                    )}
                  </Button>
                </div>
              </>
            )}

            {currentStep === "register" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="cnic-display">CNIC</Label>
                  <div className="bg-gray-50 p-3 rounded-md text-center font-mono">
                    {formData.cnic}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    type="text"
                    placeholder="Enter your full name"
                    value={formData.fullName}
                    onChange={(e) =>
                      setFormData({ ...formData, fullName: e.target.value })
                    }
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="phoneNumber">Mobile Number</Label>
                  <div className="flex">
                    <div className="bg-gray-50 px-3 py-2 rounded-l-md border border-r-0 text-sm text-gray-600">
                      +92
                    </div>
                    <Input
                      id="phoneNumber"
                      type="text"
                      placeholder="3001234567"
                      value={formData.phoneNumber}
                      onChange={(e) =>
                        setFormData({ ...formData, phoneNumber: formatPhoneNumber(e.target.value) })
                      }
                      className="rounded-l-none"
                      maxLength={10}
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Create a password (min 6 characters)"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                  />
                </div>
                
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    onClick={resetForm}
                    className="flex-1"
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleRegister}
                    disabled={isLoading}
                    className="flex-1"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating account...
                      </>
                    ) : (
                      "Create Account"
                    )}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Right side - Hero Section */}
        <div className="text-center lg:text-left space-y-6">
          <div className="flex justify-center lg:justify-start">
            <div className="bg-green-100 p-4 rounded-full">
              <Car className="h-12 w-12 text-green-600" />
            </div>
          </div>
          
          <div>
            <h1 className="text-4xl lg:text-5xl font-bold text-gray-900 mb-4">
              Punjab Government
              <br />
              <span className="text-green-600">E-Challan Assistant</span>
            </h1>
            <p className="text-xl text-gray-600 mb-6">
              Your digital companion for traffic violation management and payment processing
            </p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <div className="text-green-600 font-semibold mb-2">✓ View Challans</div>
              <div className="text-gray-600 text-sm">Check your traffic violations and penalty details</div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <div className="text-green-600 font-semibold mb-2">✓ Pay Online</div>
              <div className="text-gray-600 text-sm">Secure payment through JazzCash and Easypaisa</div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <div className="text-green-600 font-semibold mb-2">✓ Raise Disputes</div>
              <div className="text-gray-600 text-sm">Challenge incorrect challans with AI assistance</div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm border">
              <div className="text-green-600 font-semibold mb-2">✓ AI Chat Support</div>
              <div className="text-gray-600 text-sm">Get help in English, Urdu, and local languages</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}