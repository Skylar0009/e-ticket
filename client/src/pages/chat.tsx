import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "../lib/auth-context";
import { challanApi, chatApi } from "../lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, ArrowLeft, Settings, MessageCircle, Car } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Vehicle, Challan } from "@shared/schema";

export default function ChatPage() {
  const [, navigate] = useLocation();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [message, setMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<{ message: string; response: string; timestamp: Date }[]>([]);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load selected vehicle from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("selectedVehicle");
    if (saved) {
      try {
        const vehicle = JSON.parse(saved);
        setSelectedVehicle(vehicle);
      } catch (error) {
        console.error("Error parsing saved vehicle:", error);
        navigate("/vehicle-selection");
      }
    } else {
      navigate("/vehicle-selection");
    }
  }, [navigate]);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  // Fetch challans for selected vehicle
  const { data: challanData, isLoading: challansLoading } = useQuery({
    queryKey: ["challans", selectedVehicle?.registrationNumber],
    queryFn: () => challanApi.getByVehicle(selectedVehicle!.registrationNumber),
    enabled: !!selectedVehicle,
  });

  // Send chat message mutation
  const sendMessageMutation = useMutation({
    mutationFn: (msg: string) => chatApi.sendMessage(msg, selectedVehicle?.registrationNumber),
    onSuccess: (data) => {
      setChatHistory(prev => [...prev, {
        message: message,
        response: data.response,
        timestamp: new Date()
      }]);
      setMessage("");
    },
    onError: (error: Error) => {
      toast({
        title: "Chat error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    
    sendMessageMutation.mutate(message);
  };

  const handleBackToVehicles = () => {
    localStorage.removeItem("selectedVehicle");
    navigate("/vehicle-selection");
  };

  // Redirect to other pages (maintaining chatbot-focused flow as per requirements)
  const handleNavigation = (path: string) => {
    toast({
      title: "Redirecting to chatbot",
      description: "All services are available through the AI assistant",
    });
    // Instead of navigating, focus on chat input
    document.querySelector('input[type="text"]')?.focus();
  };

  if (!selectedVehicle) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-green-600" />
          <p className="mt-2 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gradient-to-br from-green-50 to-blue-50 flex flex-col">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Button variant="outline" size="sm" onClick={handleBackToVehicles}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <div className="flex items-center space-x-2">
              <Car className="h-5 w-5 text-green-600" />
              <div>
                <div className="font-semibold font-mono">{selectedVehicle.registrationNumber}</div>
                <div className="text-xs text-gray-600">{selectedVehicle.makeModel}</div>
              </div>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm" onClick={() => handleNavigation("/settings")}>
              <Settings className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex max-w-6xl mx-auto w-full">
        
        {/* Left Sidebar - Vehicle Info */}
        <div className="w-80 bg-white border-r p-4 overflow-y-auto">
          <div className="space-y-4">
            
            {/* Vehicle Details */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Vehicle Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div><strong>Registration:</strong> {selectedVehicle.registrationNumber}</div>
                <div><strong>Make/Model:</strong> {selectedVehicle.makeModel}</div>
                <div><strong>Type:</strong> {selectedVehicle.vehicleType}</div>
                {selectedVehicle.year && <div><strong>Year:</strong> {selectedVehicle.year}</div>}
                {selectedVehicle.color && <div><strong>Color:</strong> {selectedVehicle.color}</div>}
              </CardContent>
            </Card>

            {/* Challan Summary */}
            {challansLoading ? (
              <Card>
                <CardContent className="p-4 text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-green-600" />
                  <p className="text-sm text-gray-600 mt-2">Loading challans...</p>
                </CardContent>
              </Card>
            ) : challanData && challanData.authorized ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Challan Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Total Challans</span>
                    <Badge variant="outline">{challanData.totalChallans}</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Paid</span>
                    <Badge variant="outline" className="bg-green-50 text-green-700">
                      {challanData.paidChallans}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Unpaid</span>
                    <Badge variant="outline" className="bg-red-50 text-red-700">
                      {challanData.unpaidChallans}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t">
                    <span className="text-sm font-semibold">Total Penalty</span>
                    <span className="font-bold text-lg">PKR {challanData.totalPenalty.toLocaleString()}</span>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-sm text-gray-600">No challans found for this vehicle</p>
                </CardContent>
              </Card>
            )}

            {/* Recent Challans */}
            {challanData && challanData.challans.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Recent Challans</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {challanData.challans.slice(0, 3).map((challan: Challan) => (
                    <div key={challan.id} className="p-3 bg-gray-50 rounded-lg">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="font-semibold text-sm">{challan.violationType}</div>
                          <div className="text-xs text-gray-600">{challan.placeOfViolation}</div>
                          <div className="text-xs text-gray-600">{challan.dueDate}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-sm">PKR {challan.penalty}</div>
                          <Badge 
                            variant={challan.paid ? "default" : "destructive"} 
                            className="text-xs"
                          >
                            {challan.paid ? "Paid" : "Unpaid"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col">
          
          {/* Chat Messages */}
          <div className="flex-1 p-4 overflow-y-auto">
            <div className="space-y-4 max-w-3xl">
              
              {/* Welcome Message */}
              <div className="bg-green-100 p-4 rounded-lg">
                <div className="flex items-start space-x-3">
                  <div className="bg-green-600 p-2 rounded-full">
                    <MessageCircle className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <div className="font-semibold text-green-800">E-Challan Assistant</div>
                    <div className="text-green-700 mt-1">
                      Welcome! I'm here to help you with your traffic challans for vehicle {selectedVehicle.registrationNumber}. 
                      You can ask me to:
                      <ul className="mt-2 list-disc list-inside text-sm space-y-1">
                        <li>View your challan details</li>
                        <li>Help with payment process</li>
                        <li>Raise a dispute</li>
                        <li>Check dispute status</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {/* Chat History */}
              {chatHistory.map((chat, index) => (
                <div key={index} className="space-y-3">
                  {/* User Message */}
                  <div className="flex justify-end">
                    <div className="bg-blue-500 text-white p-3 rounded-lg max-w-xs lg:max-w-md">
                      {chat.message}
                    </div>
                  </div>
                  
                  {/* AI Response */}
                  <div className="flex justify-start">
                    <div className="bg-white p-4 rounded-lg max-w-xs lg:max-w-2xl border shadow-sm">
                      <div className="flex items-start space-x-3">
                        <div className="bg-green-100 p-2 rounded-full">
                          <MessageCircle className="h-4 w-4 text-green-600" />
                        </div>
                        <div>
                          <div className="font-semibold text-gray-800 text-sm">E-Challan Assistant</div>
                          <div className="text-gray-700 mt-1 whitespace-pre-wrap">
                            {chat.response}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Message Input */}
          <div className="p-4 border-t bg-white">
            <form onSubmit={handleSendMessage} className="flex space-x-2 max-w-3xl">
              <Input
                type="text"
                placeholder="Ask me about your challans, payments, or raise a dispute..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={sendMessageMutation.isPending}
                className="flex-1"
              />
              <Button 
                type="submit" 
                disabled={sendMessageMutation.isPending || !message.trim()}
              >
                {sendMessageMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}