import type { SnackbarOrigin } from "@mui/material/Snackbar";
import { useSearchParams } from "react-router-dom";

export type QuantityMode = "unbounded" | "capToStock";

export type QuickActionConfig = {
  pageTitle: string;
  pageSubtitle: string;

  taskType: "DELIVERY" | "RETURN_ITEMS" | "USE_ITEMS";
  taskNamePrefix: string;
  movementTypeName: "REPLENISHMENT" | "RETURN" | "WITHDRAWAL";

  defaultDescription: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;

  searchPlaceholder: string;

  panelTitle: string;
  confirmButtonText: string;
  successMessage: string;
  emptyStateTitle: string;
  emptyStateSubtitle: string;

  deltaSign: "+" | "-";
  quantityMode?: QuantityMode;

  linkedTaskId?: number;
  linkedTaskCaption?: string;

  snackbarAnchorOrigin?: SnackbarOrigin;
  mapErrorMessage?: (err: unknown) => string;
};

export const useLinkedTaskIdFromQuery = (paramName: string = "taskId") => {
  const [searchParams] = useSearchParams();
  const taskIdParam = searchParams.get(paramName);
  return taskIdParam ? parseInt(taskIdParam, 10) : undefined;
};
