import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Typography,
  Stack,
  Button,
  Paper,
  Checkbox,
  TextField,
  Snackbar,
  Alert,
  Divider,
  useMediaQuery,
  useTheme,
  Chip,
  InputAdornment,
} from "@mui/material";

import { Search as SearchIcon } from "@mui/icons-material";

import type { Item } from "../../utils/types";

type Id = string | number;

export interface LowStockActionRequiredViewProps {
  inventory: Item[];
  onOpenItem?: (id: Id, category?: string) => void;
}

export type OrderedRow = {
  id: Id;
  name: string;
  category: string;
  supplier: string;
  orderedQty: number;
  orderDate: string;
  taskId?: number; // ✅ keep compatible with your existing location.state logic
};

const TOKENS = {
  title: "#172b4d",
  text: "#111827",
  muted: "rgba(17, 24, 39, 0.55)",
  controlBg: "#f3f4f6",
  controlText: "rgba(17, 24, 39, 0.45)",
  border: "#e5e7eb",
  radiusControl: 10,
  radiusCard: 2.5,
  radiusPanel: 2.5,
  danger: "#ff4d4f",
} as const;

const AlreadyOrderedPanel: React.FC<{
  orderedRows: OrderedRow[];
  onRemove: (id: Id) => void;
}> = ({ orderedRows, onRemove }) => {
  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: TOKENS.radiusPanel,
        bgcolor: "#ffffff",
        borderColor: TOKENS.border,
        overflow: "hidden",
      }}
    >
      <Box sx={{ p: 2.5, pb: 2 }}>
        <Typography sx={{ color: TOKENS.text, fontWeight: 600, fontSize: "1.05rem" }}>
          Already Ordered
        </Typography>
        <Typography sx={{ color: TOKENS.muted, fontSize: "0.92rem", mt: 0.5 }}>
          Items below threshold that have already been logged.
        </Typography>
      </Box>

      <Divider sx={{ borderColor: TOKENS.border }} />

      <Box sx={{ p: 2 }}>
        {orderedRows.length === 0 ? (
          <Box sx={{ p: 2, textAlign: "center" }}>
            <Typography sx={{ color: TOKENS.muted, fontSize: "0.95rem" }}>
              No items ordered yet.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.25}>
            {orderedRows.map((o) => (
              <Box
                key={String(o.id)}
                sx={{
                  p: 1.25,
                  borderRadius: 2,
                  border: `1px solid ${TOKENS.border}`,
                  bgcolor: "rgba(17,24,39,0.04)",
                }}
              >
                {/* ✅ STEP 3 GOES RIGHT HERE: replace your existing header row with this */}
                <Stack direction="row" alignItems="baseline" justifyContent="space-between">
                  <Typography sx={{ color: TOKENS.text, fontWeight: 600, fontSize: "0.95rem" }}>
                    {o.name}
                  </Typography>

                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography sx={{ color: TOKENS.muted, fontWeight: 700, fontSize: "0.9rem" }}>
                      {o.orderedQty} ordered
                    </Typography>

                    <Button
                      size="small"
                      onClick={() => onRemove(o.id)}
                      sx={{
                        textTransform: "none",
                        fontWeight: 600,
                        minWidth: "auto",
                        px: 1.25,
                        borderRadius: 2,
                        border: `1px solid ${TOKENS.border}`,
                        color: TOKENS.muted,
                        "&:hover": { bgcolor: "rgba(17,24,39,0.06)" },
                      }}
                    >
                      Remove
                    </Button>
                  </Stack>
                </Stack>

                <Stack direction="row" spacing={1.25} sx={{ mt: 0.5 }} alignItems="center">
                  {o.supplier && o.supplier !== "—" && (
                    <>
                      <Typography sx={{ color: TOKENS.muted, fontSize: "0.9rem" }}>
                        {o.supplier}
                      </Typography>

                      <Box
                        sx={{
                          width: 4,
                          height: 4,
                          borderRadius: 99,
                          bgcolor: "rgba(17,24,39,0.25)",
                        }}
                      />
                    </>
                  )}
                  <Box
                    sx={{
                      width: 4,
                      height: 4,
                      borderRadius: 99,
                      bgcolor: "rgba(17,24,39,0.25)",
                    }}
                  />
                  <Typography sx={{ color: TOKENS.muted, fontSize: "0.9rem" }}>
                    {o.orderDate}
                  </Typography>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Paper>
  );
};

export const LowStockView: React.FC<LowStockActionRequiredViewProps> = ({
  inventory,
  onOpenItem,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const navigate = useNavigate();
  const location = useLocation();

  const [selectedIds, setSelectedIds] = useState<Set<Id>>(new Set());
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const [orderedRows, setOrderedRows] = useState<OrderedRow[]>(() => {
    try {
      const saved = localStorage.getItem("lowStockOrderedItems");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const removeOrderedRow = (id: Id) => {
  const key = idKey(id);

  // remove from UI
  setOrderedRows((prev) => prev.filter((r) => idKey(r.id) !== key));

  // also clear any processed events for that item so it doesn't re-appear
  processedOrderEventsRef.current = new Set(
    Array.from(processedOrderEventsRef.current).filter((evt) => !evt.includes(`|item:${key}`))
  );
  try {
    localStorage.setItem(
      PROCESSED_ORDER_EVENTS_KEY,
      JSON.stringify(Array.from(processedOrderEventsRef.current))
    );
  } catch (err) {
    console.error("Failed to persist processed order events", err);
  }
};

  const [snack, setSnack] = useState({ open: false, msg: "" });

  // UI-only state
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const processedNavRef = useRef<string | null>(null);
  //const prevStockRef = useRef<Map<Id, number>>(new Map());

  const PROCESSED_ORDER_EVENTS_KEY = "lowStockProcessedOrderEvents";
const processedOrderEventsRef = useRef<Set<string>>(new Set());



  const defer = (fn: () => void) => {
  queueMicrotask(fn); // ✅ modern, fast
  // if your environment ever complains, use: setTimeout(fn, 0);
};



  // --- REAL getters based on your Item interface ---
  const getStock = useCallback((item: Item) => item.stockCount ?? 0, []);
  const getThreshold = useCallback((item: Item) => item.lowStockThreshold ?? 0, []);


  const processedInventoryRef = useRef<string | null>(null);


  //const idKey = (id: Id) => String(id);

  //const prevStockRef = useRef<Map<string, number>>(new Map());


  // Item has no "category" field, so use itemType.name as category label
  const getCategory = useCallback((item: Item) => item.itemType?.name ?? "", []);

  // Item has no supplier relation in your interface
  const getSupplier = () => "—";

  // Suggest qty to get ABOVE threshold (matches old "Need" intent)
  const getSuggestedQty = (item: Item) =>
    Math.max(1, getThreshold(item) - getStock(item) + 1);

  //const processedNavRef = useRef<string | null>(null);

  const idKey = (id: Id) => String(id);

const PREV_STOCK_KEY = "lowStockPrevStock";

const prevStockRef = useRef<Map<string, number>>(new Map());

// load previous stock snapshot ONCE (survives remounts)
useEffect(() => {
   try {
    const raw = localStorage.getItem(PROCESSED_ORDER_EVENTS_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw) as string[];
    processedOrderEventsRef.current = new Set(arr);
  } catch (err) {
    console.error("Failed to load processed order events", err);
  }
}, []);
const persistProcessedOrderEvents = () => {
  try {
    localStorage.setItem(
      PROCESSED_ORDER_EVENTS_KEY,
      JSON.stringify(Array.from(processedOrderEventsRef.current))
    );
  } catch (err) {
    console.error("Failed to persist processed order events", err);
  }
};



  useEffect(() => {
  const state = location.state as any;
  if (!state) return;

  const orderedItems = state.orderedItems as OrderedRow[] | undefined;
  const completedTaskId = state.completedDeliveryTaskId as number | undefined;

  if (!orderedItems && !completedTaskId) return;

  // ✅ Guard: prevents double-processing (e.g., React 18 StrictMode)
  const signature = JSON.stringify({
    key: location.key, // unique per navigation
    orderedItems,
    completedTaskId,
  });

  if (processedNavRef.current === signature) return;
  processedNavRef.current = signature;

  if (completedTaskId) {
  defer(() => {
    setOrderedRows((prev) => prev.filter((row) => row.taskId !== completedTaskId));
    setSnack({ open: true, msg: "Delivery completed. Removed from Already Ordered." });
  });
}

  if (orderedItems && Array.isArray(orderedItems) && orderedItems.length > 0) {
  defer(() => {
    setOrderedRows((prev) => {
      const map = new Map<string, OrderedRow>();
      prev.forEach((row) => map.set(idKey(row.id), row));

      let addedAny = false;

      orderedItems.forEach((incoming) => {
        const itemKey = idKey(incoming.id);

        // ✅ event key: taskId is best; fallback to date+qty if taskId missing
        const eventKey =
          incoming.taskId != null
            ? `task:${incoming.taskId}|item:${itemKey}`
            : `date:${incoming.orderDate}|qty:${incoming.orderedQty}|item:${itemKey}`;

        // ✅ If we've already processed this exact event, skip it
        if (processedOrderEventsRef.current.has(eventKey)) return;

        processedOrderEventsRef.current.add(eventKey);
        addedAny = true;

        const existing = map.get(itemKey);

        if (!existing) {
          map.set(itemKey, incoming);
          return;
        }

        // If it's a new event for the same item, add quantities
        map.set(itemKey, {
          ...existing,
          orderedQty: (existing.orderedQty ?? 0) + (incoming.orderedQty ?? 0),
          orderDate: incoming.orderDate || existing.orderDate,
          taskId: incoming.taskId ?? existing.taskId,
        });
      });

      // persist the processed events only if something was added
      if (addedAny) persistProcessedOrderEvents();

      return Array.from(map.values());
    });

    setSnack({ open: true, msg: "Orders processed successfully." });
  });
}
  window.history.replaceState({}, document.title);
}, [location.key, location.state]);


  useEffect(() => {
  const inv = Array.isArray(inventory) ? inventory : [];

  const current = new Map<string, number>();
  inv.forEach((i) => current.set(idKey(i.id), getStock(i)));

  const signature = JSON.stringify(Object.fromEntries(current));
  if (processedInventoryRef.current === signature) return;
  processedInventoryRef.current = signature;

  const prevSnapshot = prevStockRef.current;

  if (prevSnapshot.size === 0) {
    prevStockRef.current = current;
    try {
      localStorage.setItem(PREV_STOCK_KEY, JSON.stringify(Object.fromEntries(current)));
    } catch (err) {
      console.error("Failed to persist previous stock snapshot", err);
    }
    return;
  }

  defer(() => {
    setOrderedRows((prev) => {
      const next: OrderedRow[] = [];

      for (const row of prev) {
        const key = idKey(row.id);
        const item = inv.find((i) => idKey(i.id) === key);
        if (!item) {
          next.push(row);
          continue;
        }

        const prevStock = prevSnapshot.get(key) ?? getStock(item);
        const currStock = getStock(item);

        const increasedBy = Math.max(0, currStock - prevStock);
        const newQty = Math.max(0, Number(row.orderedQty ?? 0) - increasedBy);

        const stillLowStock = currStock <= getThreshold(item);

        if (stillLowStock && newQty > 0) {
          next.push({ ...row, orderedQty: newQty });
        }
      }

      return next;
    });

    prevStockRef.current = current;
    try {
      localStorage.setItem(PREV_STOCK_KEY, JSON.stringify(Object.fromEntries(current)));
    } catch (err) {
      console.error("Failed to persist previous stock snapshot", err);
    }
  });
}, [inventory]);


  // --- Low stock logic aligned with old version ---
  const lowStockRows = useMemo(() => {
  if (!Array.isArray(inventory)) return [];

  return inventory
    .filter((x) => getStock(x) <= getThreshold(x))
    .sort((a, b) => {
      const aSeverity = getThreshold(a) - getStock(a);
      const bSeverity = getThreshold(b) - getStock(b);
      if (aSeverity !== bSeverity) return bSeverity - aSeverity;
      return (a.name ?? "").localeCompare(b.name ?? "");
    });
}, [inventory, getStock, getThreshold]);


  const orderedIdSet = useMemo(() => new Set(orderedRows.map((x) => x.id)), [orderedRows]);
  const isAlreadyOrdered = (id: Id) => orderedIdSet.has(id);

  const isCategoryPage = activeCategory !== null;
  const isSearching = search.trim().length > 0;
  const previewLimit = isMobile ? 4 : 5;

  // UI-only filtering (search + category page)
  const visibleActionRows = useMemo(() => {
  const q = search.trim().toLowerCase();
  let base = lowStockRows;

  if (q) {
    base = base.filter((r) => {
      const name = (r.name ?? "").toLowerCase();
      const cat = (getCategory(r) ?? "").toLowerCase();
      return name.includes(q) || cat.includes(q);
    });
  }

  if (activeCategory) {
    base = base.filter((r) => (getCategory(r) || "Uncategorized") === activeCategory);
  }

  return base;
}, [lowStockRows, search, activeCategory, getCategory]);


  // ✅ Group into categories (used for category view + chips)
  const groupedPending = useMemo(() => {
  const map = new Map<string, Item[]>();

  visibleActionRows.forEach((item) => {
    const key = (getCategory(item) || "Uncategorized").trim() || "Uncategorized";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  });

  const groups = Array.from(map.entries()).map(([category, items]) => ({
    category,
    items: items.slice().sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
  }));

  groups.sort((a, b) => a.category.localeCompare(b.category));
  return groups;
}, [visibleActionRows, getCategory]);


  // ✅ For chips row (use the unfiltered lowStockRows so chips don’t disappear weirdly)
  const allCategoryGroups = useMemo(() => {
  const map = new Map<string, number>();
  lowStockRows.forEach((item) => {
    const key = (getCategory(item) || "Uncategorized").trim() || "Uncategorized";
    map.set(key, (map.get(key) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => a.category.localeCompare(b.category));
}, [lowStockRows, getCategory]);


  const visibleSelectedCount = useMemo(() => {
    let count = 0;
    visibleActionRows.forEach((r) => {
      if (selectedIds.has(r.id)) count += 1;
    });
    return count;
  }, [visibleActionRows, selectedIds]);

  const visibleTotal = visibleActionRows.length;
  const handleLogDelivery = () => {
    if (selectedIds.size === 0) return;

    const date = new Date().toISOString().slice(0, 10);

    const itemsToOrder: OrderedRow[] = visibleActionRows
      .filter((r) => selectedIds.has(r.id))
      .map((r) => ({
        id: r.id,
        name: r.name,
        category: getCategory(r),
        supplier: getSupplier(),
        orderedQty: qtyById[String(r.id)] ?? getSuggestedQty(r),
        orderDate: date,
      }));

    navigate("/tasks/create", {
      state: {
        taskType: "DELIVERY",
        source: "LOW_STOCK",
        preselectedItems: itemsToOrder,
        returnPath: location.pathname,
      },
    });
  };

  const toggleSelectAll = () => {
    if (visibleSelectedCount === visibleTotal) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleActionRows.map((r) => r.id)));
    }
  };

  const toggleRow = (id: Id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const CardRow = ({ row }: { row: Item }) => {
    const stock = getStock(row);
    const threshold = getThreshold(row);
    const suggested = qtyById[String(row.id)] ?? getSuggestedQty(row);
    return (
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: TOKENS.radiusCard,
          bgcolor: "#ffffff",
          borderColor: TOKENS.border,
        }}
      >
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Checkbox
            checked={selectedIds.has(row.id)}
            onChange={() => toggleRow(row.id)}
            sx={{ mt: 0.25 }}
          />

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
              <Typography
                onClick={() => onOpenItem?.(row.id, getCategory(row))}
                sx={{
                  color: TOKENS.text,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  fontSize: "1.0rem",
                }}
              >
                {row.name}
              </Typography>

              {isAlreadyOrdered(row.id) && (
                <Chip
                  size="small"
                  label="Already ordered"
                  sx={{
                    height: 24,
                    bgcolor: "rgba(17,24,39,0.06)",
                    color: TOKENS.muted,
                    border: `1px solid ${TOKENS.border}`,
                    fontWeight: 600,
                  }}
                />
              )}
            </Stack>

            <Typography sx={{ mt: 0.35, color: TOKENS.muted, fontSize: "0.9rem" }}>
              {getCategory(row) || "—"}
              {getSupplier() !== "—" && (
                <> • {getSupplier()}</>
              )}
            </Typography>


            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={{ xs: 1.25, sm: 2 }}
              sx={{ mt: 1.25 }}
              alignItems={{ sm: "center" }}
              justifyContent="space-between"
            >
              <Box>
                <Typography sx={{ color: TOKENS.muted, fontSize: 12, fontWeight: 600 }}>
                  Stock / Threshold
                </Typography>
                <Typography sx={{ color: TOKENS.text, fontSize: "0.98rem" }}>
                  <Box component="span" sx={{ color: TOKENS.danger, fontWeight: 700 }}>
                    {stock}
                  </Box>{" "}
                  / {threshold}
                </Typography>
              </Box>

              <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                <Typography sx={{ color: TOKENS.muted, fontSize: 12, fontWeight: 600 }}>
                  Suggested
                </Typography>
                <TextField
                  size="small"
                  type="number"
                  value={suggested}
                  onChange={(e) =>
                    setQtyById({ ...qtyById, [String(row.id)]: Number(e.target.value) })
                  }
                  sx={{
                    width: 92,
                    "& .MuiOutlinedInput-root": {
                      bgcolor: "#fff",
                      borderRadius: 2,
                      color: TOKENS.text,
                      "& fieldset": { borderColor: TOKENS.border },
                      "&:hover fieldset": { borderColor: "rgba(17,24,39,0.18)" },
                      "&.Mui-focused fieldset": { borderColor: "rgba(17,24,39,0.24)" },
                    },
                    "& input": {
                      textAlign: "center",
                      py: 0.75,
                    },
                  }}
                />
              </Stack>
            </Stack>
          </Box>
        </Stack>
      </Paper>
    );
  };


  return (
  <Box sx={{ width: "100%", maxWidth: 1400, mx: "auto", px: { xs: 0, md: 1 } }}>
      {/* Header (match Inventory typography) */}
      <Box
  sx={{
    mb: 2,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 2,
  }}
>
  <Box>
    <Typography
      sx={{
        fontSize: "2.1rem",
        fontWeight: 600,
        letterSpacing: "-0.02em",
        color: TOKENS.title,
        lineHeight: 1.1,
      }}
    >
      Low Stock
    </Typography>

    <Typography sx={{ mt: 1, color: TOKENS.muted, fontSize: "1rem" }}>
      Items at or below thresholds
    </Typography>
  </Box>

  <Button
    variant="contained"
    onClick={handleLogDelivery}
    disabled={visibleSelectedCount === 0}
    sx={{
      height: 42,
      textTransform: "none",
      fontWeight: 600,
      borderRadius: 2.5,
      px: 3,
      bgcolor: "#111827",
      color: "white",
      whiteSpace: "nowrap",
      "&:hover": { bgcolor: "#000000" },
      "&.Mui-disabled": {
        color: "rgba(255,255,255,0.65)",
        bgcolor: "rgba(17,24,39,0.25)",
      },
    }}
  >
    Schedule Delivery ({visibleSelectedCount})
  </Button>
</Box>

      {/* Main layout */}
      <Stack direction={{ xs: "column", lg: "row" }} spacing={3} alignItems="flex-start">
        {/* Left */}
        <Box sx={{ flex: 1, width: "100%" }}>
          {/* Search (match Inventory control styling) */}
          <Box sx={{ mt: 2.5, mb: 2 }}>
            <TextField
              placeholder="Search items"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (activeCategory && e.target.value.trim().length > 0) setActiveCategory(null);
              }}
              fullWidth
              size="medium"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: TOKENS.controlText, fontSize: 22 }} />
                  </InputAdornment>
                ),
                sx: {
                  height: 52,
                  borderRadius: `${TOKENS.radiusControl}px`,
                  background: TOKENS.controlBg,
                  px: 1,
                  fontSize: "1rem",
                  "& fieldset": { border: "none" },
                  "& input": {
                    py: 1.2,
                  },
                  "& input::placeholder": {
                    color: TOKENS.controlText,
                    opacity: 1,
                    fontSize: "0.95rem",
                  },
                },
              }}
            />

          </Box>

          {/* Category chips + Select all */}
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ mb: 1.25, gap: 1 }}
          >
            {/* Chips (scrollable left) */}
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                overflowX: "auto",
                pb: 0.25,
                "&::-webkit-scrollbar": { height: 6 },
                "&::-webkit-scrollbar-thumb": {
                  background: "rgba(17,24,39,0.15)",
                  borderRadius: 99,
                },
              }}
            >
              <Stack direction="row" spacing={1} sx={{ width: "max-content" }}>
                <Chip
                  label={`All (${lowStockRows.length})`}
                  clickable
                  onClick={() => setActiveCategory(null)}
                  sx={{
                    height: 30,
                    fontWeight: 600,
                    bgcolor: activeCategory === null ? "#111827" : "rgba(17,24,39,0.06)",
                    color: activeCategory === null ? "white" : TOKENS.text,
                    "&:hover": { opacity: 0.9 },
                  }}
                />

              {allCategoryGroups.map((c) => (
                <Chip
                  key={c.category}
                  label={`${c.category} (${c.count})`}
                  clickable
                  onClick={() => setActiveCategory(c.category)}
                  sx={{
                    height: 30,
                    fontWeight: 600,
                    bgcolor: activeCategory === c.category ? "#111827" : "rgba(17,24,39,0.06)",
                    color: activeCategory === c.category ? "white" : TOKENS.text,
                    "&:hover": { opacity: 0.9 },
                  }}
                />
              ))}
            </Stack>
          </Box>

              {/* Select all (pinned right) */}
              <Button
                size="small"
                onClick={toggleSelectAll}
                sx={{
                  textTransform: "none",
                  fontWeight: 600,
                  color: TOKENS.text,
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  border: `1px solid ${TOKENS.border}`,
                  borderRadius: 2,
                  px: 1.5,
                  "&:hover": { bgcolor: "rgba(17,24,39,0.04)" },
                }}
              >
                {visibleSelectedCount === visibleTotal ? "Unselect all" : "Select all"}
              </Button>
            </Stack>


          {/* Breadcrumb if inside category */}
          {isCategoryPage && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <Button
                variant="text"
                onClick={() => setActiveCategory(null)}
                sx={{
                  p: 0,
                  minWidth: "auto",
                  textTransform: "none",
                  fontWeight: 500,
                  color: TOKENS.muted,
                  "&:hover": { bgcolor: "transparent", opacity: 0.75 },
                }}
              >
                Categories
              </Button>
              <Typography sx={{ color: TOKENS.muted, fontWeight: 500 }}>/</Typography>
              <Typography sx={{ color: TOKENS.text, fontWeight: 600 }}>
                {activeCategory}
              </Typography>
            </Stack>
          )}

          {/* CATEGORY VIEW (when NOT searching and NOT inside a category) */}
          {!isSearching && !isCategoryPage ? (
            <Stack spacing={2}>
              {groupedPending.length === 0 ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 3,
                    borderRadius: TOKENS.radiusPanel,
                    bgcolor: "#ffffff",
                    borderColor: TOKENS.border,
                    textAlign: "center",
                  }}
                >
                  <Typography sx={{ color: TOKENS.muted }}>No low-stock items.</Typography>
                </Paper>
              ) : (
                groupedPending.map((group) => {
                  const show = group.items.slice(0, previewLimit);
                  const remaining = Math.max(0, group.items.length - show.length);

                  return (
                    <Box key={group.category} sx={{ mb: 3 }}>
                      <Stack sx={{ mb: 1.50 }}>
                        <Typography sx={{ color: TOKENS.text, fontWeight: 600, fontSize: "1rem" }}>
                          {group.category}
                          <Box component="span" sx={{ color: TOKENS.muted, fontWeight: 500, ml: 0.75 }}>
                            ({group.items.length})
                          </Box>
                        </Typography>

                        <Button
                          variant="text"
                          size="small"
                          onClick={() => setActiveCategory(group.category)}
                          sx={{
                            mt: 0.25,
                            p: 0,
                            minWidth: "auto",
                            alignSelf: "flex-start",
                            textTransform: "none",
                            fontWeight: 600,
                            fontSize: "0.85rem",
                            color: TOKENS.muted,
                            textDecoration: "underline",
                            "&:hover": { bgcolor: "transparent", opacity: 0.8, textDecoration: "underline" },
                          }}
                        >
                          See all{remaining > 0 ? ` (+${remaining})` : ""}
                        </Button>
                      </Stack>


                      <Stack spacing={1.75}>
                        {show.map((item) => (
                          <CardRow key={item.id} row={item} />
                        ))}
                      </Stack>
                    </Box>
                  );
                })
              )}
            </Stack>
          ) : (
            // NORMAL LIST VIEW (search results OR inside category)
            <Stack spacing={1.25}>
              {visibleActionRows.map((r) => (
                <CardRow key={r.id} row={r} />
              ))}

              {visibleActionRows.length === 0 && (
                <Paper
                  variant="outlined"
                  sx={{
                    p: 3,
                    borderRadius: TOKENS.radiusPanel,
                    bgcolor: "#ffffff",
                    borderColor: TOKENS.border,
                    textAlign: "center",
                  }}
                >
                  <Typography sx={{ color: TOKENS.muted }}>No low-stock items.</Typography>
                </Paper>
              )}
            </Stack>
          )}
        </Box>

        {/* Right */}
        <Box
          sx={{
            width: { xs: "100%", lg: 600 },
            position: { lg: "sticky" },
            top: { lg: 16 },
            flexShrink: 0,
            pt: { xs: 0, lg: 2 },
          }}
        >
         <AlreadyOrderedPanel orderedRows={orderedRows} onRemove={removeOrderedRow} />


        </Box>
      </Stack>

      <Snackbar
        open={snack.open}
        autoHideDuration={3000}
        onClose={() => setSnack({ ...snack, open: false })}
      >
        <Alert severity="success" variant="filled" sx={{ borderRadius: "10px" }}>
          {snack.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};
