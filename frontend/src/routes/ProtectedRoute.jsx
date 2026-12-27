import { Navigate, Outlet, useLocation } from "react-router";

import LoadingSpinner from "../components/common/LoadingSpinner";
import { useAuth } from "../hooks";

export default function ProtectedRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner text="Checking authentication..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
