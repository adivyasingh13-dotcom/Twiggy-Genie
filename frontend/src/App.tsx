import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { Layout } from "./components/Layout";
import { useAuth } from "./context/AuthContext";
import { LandingPage } from "./pages/LandingPage";
import { DiscoveryPage } from "./pages/DiscoveryPage";
import { RestaurantDetailPage } from "./pages/RestaurantDetailPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { AddressesPage, ProfilePage } from "./pages/ProfilePage";
import { GenieChatPage } from "./pages/GenieChatPage";
import { CartPage } from "./pages/CartPage";
import { ConfirmOrderPage } from "./pages/ConfirmOrderPage";
import { OrderHistoryPage, OrderTrackingPage } from "./pages/OrdersPage";

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-[#5C6660]">
        Loading your account…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/discover" element={<DiscoveryPage mode="discover" />} />
        <Route path="/restaurants" element={<DiscoveryPage mode="listing" />} />
        <Route path="/restaurants/:id" element={<RestaurantDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/genie" element={<GenieChatPage />} />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/addresses"
          element={
            <ProtectedRoute>
              <AddressesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cart"
          element={
            <ProtectedRoute>
              <CartPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/confirm"
          element={
            <ProtectedRoute>
              <ConfirmOrderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <OrderHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:orderId"
          element={
            <ProtectedRoute>
              <OrderTrackingPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
