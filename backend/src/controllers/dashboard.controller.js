import {
  getDashboardOverviewService,
  getInventoryAnalyticsService,
  getRevenueTrendsService,
  getSalesByCategoryService,
  getStaffDashboardService,
  getCustomerAnalyticsService,
} from "../services/dashboard.service.js";

export const getDashboardOverview = async (req, res) => {
  try {
    const data = await getDashboardOverviewService();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
// =================================================
// PHASE 2: REVENUE TRENDS
// =================================================
export const getRevenueTrends = async (req, res) => {
  try {
    const data = await getRevenueTrendsService();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("[Dashboard Controller - Revenue]:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// =================================================
// PHASE 4: INVENTORY ANALYTICS
// =================================================
export const getInventoryAnalytics = async (req, res) => {
  try {
    const data = await getInventoryAnalyticsService();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("[Dashboard Controller - Inventory]:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// =================================================
// PHASE 3: SALES BY CATEGORY
// =================================================
export const getSalesByCategory = async (req, res) => {
  try {
    const data = await getSalesByCategoryService();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("[Dashboard Controller - Category Sales]:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// =================================================
// PHASE 5: STAFF DASHBOARD
// =================================================
export const getStaffDashboard = async (req, res) => {
  try {
    const data = await getStaffDashboardService();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("[Dashboard Controller - Staff]:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

// =================================================
// PHASE 6: CUSTOMER ANALYTICS
// =================================================
export const getCustomerAnalytics = async (req, res) => {
  try {
    const data = await getCustomerAnalyticsService();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("[Dashboard Controller - Customers]:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};
