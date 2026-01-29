import React, { useMemo } from "react";
import type { QuickActionConfig } from "../../components/quick-actions/quickActions.shared";
import { useLinkedTaskIdFromQuery } from "../../components/quick-actions/quickActions.shared";
import { QuickActionsPage } from "../../components/quick-actions/quickActions";

const baseConfig: QuickActionConfig = {
  pageTitle: "Return Items",
  pageSubtitle: "Select items being returned to stock.",

  taskType: "RETURN_ITEMS",
  taskNamePrefix: "Return Items",
  movementTypeName: "RETURN",

  defaultDescription: "Restocking returned items.",
  descriptionLabel: "",
  descriptionPlaceholder: "Add return description / notes here",

  searchPlaceholder: "Search",

  panelTitle: "Return Summary",
  confirmButtonText: "Confirm Return",
  successMessage: "Items Returned Successfully!",
  emptyStateTitle: "No return items yet.",
  emptyStateSubtitle: "Scan or tap items to return.",

  deltaSign: "+",

  mapErrorMessage: (err) => {
    if (err instanceof Error && err.message) return err.message;
    return "Failed to process return.";
  },
};

export const ReturnItemsPage: React.FC = () => {
  const linkedTaskId = useLinkedTaskIdFromQuery("taskId");

  const config = useMemo<QuickActionConfig>(() => {
    return {
      ...baseConfig,
      linkedTaskId,
      linkedTaskCaption: linkedTaskId ? "Linked to Task #" : undefined,
    };
  }, [linkedTaskId]);

  return <QuickActionsPage config={config} />;
};
