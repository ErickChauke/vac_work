import React from "react";
import type { QuickActionConfig } from "../../components/quick-actions/quickActions.shared";
import { QuickActionsPage } from "../../components/quick-actions/quickActions";

const config: QuickActionConfig = {
  pageTitle: "Use Items",
  pageSubtitle: "Select items to withdraw from stock.",

  taskType: "USE_ITEMS",
  taskNamePrefix: "Use Items",
  movementTypeName: "WITHDRAWAL",

  defaultDescription: "Quick usage of items from stock.",
  descriptionLabel: "",
  descriptionPlaceholder: "Add usage description / notes here",

  searchPlaceholder: "Search",

  panelTitle: "Usage Summary",
  confirmButtonText: "Confirm Usage",
  successMessage: "Inventory Updated Successfully!",
  emptyStateTitle: "No items selected yet.",
  emptyStateSubtitle: "Scan or tap items to use.",

  deltaSign: "-",
  quantityMode: "capToStock",

  snackbarAnchorOrigin: { vertical: "bottom", horizontal: "center" },
  mapErrorMessage: (err) => {
    if (err instanceof Error && err.message.includes("403")) {
      return "Permission Error: You are not authorized to create Tasks.";
    }
    return err instanceof Error ? err.message : "Failed to process usage.";
  },
};

export const UseItemsPage: React.FC = () => {
  return <QuickActionsPage config={config} />;
};
