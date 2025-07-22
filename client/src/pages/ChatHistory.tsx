import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { ArrowLeft, MessageSquare, Clock, TrendingUp, Settings } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface ChatSession {
  id: number;
  userId: number;
  vehicleNumber?: string;
  sessionTitle?: string;
  startedAt: string;
  lastMessageAt: string;
  messageCount: number;
  isActive: boolean;
}

interface ChatMessage {
  id: number;
  sessionId: number;
  userId: number;
  content: string;
  isUser: boolean;
  vehicleContext?: string;
  messageType: string;
  metadata?: any;
  timestamp: string;
}

interface UserPreferences {
  id: number;
  userId: number;
  preferredLanguage: string;
  communicationStyle: string;
  frequentTopics: string[];
  favoriteVehicles: string[];
  chatSettings: any;
  lastActiveVehicle?: string;
  updatedAt: string;
}

interface InteractionPatterns {
  id: number;
  userId: number;
  totalSessions: number;
  totalMessages: number;
  averageSessionLength: number;
  mostActiveHours: number[];
  commonQueries: Record<string, number>;
  vehicleQueryFrequency: Record<string, number>;
  lastLoginAt: string;
  updatedAt: string;
}

export default function ChatHistory() {
  const { user, token } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [preferencesEdit, setPreferencesEdit] = useState(false);

  // Fetch user chat sessions
  const { data: sessions, isLoading: sessionsLoading } = useQuery<ChatSession[]>({
    queryKey: ["/api/user/chat-sessions"],
    enabled: !!token,
  });

  // Fetch user preferences
  const { data: preferences, isLoading: preferencesLoading } = useQuery<UserPreferences>({
    queryKey: ["/api/user/preferences"],
    enabled: !!token,
  });

  // Fetch interaction patterns
  const { data: patterns, isLoading: patternsLoading } = useQuery<InteractionPatterns>({
    queryKey: ["/api/user/interaction-patterns"],
    enabled: !!token,
  });

  // Fetch chat history for selected session
  const { data: chatHistory, isLoading: historyLoading } = useQuery<ChatMessage[]>({
    queryKey: ["/api/user/chat-history", { sessionId: selectedSession }],
    enabled: !!token && !!selectedSession,
  });

  // Update preferences mutation
  const updatePreferencesMutation = useMutation({
    mutationFn: async (updates: Partial<UserPreferences>) => {
      return await apiRequest("/api/user/preferences", {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/preferences"] });
      toast({
        title: "Success",
        description: "Preferences updated successfully",
      });
      setPreferencesEdit(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update preferences",
        variant: "destructive",
      });
    },
  });

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card>
          <CardContent className="pt-6">
            <p>Please log in to view your chat history.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getTopQueries = () => {
    if (!patterns?.commonQueries) return [];
    return Object.entries(patterns.commonQueries)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5);
  };

  const getMostActiveHours = () => {
    if (!patterns?.mostActiveHours || patterns.mostActiveHours.length === 0) return "N/A";
    const hourCounts: Record<number, number> = {};
    patterns.mostActiveHours.forEach(hour => {
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    });
    const mostActive = Object.entries(hourCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([hour]) => `${hour}:00`);
    return mostActive.join(", ");
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Button 
              variant="outline" 
              size="sm"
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
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Chat
            </Button>
            <h1 className="text-2xl font-bold">Chat History & Preferences</h1>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Sessions and Messages */}
          <div className="lg:col-span-2 space-y-6">
            {/* Chat Sessions */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Recent Chat Sessions
                </CardTitle>
                <CardDescription>
                  Click on a session to view conversation history
                </CardDescription>
              </CardHeader>
              <CardContent>
                {sessionsLoading ? (
                  <div className="text-center py-8">Loading sessions...</div>
                ) : sessions && sessions.length > 0 ? (
                  <div className="space-y-3">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                          selectedSession === session.id 
                            ? "border-blue-500 bg-blue-50" 
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                        onClick={() => setSelectedSession(session.id)}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-medium">
                              {session.sessionTitle || `Session ${session.id}`}
                            </h3>
                            {session.vehicleNumber && (
                              <Badge variant="secondary" className="mt-1">
                                {session.vehicleNumber}
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-gray-500">
                            {formatDate(session.lastMessageAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
                          <span>{session.messageCount} messages</span>
                          {session.isActive && (
                            <Badge variant="default" className="text-xs">
                              Active
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No chat sessions found
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Chat Messages */}
            {selectedSession && (
              <Card>
                <CardHeader>
                  <CardTitle>Conversation History</CardTitle>
                  <CardDescription>
                    Messages from selected session
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {historyLoading ? (
                    <div className="text-center py-8">Loading messages...</div>
                  ) : chatHistory && chatHistory.length > 0 ? (
                    <div className="space-y-4 max-h-96 overflow-y-auto">
                      {chatHistory.map((message) => (
                        <div
                          key={message.id}
                          className={`flex ${
                            message.isUser ? "justify-end" : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-xs md:max-w-md p-3 rounded-lg ${
                              message.isUser
                                ? "bg-blue-500 text-white"
                                : "bg-gray-200 text-gray-900"
                            }`}
                          >
                            <p className="text-sm">{message.content}</p>
                            <div className="flex items-center justify-between mt-2">
                              <span className="text-xs opacity-75">
                                {formatDate(message.timestamp)}
                              </span>
                              {message.messageType !== "chat" && (
                                <Badge 
                                  variant="outline" 
                                  className="text-xs"
                                >
                                  {message.messageType}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      No messages found
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Preferences and Patterns */}
          <div className="space-y-6">
            {/* User Preferences */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="w-5 h-5" />
                  Personalization Settings
                </CardTitle>
                <CardDescription>
                  Customize your chat experience
                </CardDescription>
              </CardHeader>
              <CardContent>
                {preferencesLoading ? (
                  <div className="text-center py-4">Loading preferences...</div>
                ) : preferences ? (
                  <div className="space-y-4">
                    {preferencesEdit ? (
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="language">Preferred Language</Label>
                          <Select 
                            defaultValue={preferences.preferredLanguage}
                            onValueChange={(value) => 
                              updatePreferencesMutation.mutate({ preferredLanguage: value })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="english">English</SelectItem>
                              <SelectItem value="urdu">Urdu</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="style">Communication Style</Label>
                          <Select 
                            defaultValue={preferences.communicationStyle}
                            onValueChange={(value) => 
                              updatePreferencesMutation.mutate({ communicationStyle: value })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="formal">Formal</SelectItem>
                              <SelectItem value="casual">Casual</SelectItem>
                              <SelectItem value="technical">Technical</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button 
                          size="sm" 
                          onClick={() => setPreferencesEdit(false)}
                        >
                          Done Editing
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <Label className="text-sm font-medium">Language</Label>
                          <p className="capitalize">{preferences.preferredLanguage}</p>
                        </div>
                        <div>
                          <Label className="text-sm font-medium">Style</Label>
                          <p className="capitalize">{preferences.communicationStyle}</p>
                        </div>
                        <div>
                          <Label className="text-sm font-medium">Last Active Vehicle</Label>
                          <p>{preferences.lastActiveVehicle || "None"}</p>
                        </div>
                        <div>
                          <Label className="text-sm font-medium">Frequent Topics</Label>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {preferences.frequentTopics && preferences.frequentTopics.length > 0 ? (
                              preferences.frequentTopics.map((topic, index) => (
                                <Badge key={index} variant="secondary" className="text-xs">
                                  {topic.replace(/_/g, ' ')}
                                </Badge>
                              ))
                            ) : (
                              <p className="text-sm text-gray-500">None yet</p>
                            )}
                          </div>
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => setPreferencesEdit(true)}
                        >
                          Edit Preferences
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-4 text-gray-500">
                    No preferences found
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Interaction Patterns */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Usage Analytics
                </CardTitle>
                <CardDescription>
                  Your interaction patterns
                </CardDescription>
              </CardHeader>
              <CardContent>
                {patternsLoading ? (
                  <div className="text-center py-4">Loading analytics...</div>
                ) : patterns ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-blue-600">
                          {patterns.totalSessions}
                        </p>
                        <p className="text-sm text-gray-600">Total Sessions</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-green-600">
                          {patterns.totalMessages}
                        </p>
                        <p className="text-sm text-gray-600">Total Messages</p>
                      </div>
                    </div>
                    
                    <div>
                      <Label className="text-sm font-medium">Most Active Hours</Label>
                      <p className="text-sm">{getMostActiveHours()}</p>
                    </div>

                    <div>
                      <Label className="text-sm font-medium">Top Query Types</Label>
                      <div className="space-y-2 mt-2">
                        {getTopQueries().map(([query, count]) => (
                          <div key={query} className="flex justify-between items-center">
                            <span className="text-sm capitalize">
                              {query.replace(/_/g, ' ')}
                            </span>
                            <Badge variant="outline" className="text-xs">
                              {count}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4 text-gray-500">
                    No analytics available
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}