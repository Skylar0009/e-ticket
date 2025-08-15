import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  X,
} from "lucide-react";
import Vapi from "@vapi-ai/web";

interface VapiCallWidgetProps {
  token: string;
  selectedVehicles: string[];
  allVehicleChallans?: any[];
}

export default function VapiCallWidget({ 
  token, 
  selectedVehicles, 
  allVehicleChallans 
}: VapiCallWidgetProps) {
  // Vapi states
  const [vapi, setVapi] = useState<any>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callStatus, setCallStatus] = useState<string>("");
  const [transcript, setTranscript] = useState<string>("");
  const [showVapiBox, setShowVapiBox] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [currentUserSpeech, setCurrentUserSpeech] = useState<string>("");
  const [currentAssistantResponse, setCurrentAssistantResponse] = useState<string>("");
  const [lastAssistantResponse, setLastAssistantResponse] = useState<string>("");
  const [assistantBuffer, setAssistantBuffer] = useState<string>("");
  const [callDuration, setCallDuration] = useState(0);
  const [isInitializing, setIsInitializing] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const callTimerRef = useRef<NodeJS.Timeout | null>(null);
  const bufferTimerRef = useRef<NodeJS.Timeout | null>(null);
  const assistantBufferRef = useRef<string>("");

  // Nuclear option: Override transcript setter to block all word fragments
  const safeSetTranscript = (value: string | ((prev: string) => string)) => {
    if (typeof value === "function") {
      setTranscript(prev => {
        const newValue = value(prev);
        // Check if this is adding a word fragment
        const lastLine = newValue.split("\n").pop() || "";
        
        if (lastLine.startsWith("Assistant:")) {
          const content = lastLine.replace("Assistant:", "").trim();
          // Block single words or short fragments
          if (content.length > 0 && content.length < 15 && !content.includes("?") && !content.includes(".") && !content.includes("!")) {
            console.log("🚫 NUCLEAR BLOCK: Preventing word fragment:", content);
            return prev; // Don't add this line
          }
        }
        
        return newValue;
      });
    } else {
      setTranscript(value);
    }
  };

  // Smart transcript manager to prevent word-by-word additions
  const addToTranscript = (speaker: string, content: string) => {
    // Only allow complete sentences for assistant
    if (speaker === "Assistant") {
      // Check if this looks like a complete response
      const isCompleteResponse = (
        content.length > 10 && 
        (content.includes("?") || content.includes(".") || content.includes("!") || content.length > 50)
      );
      
      if (isCompleteResponse && content !== lastAssistantResponse) {
        console.log("✅ Adding complete assistant response:", content);
        safeSetTranscript(prev => prev + (prev ? "\n" : "") + speaker + ": " + content);
        setLastAssistantResponse(content);
      } else {
        console.log("🚫 Blocking incomplete assistant response:", content);
      }
    } else {
      // Allow all user messages
      safeSetTranscript(prev => prev + (prev ? "\n" : "") + speaker + ": " + content);
    }
  };

  // Initialize Vapi
  useEffect(() => {
    //TODO: VAPI KEY
    const vapiInstance = new Vapi("");
    setVapi(vapiInstance);

    // Set up event listeners
    vapiInstance.on("call-start", () => {
      console.log("Call started");
      setIsCallActive(true);
      setCallStatus("Connected");
      setIsConnecting(false);
      setIsInitializing(false);
      
      // Add assistant's first message to transcript
      setTranscript("Assistant: Hello! This is Sana, your e-Challan assistant. How can I help you today?");
      
      // Start call timer
      setCallDuration(0);
      callTimerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    });

    vapiInstance.on("call-end", () => {
      console.log("Call ended");
      setIsCallActive(false);
      setCallStatus("Call ended");
      setIsConnecting(false);
      setIsInitializing(false);
      
      // Clear call timer
      if (callTimerRef.current) {
        clearInterval(callTimerRef.current);
        callTimerRef.current = null;
      }
    });

    vapiInstance.on("speech-start", () => {
      console.log("User started speaking");
      setCallStatus("Listening...");
    });

    vapiInstance.on("speech-end", () => {
      console.log("User stopped speaking");
      setCallStatus("Processing...");
    });

    vapiInstance.on("message", (message: any) => {
      // Enhanced logging to debug message types
      console.log("🔍 Vapi message received:", {
        type: message.type,
        role: message.role,
        speaker: message.speaker,
        transcriptType: message.transcriptType,
        content: message.transcript || message.output || message.status,
        fullMessage: message
      });
      
      // EMERGENCY STOP: Block ANY message that looks like individual words being added to transcript
      const messageContent = message.transcript || message.output || message.content || "";
      const isLikelyWordFragment = (
        messageContent && 
        typeof messageContent === "string" && 
        messageContent.length < 20 && 
        !messageContent.includes(" ") &&
        messageContent.trim().length > 0
      );
      
      if (isLikelyWordFragment && message.type !== "speech-update") {
        console.log("🚫 EMERGENCY BLOCK - Suspected word fragment:", {
          type: message.type,
          content: messageContent,
          message: message
        });
        return; // Block any suspected word fragments
      }
      
      // COMPLETELY BLOCK all assistant transcripts - only process user transcripts
      if (message.type === "transcript") {
        // Aggressive filtering: ONLY process if we're absolutely sure it's a user transcript
        const isDefinitelyUser = (
          message.role === "user" ||
          (message.role === undefined && message.speaker === undefined) ||
          message.speaker === "user"
        );
        
        const isDefinitelyAssistant = (
          message.role === "assistant" ||
          message.speaker === "assistant" ||
          message.role === "bot" ||
          message.speaker === "bot"
        );
        
        // If we detect this is an assistant transcript, block it completely
        if (isDefinitelyAssistant) {
          console.log("❌ BLOCKING assistant transcript:", {
            role: message.role,
            speaker: message.speaker,
            transcript: message.transcript,
            transcriptType: message.transcriptType
          });
          return;
        }
        
        // Only process if we're sure it's user speech
        if (isDefinitelyUser) {
          console.log("✅ Processing user transcript:", message.transcript);
          
          if (message.transcriptType === "partial") {
            setCurrentUserSpeech(message.transcript);
          } else if (message.transcriptType === "final") {
            addToTranscript("User", message.transcript);
            setCurrentUserSpeech("");
          }
        } else {
          // If we're not sure, log it and don't process
          console.log("⚠️  Uncertain transcript source - not processing:", {
            role: message.role,
            speaker: message.speaker,
            transcript: message.transcript
          });
        }
        return; // Exit early for all transcript messages
      }
      
      // Handle assistant token accumulation from model-output
      if (message.type === "model-output") {
        console.log("🔧 Accumulating assistant token:", message.output);
        
        // Accumulate tokens in buffer
        if (message.output) {
          assistantBufferRef.current += message.output;
          setAssistantBuffer(assistantBufferRef.current);
          
          // Check if this completes a sentence (has punctuation)
          if (message.output.includes(".") || message.output.includes("!") || message.output.includes("?")) {
            const completeResponse = assistantBufferRef.current.trim();
            if (completeResponse.length > 10) {
              console.log("✅ Complete sentence detected:", completeResponse);
              addToTranscript("Assistant", completeResponse);
              // Clear buffer
              assistantBufferRef.current = "";
              setAssistantBuffer("");
            }
          }
        }
        setCurrentAssistantResponse("");
        setCallStatus("Connected");
        return;
      }
      
      // Handle complete assistant responses from voice-input (backup method)
      if (message.type === "voice-input") {
        console.log("✅ Complete assistant response from voice-input:", message.input);
        
        if (message.input && message.input !== lastAssistantResponse) {
          addToTranscript("Assistant", message.input);
          // Clear any accumulated buffer since we got the complete response
          assistantBufferRef.current = "";
          setAssistantBuffer("");
        }
        return;
      }
      
      // Handle speech generation status
      if (message.type === "speech-update") {
        if (message.status === "started") {
          setCallStatus("Assistant speaking...");
        } else if (message.status === "complete") {
          setCallStatus("Listening...");
        }
        return;
      }
      
      // Log any other message types for debugging - and check if they're causing transcript additions
      console.log("ℹ️  Other Vapi message type:", message.type, message);
      
      // TEMPORARY: Check if there's any other code path adding to transcript
      if (message.type && !["transcript", "model-output", "voice-input", "speech-update", "call-start", "call-end", "speech-start", "speech-end", "error"].includes(message.type)) {
        console.log("⚠️  Unknown message type that might be affecting transcript:", {
          type: message.type,
          fullMessage: message
        });
      }
    });

    vapiInstance.on("error", (error: any) => {
      console.error("Vapi error:", error);
      setCallStatus("Error: " + error.message);
      setIsConnecting(false);
    });

    return () => {
      if (vapiInstance) {
        vapiInstance.stop();
      }
      if (callTimerRef.current) {
        clearInterval(callTimerRef.current);
      }
      if (bufferTimerRef.current) {
        clearTimeout(bufferTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll transcript
  const scrollTranscriptToBottom = () => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (showVapiBox) {
      scrollTranscriptToBottom();
    }
  }, [transcript, currentUserSpeech, currentAssistantResponse, showVapiBox]);

  // Generate prompt for Vapi assistant
  const generateVapiPrompt = async () => {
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

      const promptData = {
        vehicleNumbers: selectedVehicles,
        vehicleChallans: allChallans,
        allVehicleData: allVehicleChallans,
      };

      const response = await fetch("/api/generate-prompt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(promptData),
      });

      if (!response.ok) {
        throw new Error("Failed to generate prompt");
      }

      const data = await response.json();
      return data.prompt;
    } catch (error) {
      console.error("Error generating Vapi prompt:", error);
      return null;
    }
  };

  // Start Vapi call
  const startVapiCall = async () => {
    if (!vapi || isConnecting) return;

    setIsConnecting(true);
    setIsInitializing(true);
    setShowVapiBox(true);
    setCallStatus("Initializing call...");
    setTranscript("");
    setCurrentUserSpeech("");
    setCurrentAssistantResponse("");
    setLastAssistantResponse("");
    setAssistantBuffer("");
    assistantBufferRef.current = "";
    setCallDuration(0);
    
    // Clear buffer timer
    if (bufferTimerRef.current) {
      clearTimeout(bufferTimerRef.current);
      bufferTimerRef.current = null;
    }

    try {
      // Generate the prompt first
      const generatedPrompt = await generateVapiPrompt();
      
      if (!generatedPrompt) {
        throw new Error("Failed to generate assistant context");
      }

      setCallStatus("Connecting...");
      setIsInitializing(false);

      // Configure assistant with the generated prompt
      const assistantConfig = {
        backgroundDenoisingEnabled: false,
        server: {
          url: "https://f51a-110-93-223-135.ngrok-free.app/api/v1/vapi/end-of-call-report/webhook",
          timeoutSeconds: 20
        },
        endCallPhrases: [
          "goodbye",
          "talk to you soon"
        ],
        endCallMessage: "Thank you for using E-Challan Voice Assistant. Your session is complete. Have a wonderful day!",
        voicemailMessage: "Hello, this is Sana from E-Challan Voice Assistant. I'm calling about your traffic challans. Please call us back at your earliest convenience.",
        firstMessage: "Hello! This is Sana, your e-Challan assistant. How can I help you today?",
        transcriber: {
          model: "scribe_v1",
          provider: "11labs",
          language: "en"
        },
        name: "Sana",
        serverMessages: [
          "end-of-call-report"
        ],
        clientMessages: [
          "conversation-update",
          "function-call",
          "hang",
          "model-output",
          "speech-update",
          "status-update",
          "transfer-update",
          "transcript",
          "tool-calls",
          "user-interrupted",
          "voice-input",
          "workflow.node.started"
        ],
        voice: {
          voiceId: "Neha",
          provider: "vapi"
        },
        model: {
          model: "gpt-4o",
          temperature: 0.5,
          provider: "openai",
          messages: [
            {
              content: generatedPrompt,
              role: "system"
            }
          ]
        },
        startSpeakingPlan: {
          waitSeconds: 0.4,
          smartEndpointingEnabled: "livekit"
        }
      };

      await vapi.start(assistantConfig);
    } catch (error) {
      console.error("Error starting Vapi call:", error);
      setCallStatus("Failed to connect");
      setIsConnecting(false);
      setIsInitializing(false);
    }
  };

  // End Vapi call
  const endVapiCall = () => {
    if (vapi && isCallActive) {
      vapi.stop();
    }
  };

  // Close Vapi box
  const closeVapiBox = () => {
    if (isCallActive) {
      endVapiCall();
    }
    setShowVapiBox(false);
    setTranscript("");
    setCallStatus("");
    setCurrentUserSpeech("");
    setCurrentAssistantResponse("");
    setLastAssistantResponse("");
    setAssistantBuffer("");
    assistantBufferRef.current = "";
    setCallDuration(0);
    setIsInitializing(false);
    
    // Clear timer
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
  };

  // Format call duration
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <>
      {/* Call to Assistant Button - Fixed position in bottom-right */}
      <div className="fixed bottom-6 right-6 z-50">
        <Button
          onClick={startVapiCall}
          disabled={isConnecting || isCallActive}
          className={`w-14 h-14 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center ${
            isCallActive 
              ? "bg-green-600 hover:bg-green-700" 
              : "bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400"
          }`}
          title={isCallActive ? "Voice call active" : "Call to Assistant"}
        >
          {isConnecting || isInitializing ? (
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
          ) : (
            <PhoneCall className="w-6 h-6 text-white" />
          )}
        </Button>
      </div>

      {/* Vapi Call Status Box */}
      {showVapiBox && (
        <div className="fixed bottom-24 right-6 w-80 bg-white border border-gray-200 rounded-lg shadow-xl z-40 overflow-hidden">
          {/* Header */}
          <div className="bg-blue-600 text-white p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isCallActive ? (
                <Mic className="w-4 h-4" />
              ) : (
                <MicOff className="w-4 h-4" />
              )}
              <div className="flex flex-col">
                <span className="font-medium text-sm">E-Challan Voice Assistant</span>
                {isCallActive && (
                  <span className="text-xs text-blue-200">Call: {formatDuration(callDuration)}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {isCallActive && (
                <Button
                  onClick={endVapiCall}
                  size="sm"
                  variant="ghost"
                  className="text-white hover:bg-red-500 px-2 py-1 h-7 text-xs font-medium"
                  title="End call"
                >
                  <PhoneOff className="w-3 h-3 mr-1" />
                  End Call
                </Button>
              )}
              <Button
                onClick={closeVapiBox}
                size="sm"
                variant="ghost"
                className="text-white hover:bg-white/20 p-1 h-6 w-6"
                title="Close widget"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          </div>

          {/* Status */}
          <div className="p-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${
                isCallActive ? 'bg-green-500 animate-pulse' : 
                (isConnecting || isInitializing) ? 'bg-yellow-500 animate-pulse' : 'bg-red-500'
              }`}></div>
              <div className="flex-1">
                <span className="text-sm font-medium text-gray-700">
                  {callStatus || (isCallActive ? "Connected" : "Disconnected")}
                </span>
                {isInitializing && (
                  <div className="text-xs text-gray-500 mt-1">
                    Setting up your call...
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Transcript */}
          <div className="h-48 overflow-y-auto p-3">
            <div className="text-xs font-medium text-gray-500 mb-2">Live Transcription:</div>
            {transcript || currentUserSpeech ? (
              <div className="text-sm text-gray-700 whitespace-pre-wrap">
                {transcript}
                {currentUserSpeech && (
                  <div className="text-blue-600 italic">
                    {transcript ? "\n" : ""}User: {currentUserSpeech}...
                  </div>
                )}
                {currentAssistantResponse && (
                  <div className="text-green-600 italic">
                    {(transcript || currentUserSpeech) ? "\n" : ""}Assistant: {currentAssistantResponse}...
                  </div>
                )}
                <div ref={transcriptEndRef} />
              </div>
            ) : (
              <div className="text-sm text-gray-400 italic">
                {isCallActive ? "Waiting for conversation..." : "No active call"}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="bg-gray-50 p-2 text-center">
            <span className="text-xs text-gray-500">
              Powered by PITB Voice Assistant
            </span>
          </div>
        </div>
      )}
    </>
  );
}