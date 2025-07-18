import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ChatBubble from "@/components/ui/ChatBubble";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import PageContainer, {
  Header,
  MainContent,
  Footer,
} from "@/components/ui/PageContainer";
import {
  Send,
  Bot,
  User,
  Mic,
  Paperclip,
  LogOut,
  Settings,
  Car,
  ChevronDown,
} from "lucide-react";
import logoPath from "@assets/Frame 2_1750804210656.png";
import { useAuth } from "@/components/AuthContext";
import { Link } from "wouter";

interface Message {
  id: string;
  content: string;
  isUser: boolean;
  timestamp: Date;
}

const SUGGESTED_OPTIONS = [
  "View details of the fine",
  "Dispute the fine",
  "View evidence (photo/video)",
  "Pay the fine",
  "Get more information",
];

export default function Chat() {
  const { user, logout, token } = useAuth();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      content: `السلام علیکم ${user?.fullName}! Welcome to E-Challan Assistant. I'm here to help you with your traffic e-challans. Please select one of the options below or ask me anything:`,
      isUser: false,
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async (content: string) => {
    if (!content.trim()) return;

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
          history: messages, // Send full conversation history for context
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

                  // Update the message in real-time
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
              } catch (parseError) {
                console.error("Error parsing SSE data:", parseError);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content:
                  "Sorry, I'm having trouble connecting right now. Please try again.",
              }
            : msg,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const handleSuggestedClick = (option: string) => {
    sendMessage(option);
  };

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-green-50 to-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-600 via-green-700 to-green-800 text-white shadow-xl border-b border-green-500/20">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Logo and App Info */}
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
                    Pakistan Traffic Helper
                  </span>
                </div>
              </div>
            </div>

            {/* Settings Dropdown */}
            <div className="flex items-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="bg-white/10 text-white border-white/30 hover:bg-white hover:text-green-700 transition-all duration-200 backdrop-blur-sm rounded-xl shadow-sm hover:shadow-md"
                  >
                    <Settings className="w-4 h-4 mr-1" />
                    <ChevronDown className="w-3 h-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56 bg-white/95 backdrop-blur-sm border-green-200">
                  {/* Profile Information */}
                  <div className="px-3 py-2 border-b border-gray-100">
                    <p className="text-sm font-medium text-gray-900">{user?.fullName}</p>
                    <p className="text-xs text-gray-500">CNIC: {user?.cnic}</p>
                  </div>
                  
                  <DropdownMenuItem asChild>
                    <Link href="/vehicles" className="flex items-center w-full px-3 py-2 text-sm hover:bg-green-50 cursor-pointer">
                      <Car className="w-4 h-4 mr-2" />
                      Manage Vehicles
                    </Link>
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem asChild>
                    <Link href="/admin-panel" className="flex items-center w-full px-3 py-2 text-sm hover:bg-green-50 cursor-pointer">
                      <Settings className="w-4 h-4 mr-2" />
                      Admin Panel
                    </Link>
                  </DropdownMenuItem>
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem 
                    onClick={logout}
                    className="flex items-center w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* Bottom accent line */}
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

        {/* Suggested Options (show only after welcome message) */}
        {messages.length === 1 && (
          <div className="px-2">
            <p className="text-sm text-gray-500 mb-4 text-center font-medium">
              Quick options to get started:
            </p>
            <div className="grid gap-3">
              {SUGGESTED_OPTIONS.map((option, index) => (
                <Button
                  key={index}
                  variant="outline"
                  className="text-left justify-start h-auto p-4 border-green-200 hover:bg-green-50 hover:border-green-400 transition-all duration-200 rounded-xl shadow-sm hover:shadow-md group"
                  onClick={() => handleSuggestedClick(option)}
                >
                  <div className="flex items-center gap-3 w-full">
                    <div className="w-2 h-2 bg-green-500 rounded-full group-hover:bg-green-600 transition-colors"></div>
                    <span className="text-sm font-medium text-gray-700 group-hover:text-green-700 transition-colors">
                      {option}
                    </span>
                  </div>
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="mr-4 max-w-[85%]">
              <Card className="bg-white border border-gray-100 shadow-sm p-4 rounded-2xl rounded-bl-md">
                <div className="flex items-center gap-3">
                  <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
                    <Bot className="w-3.5 h-3.5 text-green-600" />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-gray-500 mr-2">
                      Assistant is typing
                    </span>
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
              placeholder="Type your message or vehicle number..."
              className="w-full px-4 py-3 pr-20 border-gray-200 focus:border-green-500 focus:ring-green-500 rounded-2xl text-sm shadow-sm transition-all duration-200 focus:shadow-md"
              disabled={isLoading}
            />
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 text-gray-400 hover:text-green-600 transition-colors border-0 shadow-none"
                disabled={isLoading}
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 text-gray-400 hover:text-green-600 transition-colors border-0 shadow-none"
                disabled={isLoading}
              >
                <Mic className="w-4 h-4" />
              </Button>
            </div>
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
