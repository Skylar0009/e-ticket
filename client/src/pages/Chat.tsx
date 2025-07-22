import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Send,
  Bot,
  User,
  Car,
  ArrowLeft,
  Clock,
  MapPin,
  Calendar,
  CreditCard,
  AlertTriangle,
  CheckCircle,
  Settings,
  FileText,
} from "lucide-react";
import logoPath from "@assets/Frame 2_1750804210656.png";
import { useAuth } from "@/components/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";

interface Message {
  id: string;
  content: string;
  isUser: boolean;
  timestamp: Date;
}

interface Vehicle {
  id: number;
  registrationNumber: string;
  make?: string;
  model?: string;
  vehicleType: string;
  createdAt: Date;
}

interface Challan {
  id: number;
  vehicleNumber: string;
  challanNo: string;
  penalty: number;
  dueDate: string;
  offenseTime: string;
  violationType: string;
  placeOfViolation: string;
  owner: string;
  make: string;
  year: string;
  paid: boolean;
  cnic: string;
  createdAt: string;
}

interface VehicleChallansData {
  vehicleNumber: string;
  challans: Challan[];
  totalChallans: number;
  paidChallans: number;
  unpaidChallans: number;
  totalPenalty: number;
  authorized?: boolean;
  message?: string;
}

export default function Chat() {
  const { user, token } = useAuth();
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Fetch user's vehicles
  const { data: vehicles, isLoading: vehiclesLoading } = useQuery<Vehicle[]>({
    queryKey: ["/api/vehicles"],
    enabled: !!token,
  });

  // Initialize selectedVehicle from localStorage only for the current user
  useEffect(() => {
    if (user && vehicles && vehicles.length > 0) {
      const storedVehicle = localStorage.getItem('selectedVehicle');
      const storedUserCnic = localStorage.getItem('selectedVehicleUserCnic');

      // Only restore selected vehicle if it belongs to current user and exists in their vehicle list
      if (storedVehicle && storedUserCnic === user.cnic && vehicles.find(v => v.registrationNumber === storedVehicle)) {
        setSelectedVehicle(storedVehicle);
      } else {
        // Clear invalid/outdated selection
        localStorage.removeItem('selectedVehicle');
        localStorage.removeItem('selectedVehicleUserCnic');
        setSelectedVehicle(null);
      }
    } else if (user && vehicles && vehicles.length === 0) {
      // User has no vehicles, clear any stored selection
      localStorage.removeItem('selectedVehicle');
      localStorage.removeItem('selectedVehicleUserCnic');
      setSelectedVehicle(null);
    }
  }, [user, vehicles]);

  // Fetch challans for selected vehicle with CNIC verification
  const { data: vehicleChallans, isLoading: challansLoading, error } = useQuery<VehicleChallansData>({
    queryKey: [`/api/challans/vehicle/${encodeURIComponent(selectedVehicle || '')}?cnic=${user?.cnic || ''}`],
    enabled: !!selectedVehicle && !!user?.cnic,
    retry: 1, // Only retry once on failure
    staleTime: 0, // Always fetch fresh data
    refetchOnWindowFocus: false,
  });

  // Debug logging
  console.log("Selected vehicle:", selectedVehicle);
  console.log("Vehicle challans data:", vehicleChallans);
  console.log("Challans loading:", challansLoading);
  console.log("Error:", error);

  // Initialize welcome message and update when vehicle is selected
  useEffect(() => {
    if (selectedVehicle && !challansLoading) {
      if (vehicleChallans && vehicleChallans.authorized === false) {
        // Handle unauthorized access with confidentiality message
        const unauthorizedMessage: Message = {
          id: "unauthorized-access",
          content: vehicleChallans.message || "I'm sorry, I cannot provide information for this vehicle as it contains confidential details registered under a different CNIC. Vehicle information is protected for privacy and security reasons.",
          isUser: false,
          timestamp: new Date(),
        };
        setMessages([unauthorizedMessage]);
      } else if (vehicleChallans && vehicleChallans.totalChallans > 0) {
        const welcomeMessage: Message = {
          id: "vehicle-selected",
          content: `Now showing ${selectedVehicle}. I found ${vehicleChallans.totalChallans} challan(s) for this vehicle. Ask me anything about these challans!`,
          isUser: false,
          timestamp: new Date(),
        };
        setMessages([welcomeMessage]);
      } else {
        const noChallansMessage: Message = {
          id: "no-challans",
          content: `Great news! Vehicle ${selectedVehicle} has no traffic challans on record. This vehicle is violation-free!

You can still ask me questions about traffic rules, challan procedures, or general information.

**To test the challan functionality:**
Please add vehicle number "WDH 2359" through Profile Settings > Vehicle Management. This vehicle has 1 paid challan that will display with full details including:
- Challan number: #22831982
- Violation: Wrong Lane Driving 
- Status: PAID
- Penalty: PKR 2000`,
          isUser: false,
          timestamp: new Date(),
        };
        setMessages([noChallansMessage]);
      }
    } else if (!selectedVehicle && !vehiclesLoading) {
      const initialMessage: Message = {
        id: "welcome",
        content: `السلام علیکم ${user?.fullName}! Welcome to E-Challan Assistant. Please select one of your vehicles below to view its challans.`,
        isUser: false,
        timestamp: new Date(),
      };
      setMessages([initialMessage]);
    }
  }, [selectedVehicle, vehicleChallans, challansLoading, user?.fullName, vehiclesLoading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async (content: string) => {
    if (!content.trim() || !selectedVehicle) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      content: content.trim(),
      isUser: true,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    // Create a temporary message for streaming response
    const assistantMessageId = (Date.now() + 1).toString();
    const tempAssistantMessage: Message = {
      id: assistantMessageId,
      content: "",
      isUser: false,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, tempAssistantMessage]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: content.trim(),
          vehicleNumber: selectedVehicle,
          vehicleChallans: vehicleChallans?.challans || [],
          history: messages,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6));
                if (data.chunk) {
                  accumulatedContent += data.chunk;

                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId
                        ? { ...msg, content: accumulatedContent }
                        : msg,
                    ),
                  );
                }

                if (data.done) {
                  setIsLoading(false);
                  break;
                }
              } catch (e) {
                console.error("Error parsing SSE data:", e);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId
            ? { ...msg, content: "Sorry, I encountered an error. Please try again." }
            : msg,
        ),
      );
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const handleVehicleSelect = (vehicleNumber: string) => {
    if (!user) return;

    // Verify this vehicle belongs to the current user
    const vehicleExists = vehicles?.find(v => v.registrationNumber === vehicleNumber);
    if (!vehicleExists) {
      console.error('Attempted to select vehicle not owned by current user');
      return;
    }

    setSelectedVehicle(vehicleNumber);
    localStorage.setItem('selectedVehicle', vehicleNumber);
    localStorage.setItem('selectedVehicleUserCnic', user.cnic);
  };

  const handleBackToVehicles = () => {
    setSelectedVehicle(null);
    localStorage.removeItem('selectedVehicle'); // Clear persisted selection
    setMessages([]);
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (amount: number) => {
    return `PKR ${amount.toLocaleString()}`;
  };

  // Vehicle Selection View
  if (!selectedVehicle) {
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

              <Link href="/profile-settings">
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-white/50 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
                >
                  <Settings className="w-5 h-5" />
                </Button>
              </Link>
            </div>
          </div>
          <div className="h-1 bg-gradient-to-r from-green-400 via-green-300 to-green-500"></div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.isUser ? "justify-end" : "justify-start"}`}
            >
              <div className={`max-w-[85%] ${message.isUser ? "ml-4" : "mr-4"}`}>
                <Card
                  className={`p-4 shadow-sm transition-all duration-200 hover:shadow-md ${
                    message.isUser
                      ? "bg-green-600 text-white rounded-2xl rounded-br-md border-0"
                      : "bg-white border border-gray-100 rounded-2xl rounded-bl-md"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {!message.isUser && (
                      <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5 text-green-600" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {message.content}
                      </p>
                      <p
                        className={`text-xs mt-2 ${
                          message.isUser ? "text-green-100" : "text-gray-400"
                        }`}
                      >
                        {message.timestamp.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    {message.isUser && (
                      <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <User className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}
                  </div>
                </Card>
              </div>
            </div>
          ))}

          {/* Vehicle Selection Cards */}
          {!vehiclesLoading && vehicles && (
            <div className="px-2">
              <p className="text-sm text-gray-500 mb-4 text-center font-medium">
                Select a vehicle to view its challans:
              </p>
              <div className="grid gap-3">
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
              </div>
            </div>
          )}

          {vehiclesLoading && (
            <div className="flex justify-center items-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>
    );
  }

  // Chat View with Selected Vehicle
  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-green-50 to-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-600 via-green-700 to-green-800 text-white shadow-xl border-b border-green-500/20">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBackToVehicles}
                className="text-white hover:bg-white/20 p-2 rounded-lg"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="relative">
                <div className="w-10 h-10 bg-white/95 rounded-lg p-2 shadow-lg backdrop-blur-sm">
                  <Car className="w-full h-full text-green-600" />
                </div>
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full border border-white"></div>
              </div>
              <div className="flex flex-col">
                <h1 className="font-bold tracking-tight text-[#ffffff]">
                  {selectedVehicle}
                </h1>
                {vehicleChallans && (
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="secondary" className="bg-white/20 text-white text-xs">
                      {vehicleChallans.totalChallans} Challans
                    </Badge>
                    {vehicleChallans.unpaidChallans > 0 && (
                      <Badge variant="destructive" className="bg-red-500/80 text-white text-xs">
                        {vehicleChallans.unpaidChallans} Unpaid
                      </Badge>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                title="Chat History"
                className="bg-white/50 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
                onClick={() => {
                  // Save current state to return to chat with selected vehicle
                  localStorage.setItem('returnToChatAfterNavigation', 'true');
                  localStorage.setItem('selectedVehicle', selectedVehicle || '');
                  window.location.href = '/chat-history';
                }}
              >
                <FileText className="w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-white/50 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
                onClick={() => {
                  // Save current state to return to chat with selected vehicle
                  localStorage.setItem('returnToChatAfterNavigation', 'true');
                  localStorage.setItem('selectedVehicle', selectedVehicle || '');
                  window.location.href = '/profile-settings';
                }}
              >
                <Settings className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
        <div className="h-1 bg-gradient-to-r from-green-400 via-green-300 to-green-500"></div>
      </div>

      {/* Challan Summary */}
      {challansLoading ? (
        <div className="bg-white border-b border-gray-100 p-4">
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-600"></div>
            <span className="ml-2 text-sm text-gray-500">Loading challans...</span>
          </div>
        </div>
      ) : vehicleChallans && vehicleChallans.totalChallans > 0 ? (
        <div className="bg-white border-b border-gray-100 p-4">
          <div className="grid grid-cols-2 gap-4">
            <Card className="p-3 bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <div>
                  <p className="text-xs text-blue-600 font-medium">Total Challans</p>
                  <p className="text-lg font-bold text-blue-700">{vehicleChallans.totalChallans}</p>
                </div>
              </div>
            </Card>
            <Card className="p-3 bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-orange-600" />
                <div>
                  <p className="text-xs text-orange-600 font-medium">Total Penalty</p>
                  <p className="text-lg font-bold text-orange-700">{formatCurrency(vehicleChallans.totalPenalty)}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Challan List */}
          <div className="mt-4 space-y-2 max-h-40 overflow-y-auto">
            <h4 className="text-sm font-medium text-gray-700 mb-3">Challan Records:</h4>
            {vehicleChallans.challans.map((challan, index) => (
              <div key={challan.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border mb-2 hover:bg-gray-100 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-600 text-xs font-bold">
                    {index + 1}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-lg font-bold text-gray-800">#{challan.challanNo}</p>
                      <Badge 
                        className={`text-xs font-medium ${challan.paid ? 'bg-green-100 text-green-700 border-green-200' : 'bg-red-100 text-red-700 border-red-200'}`}
                        variant="outline"
                      >
                        {challan.paid ? 'PAID' : 'UNPAID'}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600 font-medium">{challan.violationType}</p>
                    <div className="flex items-center gap-4 mt-2">
                      <p className="text-xs text-gray-500 flex items-center">
                        <MapPin className="w-3 h-3 mr-1" />
                        {challan.placeOfViolation}
                      </p>
                      <p className="text-xs text-gray-500 flex items-center">
                        <Calendar className="w-3 h-3 mr-1" />
                        {formatDate(challan.dueDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 mt-1">
                      <p className="text-xs text-gray-500">
                        <span className="font-medium">Owner:</span> {challan.owner}
                      </p>
                      <p className="text-xs text-gray-500">
                        <span className="font-medium">CNIC:</span> {challan.cnic}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="text-right flex items-center">
                  {challan.paid ? (
                    <CheckCircle className="w-6 h-6 text-green-500 mr-3" />
                  ) : (
                    <AlertTriangle className="w-6 h-6 text-red-500 mr-3" />
                  )}
                  <div>
                    <p className="text-xl font-bold text-gray-800">{formatCurrency(challan.penalty)}</p>
                    <p className="text-xs text-gray-500">Penalty</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-yellow-50 border-b border-yellow-100 p-4">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-8 h-8 text-green-500" />
            <div>
              <h4 className="font-medium text-green-700">No Challans Found</h4>
              <p className="text-sm text-green-600">This vehicle has no traffic violations on record.</p>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.isUser ? "justify-end" : "justify-start"}`}
          >
            <div className={`max-w-[85%] ${message.isUser ? "ml-4" : "mr-4"}`}>
              <Card
                className={`p-4 shadow-sm transition-all duration-200 hover:shadow-md ${
                  message.isUser
                    ? "bg-green-600 text-white rounded-2xl rounded-br-md border-0"
                    : "bg-white border border-gray-100 rounded-2xl rounded-bl-md"
                }`}
              >
                <div className="flex items-start gap-3">
                  {!message.isUser && (
                    <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5 text-green-600" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {message.content}
                    </p>
                    <p
                      className={`text-xs mt-2 ${
                        message.isUser ? "text-green-100" : "text-gray-400"
                      }`}
                    >
                      {message.timestamp.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {message.isUser && (
                    <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5 text-white" />
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="max-w-[85%] mr-4">
              <Card className="p-4 bg-white border border-gray-100 rounded-2xl rounded-bl-md">
                <div className="flex items-center gap-3">
                  <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center">
                    <Bot className="w-3.5 h-3.5 text-green-600" />
                  </div>
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-100 bg-white p-4">
        <form onSubmit={handleSubmit} className="flex gap-3 items-end">
          <div className="flex-1 relative">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={`Ask about ${selectedVehicle}'s challans...`}
              className="w-full px-4 py-3 pr-12 border-gray-200 focus:border-green-500 focus:ring-green-500 rounded-2xl text-sm shadow-sm transition-all duration-200 focus:shadow-md"
              disabled={isLoading}
            />
          </div>
          <Button
            type="submit"
            disabled={isLoading || !inputValue.trim()}
            className="bg-green-600 hover:bg-green-700 disabled:bg-gray-300 w-12 h-12 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 flex-shrink-0"
          >
            <Send className="w-5 h-5" />
          </Button>
        </form>
      </div>
    </div>
  );
}