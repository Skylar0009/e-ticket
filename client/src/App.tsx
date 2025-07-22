import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Switch } from "wouter";
import { AuthProvider } from "./lib/auth-context";
import { Toaster } from "@/components/ui/toaster";
import AuthPage from "./pages/auth-page";
import VehicleManagementPage from "./pages/vehicle-management";
import VehicleSelectionPage from "./pages/vehicle-selection";
import ChatPage from "./pages/chat";
import ProtectedRoute from "./lib/protected-route";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50">
          <Switch>
            <Route path="/auth" component={AuthPage} />
            <ProtectedRoute path="/vehicles" component={VehicleManagementPage} />
            <ProtectedRoute path="/vehicle-selection" component={VehicleSelectionPage} />
            <ProtectedRoute path="/chat" component={ChatPage} />
            <ProtectedRoute path="/" component={() => {
              window.location.href = "/vehicle-selection";
              return <div>Redirecting...</div>;
            }} />
          </Switch>
          <Toaster />
        </div>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;