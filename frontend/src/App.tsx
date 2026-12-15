import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { Navbar } from "./components/Navbar";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ProfilePage } from "./pages/ProfilePage";
import { AdminUsersPage } from "./pages/AdminUsersPage";

import { PropertiesPage } from "./pages/PropertiesPage";
import { PropertyDetailsPage } from "./pages/PropertyDetailsPage";
import { LandlordPropertiesPage } from "./pages/LandlordPropertiesPage";
import { TenantViewingsPage } from "./pages/TenantViewingsPage";
import { AdminPropertiesPage } from "./pages/AdminPropertiesPage";

import { LeasesPage } from "./pages/LeasesPage";
import { BillingInvoicesPage } from "./pages/BillingInvoicesPage";
import { PayRentPage } from "./pages/PayRentPage";
import { PaymentHistoryPage } from "./pages/PaymentHistoryPage";

import "./styles.css";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Navbar />
          <Routes>
            <Route path="/" element={<Navigate to="/properties" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Properties & Viewings Module */}
            <Route path="/properties" element={<PropertiesPage />} />
            <Route path="/properties/:id" element={<PropertyDetailsPage />} />
            <Route
              path="/my-viewings"
              element={
                <ProtectedRoute allowedRoles={["Tenant"]}>
                  <TenantViewingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/landlord/properties"
              element={
                <ProtectedRoute allowedRoles={["Landlord"]}>
                  <LandlordPropertiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/properties"
              element={
                <ProtectedRoute allowedRoles={["Admin"]}>
                  <AdminPropertiesPage />
                </ProtectedRoute>
              }
            />

            {/* Users & Profile */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leases"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Landlord", "Admin"]}>
                  <LeasesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leases/:leaseId"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Landlord", "Admin"]}>
                  <LeasesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Admin"]}>
                  <BillingInvoicesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing/pay"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Admin"]}>
                  <PayRentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing/pay/:invoiceId"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Admin"]}>
                  <PayRentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/billing/history"
              element={
                <ProtectedRoute allowedRoles={["Tenant", "Admin"]}>
                  <PaymentHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route path="/users/:id" element={<ProfilePage />} />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={["Admin"]}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}