import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AuthProvider } from "@/components/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import MobileLayout from "@/components/ui/MobileLayout";

import Chat from "./pages/Chat";
import VehicleManagement from "./pages/VehicleManagement";
import VehicleSelection from "./pages/VehicleSelection";
import ProfileSettings from "./pages/ProfileSettings";
import ChatHistory from "./pages/ChatHistory";
import Login from "./pages/Login";
import AdminPanel from "./pages/AdminPanel";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Login} />
      <Route path="/login" component={Login} />
      <Route path="/vehicles" component={() => <ProtectedRoute><VehicleSelection /></ProtectedRoute>} />
      <Route path="/vehicle-management" component={() => <ProtectedRoute><VehicleManagement /></ProtectedRoute>} />
      <Route path="/chat" component={() => <ProtectedRoute><Chat /></ProtectedRoute>} />
      <Route path="/profile-settings" component={() => <ProtectedRoute><ProfileSettings /></ProtectedRoute>} />
      <Route path="/chat-history" component={() => <ProtectedRoute><ChatHistory /></ProtectedRoute>} />
      <Route path="/admin" component={() => <ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/admin-panel" component={() => <ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/admin-panela" component={() => <ProtectedRoute><AdminPanel /></ProtectedRoute>} />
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