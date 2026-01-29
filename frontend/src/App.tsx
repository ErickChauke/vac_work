import { useEffect, useState, useCallback } from "react";
import { useIsAuthenticated, useMsal } from "@azure/msal-react";
import { InteractionStatus } from "@azure/msal-browser";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { ApiProvider, useApi } from "./contexts";
import "./App.css";
import SignIn from "./pages/SignIn";
import PendingPage from "./pages/PendingPage";
import AccountDeactivatedPage from "./pages/AccountDeactivatedPage";

import { InventoryWorkspace } from "./pages/InventoryWorkspace/index";
import type { AuthMeResponse, UserTypeName } from "./utils/types";
import { theme } from "./utils/theme";

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { UseItemsPage } from "./pages/packer/UseItemsPage";
import { StockTakePage } from "./pages/packer/StockTakePage";
import { StockTakeDetailsPage } from "./pages/packer/StockTakeDetailsPage"; 
import { LogDeliveryPage } from "./pages/packer/LogDelivery";
import { ReturnItemsPage } from "./pages/packer/ReturnItemsPage";
import { TasksPage } from "./pages/packer/TasksPage"; 
import CreateTaskPage from "./pages/procurer/CreateTaskPage";
import { HistoryView } from "./pages/history/historyView";

function AppContent() {
  const { instance, inProgress } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const { apiClient, isLoading: apiLoading, error: apiError } = useApi();
  const [user, setUser] = useState<AuthMeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserTypeName | null>(null);
  const [isDeactivated, setIsDeactivated] = useState(false);

  // Fetch user from backend using the API client
  const fetchUser = useCallback(async () => {
    if (!apiClient) return;

    try {
      const userData = await apiClient.getMe();
      setUser(userData);
      setError(null);

      // Set initial selected role (exclude PENDING if user has other roles)
      const roles = userData.userTypes.map((ut) => ut.name);
      const nonPendingRoles = roles.filter((r) => r !== "PENDING");
      if (nonPendingRoles.length > 0) {
        // Priority: USER_MANAGER > PROCURER > PACKER
        if (nonPendingRoles.includes("USER_MANAGER")) {
          setSelectedRole("USER_MANAGER");
        } else if (nonPendingRoles.includes("PROCURER")) {
          setSelectedRole("PROCURER");
        } else if (nonPendingRoles.includes("PACKER")) {
          setSelectedRole("PACKER");
        }
      } else {
        setSelectedRole("PENDING");
      }
    } catch (err) {
      console.error("Error fetching user:", err);

      // Check if the error is a 403 "Account deactivated" response
       
      const axiosError = err as any;
      if (
        axiosError?.response?.status === 403 &&
        axiosError?.response?.data?.error === "Account deactivated"
      ) {
        setIsDeactivated(true);
        return;
      }

      setError("Failed to authenticate with backend");
    }
  }, [apiClient]);

  useEffect(() => {
    const loadUser = async () => {
      if (
        apiClient &&
        isAuthenticated &&
        inProgress === InteractionStatus.None
      ) {
        setIsLoading(true);
        await fetchUser();
        setIsLoading(false);
      } else if (inProgress === InteractionStatus.None && !isAuthenticated) {
        setIsLoading(false);
      }
    };

    loadUser();
  }, [apiClient, isAuthenticated, inProgress, fetchUser]);

  const handleLogout = useCallback(() => {
    instance.logoutRedirect({
      postLogoutRedirectUri: "/",
    });
  }, [instance]);

  const getAvailableRoles = (): UserTypeName[] => {
    if (!user) return [];
    const roles = user.userTypes.map((ut) => ut.name);
    const nonPendingRoles = roles.filter((r) => r !== "PENDING");
    return nonPendingRoles.length > 0 ? nonPendingRoles : roles;
  };

  const handleRoleChange = useCallback((role: UserTypeName) => {
    setSelectedRole(role);
  }, []);

  const renderContent = () => {
    if (!user) return null;

    if (!user.onboardingComplete) {
      return <PendingPage />;
    }

    if (!selectedRole) return null;

    const availableRoles = getAvailableRoles();

    if (selectedRole === "PENDING") {
      return <PendingPage />;
    }

    // Use InventoryWorkspace for all authenticated users
    return (
    <BrowserRouter>
        <Routes>
            <Route path="/" element={
                 <InventoryWorkspace
                    currentUser={user}
                    availableRoles={availableRoles}
                    selectedRole={selectedRole}
                    onRoleChange={handleRoleChange}
                 />
            }>
                 {/* This handles the "Default" view (Tasks/Dashboard) */}
                 <Route index element={<Navigate to="/tasks" replace />} /> 
            </Route>
            
          {/* Full Page for Use Items */}
            <Route path="/inventory/use" element={
              <InventoryWorkspace
                currentUser={user}
                availableRoles={availableRoles}
                selectedRole={selectedRole}
                onRoleChange={handleRoleChange}
                disableContentScroll
                overrideContent={<UseItemsPage />}
              />
            } />

            {/* Stock Take Routes */}
            <Route path="/inventory/stock-take" element={
              <InventoryWorkspace
                currentUser={user}
                availableRoles={availableRoles}
                selectedRole={selectedRole}
                onRoleChange={handleRoleChange}
                overrideContent={<StockTakePage />}
              />
            } />
            <Route path="/inventory/stock-take/:id" element={
              <InventoryWorkspace
                currentUser={user}
                availableRoles={availableRoles}
                selectedRole={selectedRole}
                onRoleChange={handleRoleChange}
                overrideContent={<StockTakeDetailsPage />}
              />
            } />

            {/* [NEW ROUTE] Full Page for RETURN Items */}
             <Route path="/inventory/return" element={
              <InventoryWorkspace
                currentUser={user}
                availableRoles={availableRoles}
                selectedRole={selectedRole}
                onRoleChange={handleRoleChange}
                disableContentScroll
                overrideContent={<ReturnItemsPage />}
              />
            } />
          {/* ✅ NEW ROUTE: Full Page for Log Delivery */}
          <Route path="/log-delivery" element={
            <InventoryWorkspace
              currentUser={user}
              availableRoles={availableRoles}
              selectedRole={selectedRole}
              onRoleChange={handleRoleChange}
              disableContentScroll
              overrideContent={<LogDeliveryPage />}
            />
          } />

          {/* ✅ NEW ROUTE: History Page */}
          <Route path="/history" element={<HistoryView />} />

          <Route path="/tasks/create" element={
            <InventoryWorkspace
              currentUser={user}
              availableRoles={availableRoles}
              selectedRole={selectedRole}
              onRoleChange={handleRoleChange}
              overrideContent={<CreateTaskPage />}
            />
          } />
          {/* ✅ ADD: New Route for clicking a specific Task */}
          <Route path="/tasks/:taskId/log" element={<TasksPage />} />

            {/* Fallback for unknown routes */}
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    </BrowserRouter>
  );
};

  // Show loading state while MSAL or API is processing
  if (isLoading || apiLoading || inProgress !== InteractionStatus.None) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", fontSize: "18px" }}>
        Loading...
      </div>
    );
  }

  // Show deactivated page if user's account has been deactivated
  if (isDeactivated) {
    return <AccountDeactivatedPage />;
  }

  // Show error if API initialization failed
  if (apiError || error) {
    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", height: "100vh", gap: "20px", padding: "20px" }}>
        <h2 style={{ color: "#d32f2f" }}>❌ Authentication Error</h2>
        <p>{apiError || error}</p>
        <button
          onClick={handleLogout}
          style={{ padding: "10px 20px", fontSize: "16px", cursor: "pointer", backgroundColor: "#2F2F2F", color: "white", border: "none", borderRadius: "4px" }}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return renderContent();
  }

  return <SignIn />;
}

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ApiProvider>
        <AppContent />
      </ApiProvider>
    </ThemeProvider>
  );
}

export default App;
