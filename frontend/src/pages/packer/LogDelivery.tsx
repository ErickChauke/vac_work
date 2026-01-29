import React from "react";
import type { QuickActionConfig } from "../../components/quick-actions/quickActions.shared";
import { QuickActionsPage } from "../../components/quick-actions/quickActions";

const config: QuickActionConfig = {
  pageTitle: "Log Delivery",
  pageSubtitle: "Select items included in this delivery.",

  taskType: "DELIVERY",
  taskNamePrefix: "Delivery",
  movementTypeName: "REPLENISHMENT",

  defaultDescription: "Incoming stock delivery.",
  descriptionLabel: "",
  descriptionPlaceholder: "Add delivery description / notes here",

  searchPlaceholder: "Search",

  panelTitle: "Delivery Summary",
  confirmButtonText: "Confirm Delivery",
  successMessage: "Delivery Logged Successfully!",
  emptyStateTitle: "No delivery items yet.",
  emptyStateSubtitle: "Scan or tap items to include in this delivery.",

  deltaSign: "+",

  snackbarAnchorOrigin: { vertical: "bottom", horizontal: "center" },
  mapErrorMessage: (err) => {
    if (err instanceof Error && err.message) return err.message;
    return "Failed to log delivery.";
  },
};

export const LogDeliveryPage: React.FC = () => {
  return <QuickActionsPage config={config} />;
};
