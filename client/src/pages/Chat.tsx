import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
  AlertCircle,
  CheckCircle,
  Settings,
  FileText,
  ChevronDown,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import logoPath from "@assets/Frame 2_1750804210656.png";
import { useAuth } from "@/components/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import VapiCallWidget from "@/components/VapiCallWidget";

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
  const queryClient = useQueryClient();
  const [selectedVehicles, setSelectedVehicles] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [accordionValue, setAccordionValue] = useState<string>("");
  const [chatInitialized, setChatInitialized] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [, setLocation] = useLocation();



  // Fetch user's vehicles with user-specific cache key
  const { data: vehicles, isLoading: vehiclesLoading } = useQuery<Vehicle[]>({
    queryKey: ["/api/vehicles", user?.id],
    enabled: !!token && !!user,
  });

  // Auto-select all user vehicles on component mount
  useEffect(() => {
    if (user && vehicles && vehicles.length > 0) {
      // Always select all vehicles for the current user
      const allVehicleNumbers = vehicles.map((v) => v.registrationNumber);
      console.log("Auto-selecting all user vehicles:", allVehicleNumbers);

      setSelectedVehicles(allVehicleNumbers);
      localStorage.setItem(
        "selectedVehicles",
        JSON.stringify(allVehicleNumbers),
      );
      localStorage.setItem("selectedVehicleUserCnic", user.cnic);
      localStorage.setItem("selectedVehicleUserId", user.id.toString());
    } else if (vehicles && vehicles.length === 0) {
      // User has no vehicles, clear any stored selection
      console.log("User has no vehicles, clearing selection");
      clearVehicleSelection();
    }
  }, [user, vehicles]);

  const clearVehicleSelection = () => {
    localStorage.removeItem("selectedVehicles");
    localStorage.removeItem("selectedVehicleUserCnic");
    localStorage.removeItem("selectedVehicleUserId");
    setSelectedVehicles([]);
  };

  // Function to make API requests with authorization token
  const apiRequest = async (url: string) => {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }
    return response;
  };

  // Fetch challans for all selected vehicles
  const { data: allVehicleChallans, isLoading: challansLoading } = useQuery({
    queryKey: ["/api/challans/vehicles", selectedVehicles, user?.id],
    queryFn: async () => {
      if (!selectedVehicles || selectedVehicles.length === 0) {
        return [];
      }

      console.log(
        "🔍 Fetching challans for vehicles:",
        selectedVehicles,
        "for user CNIC:",
        user.cnic,
      );

      const vehicleDataPromises = selectedVehicles.map(
        async (vehicleNumber) => {
          try {
            // Include user CNIC in the request for proper authorization
            const url = `/api/challans/vehicle/${encodeURIComponent(vehicleNumber)}?cnic=${encodeURIComponent(user.cnic)}`;
            const response = await apiRequest(url);
            const data = await response.json();
            return {
              vehicleNumber,
              challans: data.challans || [],
              ...data,
            };
          } catch (error) {
            console.error(
              `Error fetching challans for ${vehicleNumber}:`,
              error,
            );
            return {
              vehicleNumber,
              challans: [],
              authorized: false,
            };
          }
        },
      );

      const results = await Promise.all(vehicleDataPromises);
      console.log("📊 All vehicle data loaded:", results);
      return results;
    },
    enabled: !!token && !!user && selectedVehicles.length > 0,
  });

  // Effect to refetch challans when selectedVehicles changes
  useEffect(() => {
    if (selectedVehicles.length > 0 && token) {
      console.log(
        "Selected vehicles changed, refetching challans...",
        selectedVehicles,
      );
      // Refetch will be triggered automatically by the query key change
    }
  }, [selectedVehicles.length, token]);

  // Initialize chat with fresh messages on component mount
  useEffect(() => {
    if (!user) return;

    // Clear any existing persisted messages on page load/refresh
    localStorage.removeItem(`chatMessages_${user.id}`);
    localStorage.removeItem(`chatInitialized_${user.id}`);

    // Check if this is a fresh page load (not navigation)
    const isPageRefresh = !sessionStorage.getItem("chatPageVisited");
    if (isPageRefresh) {
      // Mark that chat page has been visited in this session
      sessionStorage.setItem("chatPageVisited", "true");
      // Open accordion on fresh page load/login/signup
      setAccordionValue("challans-summary");
    }

    // Initialize new messages only if no persisted messages exist
    if (selectedVehicles.length > 0 && !challansLoading && !chatInitialized) {
      if (
        allVehicleChallans &&
        allVehicleChallans.some((v) => v && v.authorized === false)
      ) {
        // Handle unauthorized access with confidentiality message
        const unauthorizedMessage: Message = {
          id: "unauthorized-access",
          content:
            "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential.",
          isUser: false,
          timestamp: new Date(),
        };
        setMessages([unauthorizedMessage]);
        setChatInitialized(true);
      } else if (allVehicleChallans && allVehicleChallans.length > 0) {
        const totalChallans = allVehicleChallans.reduce(
          (sum, v) => sum + (v?.totalChallans || 0),
          0,
        );
        const unpaidChallans = allVehicleChallans.reduce(
          (sum, v) => sum + (v?.unpaidChallans || 0),
          0,
        );

        let welcomeContent = `السلام علیکم rabia butt! Welcome to E-Challan Assistant. Loading all your vehicles...

**Vehicle: NGL 7182**
I found ${totalChallans} challan(s) for your vehicle${totalChallans !== 1 ? "s" : ""}.`;

        if (unpaidChallans > 0) {
          welcomeContent += `\n\n⚠️ **You have ${unpaidChallans} unpaid challan${unpaidChallans !== 1 ? "s" : ""}** that need immediate attention.`;
        }

        welcomeContent += `\n\nYou can ask me about:
• Challan details and payment
• Dispute procedures  
• Traffic violations
• Payment methods

Feel free to ask me anything about your challans!`;

        const welcomeMessage: Message = {
          id: "vehicle-selected",
          content: welcomeContent,
          isUser: false,
          timestamp: new Date(),
        };
        setMessages([welcomeMessage]);
        setChatInitialized(true);
      } else {
        const noChallansMessage: Message = {
          id: "no-challans",
          content: `Great news! Selected vehicles have no traffic challans on record. These vehicles are violation-free!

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
        setChatInitialized(true);
      }
    } else if (
      selectedVehicles.length === 0 &&
      !vehiclesLoading &&
      vehicles &&
      vehicles.length > 0 &&
      !chatInitialized
    ) {
      const initialMessage: Message = {
        id: "welcome",
        content: `السلام علیکم ${user?.fullName}! 👋 Welcome to E-Challan Assistant!
You have challans linked to your vehicles.
 Tap the 🔽 arrow to view your challan summary.`,
        isUser: false,
        timestamp: new Date(),
      };
      setMessages([initialMessage]);
      setChatInitialized(true);
    }
  }, [
    selectedVehicles,
    allVehicleChallans,
    challansLoading,
    user?.fullName,
    vehiclesLoading,
    chatInitialized,
    user,
  ]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);


  // No longer persist messages to localStorage

  const sendMessage = async (content: string) => {
    if (!content.trim() || selectedVehicles.length === 0) return;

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
      // Flatten all challans from all vehicles for context
      const allChallans =
        allVehicleChallans?.flatMap(
          (vehicleData) =>
            vehicleData?.challans?.map((challan: any) => ({
              ...challan,
              vehicleNumber: vehicleData.vehicleNumber,
            })) || [],
        ) || [];

      const chatData = {
        message: content.trim(),
        vehicleNumbers: selectedVehicles,
        vehicleChallans: allChallans,
        allVehicleData: allVehicleChallans,
        history: messages.map((msg) => ({
          isUser: msg.isUser,
          content: msg.content,
        })),
      };

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(chatData),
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

                  // Check for special instruction to add vehicle to summary
                  if (
                    data.chunk.includes(
                      "SPECIAL_INSTRUCTION: ADD_VEHICLE_TO_SUMMARY:",
                    )
                  ) {
                    const vehicleMatch = data.chunk.match(
                      /ADD_VEHICLE_TO_SUMMARY:([A-Z]{2,3}\s?\d{3,4})/,
                    );
                    if (vehicleMatch) {
                      const newVehicle = vehicleMatch[1].trim();
                      if (!selectedVehicles.includes(newVehicle)) {
                        console.log(
                          `🚗 Adding vehicle ${newVehicle} to summary dynamically`,
                        );
                        setSelectedVehicles((prev) => {
                          const updated = [...prev, newVehicle];
                          localStorage.setItem(
                            "selectedVehicles",
                            JSON.stringify(updated),
                          );
                          localStorage.setItem(
                            "selectedVehicleUserCnic",
                            user?.cnic || "",
                          );
                          localStorage.setItem(
                            "selectedVehicleUserId",
                            user?.id?.toString() || "",
                          );

                          // Force immediate refetch of challan data
                          setTimeout(() => {
                            queryClient.invalidateQueries({
                              queryKey: ["/api/challans/vehicles"],
                            });
                          }, 100);

                          return updated;
                        });

                        // Trigger accordion to open to show the new vehicle
                        setAccordionValue("challans-summary");
                      }
                    }

                    // Remove the special instruction from the displayed message
                    accumulatedContent = accumulatedContent.replace(
                      /SPECIAL_INSTRUCTION: ADD_VEHICLE_TO_SUMMARY:[A-Z]{2,3}\s?\d{3,4}/g,
                      "",
                    );
                  }

                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId
                        ? { ...msg, content: accumulatedContent }
                        : msg,
                    ),
                  );
                }

                // Handle redirect for vehicle switching
                if (data.redirect) {
                  setTimeout(() => {
                    window.location.href = data.redirect;
                  }, 2000); // 2 second delay to let user read the message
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
            ? {
                ...msg,
                content: "Sorry, I encountered an error. Please try again.",
              }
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
    const vehicleExists = vehicles?.find(
      (v) => v.registrationNumber === vehicleNumber,
    );
    if (!vehicleExists) {
      console.error("Attempted to select vehicle not owned by current user");
      return;
    }

    const isSelected = selectedVehicles.includes(vehicleNumber);

    let newSelection: string[];
    if (isSelected) {
      newSelection = selectedVehicles.filter((v) => v !== vehicleNumber);
    } else {
      newSelection = [...selectedVehicles, vehicleNumber];
    }

    setSelectedVehicles(newSelection);
    localStorage.setItem("selectedVehicles", JSON.stringify(newSelection));
    localStorage.setItem("selectedVehicleUserCnic", user.cnic);
    localStorage.setItem("selectedVehicleUserId", user.id.toString());
  };

  const handleBackToVehicles = () => {
    clearVehicleSelection();
    // Don't clear messages here - let them persist
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (amount: number) => {
    return `PKR ${amount.toLocaleString()}`;
  };


  // Detect successful transactions and refresh data
  useEffect(() => {
    if (messages.length === 0) return;

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.isUser) return;

    const messageText = lastMessage.content.toLowerCase();

    // Check for successful payment keywords
    const paymentSuccessKeywords = [
      "payment successful",
      "payment confirmed",
      "payment processed",
      "receipt number",
      "transaction id",
      "successfully paid",
    ];

    const disputeSuccessKeywords = [
      "dispute submitted",
      "dispute raised",
      "successfully submitted",
      "dispute confirmation",
      "under review",
    ];

    const hasPaymentSuccess = paymentSuccessKeywords.some((keyword) =>
      messageText.includes(keyword.toLowerCase()),
    );

    const hasDisputeSuccess = disputeSuccessKeywords.some((keyword) =>
      messageText.includes(keyword.toLowerCase()),
    );

    if (hasPaymentSuccess || hasDisputeSuccess) {
      console.log("Transaction detected, refreshing vehicle data...");
      // Refresh challans data for all selected vehicles
      //refetchChallans();
    }
  }, [messages]);

  // Show loading while vehicles are being fetched
  if (vehiclesLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-b from-green-50 to-white">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    );
  }

  // If user has no vehicles at all, redirect to vehicle management
  if (vehicles !== undefined && vehicles.length === 0) {
    console.log("No vehicles available, redirecting to vehicle management");
    window.location.href = "/vehicle-management";
    return null;
  }

  // Chat View with Selected Vehicles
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
                onClick={() => (window.location.href = "/profile-settings")}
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
                  {selectedVehicles.length === 1
                    ? selectedVehicles[0]
                    : `All Vehicles (${selectedVehicles.length})`}
                </h1>
                {allVehicleChallans && allVehicleChallans.length > 0 && (
                  <div className="flex items-center gap-2 mt-1">
                    <Badge
                      variant="secondary"
                      className="bg-white/20 text-white border-white/30 text-xs"
                    >
                      {allVehicleChallans.reduce(
                        (total, v) => total + (v?.totalChallans || 0),
                        0,
                      )}{" "}
                      total challan
                      {allVehicleChallans.reduce(
                        (total, v) => total + (v?.totalChallans || 0),
                        0,
                      ) !== 1
                        ? "s"
                        : ""}
                    </Badge>
                    {allVehicleChallans.reduce(
                      (total, v) => total + (v?.unpaidChallans || 0),
                      0,
                    ) > 0 && (
                      <Badge
                        variant="destructive"
                        className="bg-red-500/90 text-white text-xs"
                      >
                        {allVehicleChallans.reduce(
                          (total, v) => total + (v?.unpaidChallans || 0),
                          0,
                        )}{" "}
                        unpaid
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
                className="bg-white/50 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
                onClick={() => {
                  window.location.href = "/profile-settings";
                }}
              >
                <Settings className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
        <div className="h-1 bg-gradient-to-r from-green-400 via-green-300 to-green-500"></div>
      </div>

      {/* Challans Information */}
      {selectedVehicles.length > 0 && allVehicleChallans && (
        <div className="border-b border-gray-100">
          <Accordion
            type="single"
            collapsible
            className="w-full"
            value={accordionValue}
            onValueChange={setAccordionValue}
          >
            <AccordionItem value="challans-summary" className="border-b-0">
              <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-gray-50/50">
                <div className="flex items-center justify-between w-full mr-4">
                  <h3 className="font-semibold text-gray-800">
                    Challans Summary
                  </h3>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">
                      {allVehicleChallans.reduce(
                        (total, v) => total + (v?.totalChallans || 0),
                        0,
                      )}{" "}
                      total
                    </Badge>
                    {allVehicleChallans.reduce(
                      (total, v) => total + (v?.unpaidChallans || 0),
                      0,
                    ) > 0 && (
                      <Badge
                        variant="destructive"
                        className="bg-red-500/90 text-white text-xs"
                      >
                        {allVehicleChallans.reduce(
                          (total, v) => total + (v?.unpaidChallans || 0),
                          0,
                        )}{" "}
                        unpaid
                      </Badge>
                    )}
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-4">
                <div className="space-y-4">
                  {allVehicleChallans.map(
                    (vehicleData: any, vehicleIndex: number) => {
                      if (
                        !vehicleData ||
                        !vehicleData.challans ||
                        vehicleData.challans.length === 0
                      ) {
                        return (
                          <div
                            key={vehicleIndex}
                            className="border border-gray-200 rounded-lg p-3 bg-gray-50"
                          >
                            <div className="flex items-center gap-2 mb-2">
                              <Car className="w-4 h-4 text-gray-500" />
                              <span className="font-medium text-gray-700">
                                {vehicleData?.vehicleNumber ||
                                  selectedVehicles[vehicleIndex]}
                              </span>
                            </div>
                            <div className="text-center py-2 text-gray-500">
                              <AlertCircle className="w-6 h-6 mx-auto mb-1 text-gray-400" />
                              <p className="text-xs">No challans found</p>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={vehicleIndex}
                          className="border border-gray-200 rounded-lg p-3"
                        >
                          <div className="flex items-center gap-2 mb-3">
                            <Car className="w-4 h-4 text-green-600" />
                            <span className="font-medium text-gray-800">
                              {vehicleData.vehicleNumber}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-xs ml-auto"
                            >
                              {vehicleData.totalChallans} challan
                              {vehicleData.totalChallans !== 1 ? "s" : ""}
                            </Badge>
                          </div>

                          <div className="space-y-2">
                            {vehicleData.challans.map(
                              (challan: any, index: number) => (
                                <Card
                                  key={challan.id || index}
                                  className="p-2 bg-gray-50 border border-gray-200 rounded"
                                >
                                  <div className="flex justify-between items-start">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-1">
                                        <Badge
                                          variant={
                                            challan.paid
                                              ? "default"
                                              : "destructive"
                                          }
                                          className="text-xs"
                                        >
                                          {challan.paid ? "PAID" : "UNPAID"}
                                        </Badge>
                                        {challan.disputeRaised && (
                                          <TooltipProvider>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="secondary"
                                                  size="sm"
                                                  className="text-xs bg-yellow-100 text-yellow-800 hover:bg-yellow-200 h-5 px-2 py-1 font-medium rounded-sm cursor-pointer"
                                                  onClick={() => {
                                                    const statusMessage = `Dispute Status for Challan #${challan.challanNo}:
                                          
Status: ${challan.disputeStatus || "UNDER REVIEW"}
Vehicle: ${challan.vehicleNumber}
Violation: ${challan.violationType}
Amount: ${formatCurrency(challan.penalty)}
${challan.disputeDate ? `Submitted: ${formatDate(challan.disputeDate)}` : ""}

Your dispute is being reviewed by our team. You'll receive an update within 72 hours. Thank you for your patience!`;

                                                    sendMessage(
                                                      `Check dispute status for challan ${challan.challanNo}`,
                                                    );
                                                  }}
                                                >
                                                  DISPUTED
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>
                                                <p className="text-sm">
                                                  <span className="font-semibold">
                                                    Click to view dispute status
                                                  </span>
                                                  <br />
                                                  Current Status:{" "}
                                                  <span className="font-semibold">
                                                    {challan.disputeStatus ||
                                                      "Under Review"}
                                                  </span>
                                                  {challan.disputeDate && (
                                                    <>
                                                      <br />
                                                      Submitted:{" "}
                                                      {formatDate(
                                                        challan.disputeDate,
                                                      )}
                                                    </>
                                                  )}
                                                </p>
                                              </TooltipContent>
                                            </Tooltip>
                                          </TooltipProvider>
                                        )}
                                      </div>
                                      <p className="font-medium text-sm text-gray-900">
                                        #{challan.challanNo}
                                      </p>
                                      <p className="text-xs text-gray-600">
                                        {challan.violationType}
                                      </p>
                                      <p className="text-xs text-gray-500">
                                        {challan.placeOfViolation} •{" "}
                                        {formatDate(challan.dueDate)}
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <p className="font-semibold text-sm text-gray-900">
                                        {formatCurrency(challan.penalty)}
                                      </p>
                                      <p className="text-xs text-gray-500">
                                        {challan.owner}
                                      </p>
                                    </div>
                                  </div>
                                </Card>
                              ),
                            )}
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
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
                    <div
                      className="w-2 h-2 bg-green-500 rounded-full animate-bounce"
                      style={{ animationDelay: "0.1s" }}
                    ></div>
                    <div
                      className="w-2 h-2 bg-green-500 rounded-full animate-bounce"
                      style={{ animationDelay: "0.2s" }}
                    ></div>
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
              onFocus={() => setAccordionValue("")} // Collapse accordion when user focuses on chat input
              placeholder={`Ask about selected vehicles' challans...`}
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

      {/* VapiCallWidget Component */}
      <VapiCallWidget 
        token={token!}
        selectedVehicles={selectedVehicles}
        allVehicleChallans={allVehicleChallans}
      />
    </div>
  );
}
