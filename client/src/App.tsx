import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AuthProvider } from "@/components/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import MobileLayout from "@/components/ui/MobileLayout";

import Login from "@/pages/Login";
import Chat from "@/pages/Chat";
import AdminPanel from "@/pages/AdminPanel";
import VehicleManagement from "@/pages/VehicleManagement";
import ProfileSettings from "@/pages/ProfileSettings";
import ChatHistory from "@/pages/ChatHistory";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Login} />
      <Route path="/vehicles" component={() => <ProtectedRoute><VehicleManagement /></ProtectedRoute>} />
      <Route path="/chat" component={() => <ProtectedRoute><Chat /></ProtectedRoute>} />
      <Route path="/admin-panel" component={() => <ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/profile-settings" component={() => <ProtectedRoute><ProfileSettings /></ProtectedRoute>} />
      <Route path="/chat-history" component={() => <ProtectedRoute><ChatHistory /></ProtectedRoute>} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <MobileLayout>
            <Toaster />
            <Router />
          </MobileLayout>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
