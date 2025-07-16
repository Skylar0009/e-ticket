import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Settings, Save, Eye, EyeOff, LogOut, ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";

export default function AdminPanel() {
  const { user, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const ADMIN_PASSWORD = "admin123"; // Hardcoded for now

  useEffect(() => {
    if (isAdminAuthenticated) {
      loadSystemPrompt();
    }
  }, [isAdminAuthenticated]);

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASSWORD) {
      setIsAdminAuthenticated(true);
      setMessage("");
    } else {
      setMessage("Invalid admin password");
    }
  };

  const loadSystemPrompt = async () => {
    try {
      const response = await apiRequest("/api/prompt");
      if (response.ok) {
        const data = await response.json();
        setSystemPrompt(data.systemPrompt);
      }
    } catch (error) {
      setMessage("Failed to load system prompt");
    }
  };

  const saveSystemPrompt = async () => {
    setIsLoading(true);
    try {
      const response = await apiRequest("/api/prompt", "POST", { systemPrompt });

      if (response.ok) {
        setMessage("System prompt updated successfully!");
        setTimeout(() => setMessage(""), 3000);
      } else {
        setMessage("Failed to update system prompt");
      }
    } catch (error) {
      setMessage("Error updating system prompt");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isAdminAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <Settings className="w-12 h-12 mx-auto text-green-600 mb-4" />
            <CardTitle>Admin Panel</CardTitle>
            <CardDescription>Enter password to access admin controls</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
              
              {message && (
                <Alert variant="destructive">
                  <AlertDescription>{message}</AlertDescription>
                </Alert>
              )}
              
              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700">
                Login
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Settings className="w-6 h-6 text-green-600" />
                Admin Panel
              </h1>
              <p className="text-gray-600 mt-1">
                Logged in as: {user?.fullName} ({user?.cnic})
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Chat
                </Button>
              </Link>
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>System Prompt Configuration</CardTitle>
            <CardDescription>
              This prompt defines how the chatbot behaves and responds to users. 
              Changes take effect immediately for new conversations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="system-prompt">System Prompt</Label>
              <Textarea
                id="system-prompt"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={12}
                className="font-mono text-sm"
                placeholder="Enter the system prompt for the chatbot..."
              />
            </div>

            {message && (
              <Alert className={message.includes("success") ? "border-green-200 bg-green-50" : ""}>
                <AlertDescription className={message.includes("success") ? "text-green-800" : ""}>
                  {message}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex gap-3">
              <Button 
                onClick={saveSystemPrompt}
                disabled={isLoading || !systemPrompt.trim()}
                className="bg-green-600 hover:bg-green-700"
              >
                <Save className="w-4 h-4 mr-2" />
                {isLoading ? "Saving..." : "Save Changes"}
              </Button>
              
              <Button 
                variant="outline"
                onClick={loadSystemPrompt}
                disabled={isLoading}
              >
                Reset to Current
              </Button>
              
              <Button 
                variant="outline"
                onClick={() => {
                  setIsAdminAuthenticated(false);
                  setPassword("");
                }}
              >
                Admin Logout
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}