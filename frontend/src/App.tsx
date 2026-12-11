import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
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

import { ApplicationsPage } from "./pages/ApplicationsPage";
import { LeasesPage } from "./pages/LeasesPage";

import "./styles.css";

export default function App() {
  return (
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
            path="/applications"
            element={
              <ProtectedRoute allowedRoles={["Tenant", "Landlord"]}>
                <ApplicationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leases"
            element={
              <ProtectedRoute allowedRoles={["Tenant", "Landlord"]}>
                <LeasesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leases/:leaseId"
            element={
              <ProtectedRoute allowedRoles={["Tenant", "Landlord"]}>
                <LeasesPage />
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
  );
}