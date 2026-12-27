import { Navigate, Outlet, useLocation } from "react-router";

import LoadingSpinner from "../components/common/LoadingSpinner";
import { useAuth } from "../hooks";

export default function RoleRoute({ roles = [] }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner text="Checking permissions..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!roles.includes(user?.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
