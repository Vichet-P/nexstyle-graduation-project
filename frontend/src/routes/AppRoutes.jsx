import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useOutletContext } from "react-router";

import CustomerLayout from "../components/layout/CustomerLayout";
import AdminLayout from "../components/layout/AdminLayout";
import StaffLayout from "../components/layout/StaffLayout";
import LoadingSpinner from "../components/common/LoadingSpinner";
import ProtectedRoute from "./ProtectedRoute";
import RoleRoute from "./RoleRoute";

const Login = lazy(() => import("../pages/auth/Login"));
const Register = lazy(() => import("../pages/auth/Register"));
const ForgotPassword = lazy(() => import("../pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/auth/ResetPassword"));
const VerifyCode = lazy(() => import("../pages/auth/VerifyCode"));

const Home = lazy(() => import("../pages/customer/Home"));
const VisualSearch = lazy(() => import("../pages/customer/VisualSearch"));
const Products = lazy(() => import("../pages/customer/Products"));
const ProductDetail = lazy(() => import("../pages/customer/ProductDetail"));
const Cart = lazy(() => import("../pages/customer/Cart"));
const Checkout = lazy(() => import("../pages/customer/Checkout"));
const MyOrders = lazy(() => import("../pages/customer/MyOrders"));
const OrderDetail = lazy(() => import("../pages/customer/OrderDetail"));
const Profile = lazy(() => import("../pages/customer/Profile"));
const Wishlist = lazy(() => import("../pages/customer/Wishlist"));
const Notifications = lazy(() => import("../pages/customer/Notifications"));
const Rewards = lazy(() => import("../pages/customer/Rewards"));
const Support = lazy(() => import("../pages/customer/Support"));
const Recommendations = lazy(() => import("../pages/customer/Recommendations"));

const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboard"));
const ProductManagement = lazy(() => import("../pages/admin/ProductManagement"));
const ProductFormPage = lazy(() => import("../pages/admin/ProductFormPage"));
const CategoryManagement = lazy(() => import("../pages/admin/CategoryManagement"));
const CustomerManagement = lazy(() => import("../pages/admin/CustomerManagement"));
const HomepageContentManagement = lazy(() =>
  import("../pages/admin/HomepageContentManagement"),
);
const InventoryManagement = lazy(() => import("../pages/admin/InventoryManagement"));
const OrderManagement = lazy(() => import("../pages/admin/OrderManagement"));
const PromotionManagement = lazy(() => import("../pages/admin/PromotionManagement"));
const RewardsManagement = lazy(() => import("../pages/admin/RewardsManagement"));
const StaffManagement = lazy(() => import("../pages/admin/StaffManagement"));
const StaffPermissionsManagement = lazy(() =>
  import("../pages/admin/StaffPermissionsManagement"),
);
const StaffScheduleManagement = lazy(() =>
  import("../pages/admin/StaffScheduleManagement"),
);
const AdminReports = lazy(() => import("../pages/admin/AdminReports"));
const VisualSearchManagement = lazy(() => import("../pages/admin/VisualSearchManagement"));
const AdminSettings = lazy(() => import("../pages/admin/AdminSettings"));

const StaffOverview = lazy(() => import("../pages/staff/StaffOverview"));
const StaffInventory = lazy(() => import("../pages/staff/StaffInventory"));
const StaffNotifications = lazy(() => import("../pages/staff/StaffNotifications"));
const StaffOrders = lazy(() => import("../pages/staff/StaffOrders"));
const StaffProfile = lazy(() => import("../pages/staff/StaffProfile"));
const StaffSchedule = lazy(() => import("../pages/staff/StaffSchedule"));
const StaffSupport = lazy(() => import("../pages/staff/StaffSupport"));

function RouteFallback() {
  return (
    <div className="flex min-h-[420px] items-center justify-center px-4 py-10">
      <LoadingSpinner text="Loading page..." />
    </div>
  );
}

function StaffManagementView({ Page }) {
  const moduleStatus = useOutletContext();
  return <div className="nxs-admin-content">
    <Page workspace="staff" inventoryAccess={moduleStatus("inventory") === "allowed"} orderAccess={moduleStatus("orders") === "allowed"} />
  </div>;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route index element={<Home />} />

          <Route path="visual-search" element={<VisualSearch />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:id" element={<ProductDetail />} />

          <Route path="women" element={<Products filterType="women" />} />
          <Route path="men" element={<Products filterType="men" />} />
          <Route path="kids" element={<Products filterType="kids" />} />
          <Route
            path="new-arrivals"
            element={<Products filterType="new-arrivals" />}
          />
          <Route path="sale" element={<Products filterType="sale" />} />
          <Route
            path="accessories"
            element={<Products filterType="accessories" />}
          />
          <Route path="brands" element={<Products filterType="brands" />} />

          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="verify-code" element={<VerifyCode />} />
          <Route path="reset-password" element={<ResetPassword />} />

          <Route element={<ProtectedRoute />}>
            <Route path="cart" element={<Cart />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="my-orders" element={<MyOrders />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="profile" element={<Profile />} />
            <Route path="wishlist" element={<Wishlist />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="rewards" element={<Rewards />} />
            <Route path="support" element={<Support />} />
            <Route path="recommendations" element={<Recommendations />} />
          </Route>
        </Route>

        <Route element={<RoleRoute roles={["ADMIN"]} />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="orders" element={<OrderManagement />} />
            <Route path="support" element={<StaffSupport workspace="/admin" />} />
            <Route path="support/:ticketId" element={<StaffSupport workspace="/admin" />} />
            <Route path="notifications" element={<StaffNotifications admin />} />
            <Route path="products" element={<ProductManagement />} />
            <Route path="products/create" element={<ProductFormPage />} />
            <Route path="products/edit/:id" element={<ProductFormPage />} />
            <Route path="categories" element={<CategoryManagement />} />
            <Route path="customers" element={<CustomerManagement />} />
            <Route path="homepage" element={<HomepageContentManagement />} />
            <Route path="inventory" element={<InventoryManagement />} />
            <Route path="promos" element={<PromotionManagement />} />
            <Route path="rewards" element={<RewardsManagement />} />
            <Route path="staff" element={<StaffManagement />} />
            <Route path="permissions" element={<StaffPermissionsManagement />} />
            <Route path="schedules" element={<StaffScheduleManagement />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="visual-search" element={<VisualSearchManagement />} />
            <Route
              path="employees"
              element={<Navigate to="/admin/staff" replace />}
            />
          </Route>
        </Route>

        <Route element={<RoleRoute roles={["STAFF", "ADMIN"]} />}>
          <Route path="staff" element={<StaffLayout />}>
            <Route index element={<StaffOverview />} />
            <Route path="orders" element={<StaffOrders />} />
            <Route path="inventory" element={<StaffInventory />} />
            <Route path="products" element={<StaffManagementView Page={ProductManagement} />} />
            <Route path="products/create" element={<StaffManagementView Page={ProductFormPage} />} />
            <Route path="products/edit/:id" element={<StaffManagementView Page={ProductFormPage} />} />
            <Route path="promos" element={<StaffManagementView Page={PromotionManagement} />} />
            <Route path="promotions" element={<Navigate to="/staff/promos" replace />} />
            <Route path="reports" element={<StaffManagementView Page={AdminReports} />} />
            <Route path="support" element={<StaffSupport />} />
            <Route path="support/:ticketId" element={<StaffSupport />} />
            <Route path="schedule" element={<StaffSchedule />} />
            <Route path="notifications" element={<StaffNotifications />} />
            <Route path="profile" element={<StaffProfile />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
