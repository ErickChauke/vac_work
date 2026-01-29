import React, { useMemo, useState, useCallback } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Stack,
  Chip,
  TextField,
  InputAdornment,
  CardActionArea,
} from '@mui/material';

import {
  Search as SearchIcon,
  Assignment as AssignmentIcon,
  Loop,
  CheckCircle as CheckCircleIcon,
  ArrowDropDown as ArrowDropDownIcon,
} from '@mui/icons-material';

import type { Task, TaskPriorityName } from '../../utils/types';
import {
  parseSearchDate,
  doesTaskMatchDate,
  isTaskScheduledForToday,
  formatDate,
} from '../../utils/taskHelpers';

interface TasksViewProps {
  events: Task[];
  onOpenTask?: (task: Task) => void;
}

const getPriorityChipColor = (
  priority?: TaskPriorityName,
): 'default' | 'success' | 'error' => {
  if (priority === 'URGENT') return 'error';
  if (priority === 'NORMAL') return 'success';
  return 'default';
};

export const TasksView: React.FC<TasksViewProps> = ({ events, onOpenTask }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [completedFilter, setCompletedFilter] = useState<'all' | 'today' | 'byDate'>('all');

  const handleSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setSearchTerm(event.target.value);
    },
    [],
  );

  const handleOpen = useCallback(
    (task: Task) => () => {
      onOpenTask?.(task);
    },
    [onOpenTask],
  );

  const { todayTasks, upcomingTasks, completedTasks } = useMemo<{
    todayTasks: Task[];
    upcomingTasks: Task[];
    completedTasks: Task[];
  }>(() => {
    let baseList = events.filter(task => {
      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;

      // Try to parse as date
      const searchDate = parseSearchDate(searchTerm);
      if (searchDate) {
        return doesTaskMatchDate(task, searchDate);
      }

      // Otherwise search by name/description
      const name = task.name ?? '';
      const desc = task.description ?? '';
      return (
        name.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q)
      );
    });

    baseList = baseList.sort((a, b) => {
      const priorityA = a.priority?.name ?? 'NORMAL';
      const priorityB = b.priority?.name ?? 'NORMAL';

      if (priorityA === 'URGENT' && priorityB !== 'URGENT') return -1;
      if (priorityB === 'URGENT' && priorityA !== 'URGENT') return 1;

      const aTime = a.startDate ? new Date(a.startDate).getTime() : 0;
      const bTime = b.startDate ? new Date(b.startDate).getTime() : 0;

      return aTime - bTime;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayTasks: Task[] = [];
    const upcomingTasks: Task[] = [];
    const completedTasks: Task[] = [];

    baseList.forEach(task => {
      // [FIX START] Use backend computed status first
      if ((task as any).isCompleted === true) {
        completedTasks.push(task);
        return;
      }

      // Fallback: Local calculation (mirroring backend logic)
      const hasMovements = task.stockMovements && task.stockMovements.length > 0;
      
      // [NEW] Check for Stock Take records (Fix for perfect stock takes)
      const stockTakes = (task as any).stockTakes;
      const hasStockTakes = stockTakes && stockTakes.length > 0;

      let isCompleted = false;

      // Standard completion check (Movements OR StockTakes)
      if (!task.rrule && (hasMovements || hasStockTakes)) {
        isCompleted = true;
      }

      // Recurring check
      if (task.rrule) {
        const todayStr = new Date().toDateString();
        
        // Check movements done today
        const doneToday = task.stockMovements?.some(movement => {
          const moveDate = new Date(movement.createdAt).toDateString();
          return moveDate === todayStr;
        });

        // [NEW] Check stock takes done today
        const stockTakeDoneToday = stockTakes?.some((st: any) => {
           // Use dateStart or createdAt depending on what backend sends
           const stDate = new Date(st.createdAt || st.dateStart).toDateString();
           return stDate === todayStr;
        });

        if (doneToday || stockTakeDoneToday) {
          isCompleted = true;
        }
      }

      // Explicit end date check
      if (task.rrule && task.endDate) {
        const end = new Date(task.endDate).getTime();
        const now = new Date().getTime();
        if (end < now) {
          isCompleted = true;
        }
      }
      // [FIX END]

      if (isCompleted) {
        completedTasks.push(task);
        return;
      }

      // Check if task is scheduled for today
      if (isTaskScheduledForToday(task)) {
        todayTasks.push(task);
        return;
      }

      // Otherwise it's upcoming
      upcomingTasks.push(task);
    });

    return { todayTasks, upcomingTasks, completedTasks };
  }, [events, searchTerm]);

  const hasActiveTasks = todayTasks.length + upcomingTasks.length > 0;
  const isSearching = searchTerm.trim() !== '';

  const renderTaskCard = (task: Task) => {
    const priorityName: TaskPriorityName = task.priority?.name ?? 'NORMAL';
    // Helper to determine if we should show "Completed" chip
    const isCompleted = completedTasks.includes(task);

    return (
      <Card key={task.id} variant="outlined">
        <CardActionArea
          onClick={handleOpen(task)}
          sx={{ textAlign: 'left', alignItems: 'stretch' }}
        >
          <CardContent>
            <Stack direction="row" spacing={1.5} alignItems="flex-start">
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'primary.light',
                }}
              >
                <AssignmentIcon fontSize="small" color="primary" />
              </Box>

              <Box flex={1}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="subtitle1" fontWeight={600}>
                    {task.name}
                  </Typography>

                  {priorityName !== 'NORMAL' && (
                    <Chip
                      size="small"
                      label={priorityName}
                      color={getPriorityChipColor(priorityName)}
                    />
                  )}

                  {task.rrule && (
                    <Chip
                      size="small"
                      icon={<Loop sx={{ fontSize: 14 }} />}
                      label={task.rrule.replace('FREQ=', '')}
                      sx={{ bgcolor: 'action.hover' }}
                    />
                  )}

                  {/* [FIX] Show Completed chip if in completed list */}
                  {(isSearching || showCompleted) && isCompleted && (
                    <Chip
                      size="small"
                      icon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                      label="Completed"
                      color="success"
                    />
                  )}

                  {isSearching && !isCompleted && (
                    <Chip
                      size="small"
                      label="Pending"
                      color="default"
                      variant="outlined"
                    />
                  )}
                </Stack>

                {task.description && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 0.5 }}
                  >
                    {task.description}
                  </Typography>
                )}

                <Stack direction="row" spacing={2} mt={1.5}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Start
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(task.startDate)}
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      End
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(task.endDate)}
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            </Stack>
          </CardContent>
        </CardActionArea>
      </Card>
    );
  };

  return (
    <Box>
      {/* Header */}
      <Stack direction="row" spacing={2} alignItems="center" mb={3}>
        <Box>
          <Typography variant="h5" fontWeight={700}>
            Scheduled Tasks
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Track assigned and scheduled tasks for this office.
          </Typography>
        </Box>
      </Stack>

      {/* Search */}
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
        <TextField
          value={searchTerm}
          onChange={handleSearchChange}
          placeholder="Search tasks by name, description, or date"
          fullWidth
          size="small"
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
      </Stack>

      {!hasActiveTasks ? (
        <Box
          sx={{
            borderRadius: 2,
            border: '1px dashed',
            borderColor: 'divider',
            p: 4,
            textAlign: 'center',
          }}
        >
          <Typography variant="subtitle1" fontWeight={600}>
            No tasks to show
          </Typography>
          <Typography variant="body2" color="text.secondary">
            There are no tasks for today or upcoming that match your search.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={3}>
          {todayTasks.length > 0 && (
            <Box>
              <Typography
                variant="subtitle2"
                sx={{ mb: 1.5, fontWeight: 600 }}
              >
                Today
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 2,
                }}
              >
                {todayTasks.map(renderTaskCard)}
              </Box>
            </Box>
          )}

          {upcomingTasks.length > 0 && (
            <Box>
              {!isSearching && (
                <Typography
                  variant="subtitle2"
                  sx={{ mb: 1.5, fontWeight: 600 }}
                >
                  Upcoming
                </Typography>
              )}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 2,
                }}
              >
                {upcomingTasks.map(renderTaskCard)}
              </Box>
            </Box>
          )}

        </Stack>
      )}

      {/* Show/Hide Completed section */}
      <Box sx={{ mt: 4, pt: 2, borderTop: 1, borderColor: 'divider' }}>
        <Stack
          direction="row"
          alignItems="center"
          spacing={0.5}
          sx={{
            mb: 1.5,
            cursor: 'pointer',
            userSelect: 'none',
            '&:hover': { opacity: 0.7 },
          }}
          onClick={() => setShowCompleted(!showCompleted)}
        >
          <ArrowDropDownIcon fontSize="small" />
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {showCompleted ? 'Hide' : 'Show'} Completed
          </Typography>
        </Stack>

        {/* Filter By option - only visible when completed tasks are shown */}
        {showCompleted && completedTasks.length > 0 && (
          <Box sx={{ ml: 3, mb: 2 }}>
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.75}
              sx={{
                cursor: 'pointer',
                userSelect: 'none',
                '&:hover': { opacity: 0.7 },
              }}
              onClick={() => setShowFilterMenu(!showFilterMenu)}
            >
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Filter By:
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 500,
                  color: 'primary.main',
                }}
              >
                {completedFilter === 'all' && 'All'}
                {completedFilter === 'today' && 'Today'}
                {completedFilter === 'byDate' && 'Latest First'}
              </Typography>
            </Stack>

            {showFilterMenu && (
              <Box
                sx={{
                  mt: 0.75,
                  mb: 1.5,
                  bgcolor: 'background.paper',
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  overflow: 'hidden',
                }}
              >
                <Box
                  onClick={() => {
                    setCompletedFilter('all');
                    setShowFilterMenu(false);
                  }}
                  sx={{
                    p: 1,
                    cursor: 'pointer',
                    bgcolor: completedFilter === 'all' ? 'action.selected' : 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                    borderBottom: 1,
                    borderColor: 'divider',
                  }}
                >
                  <Typography variant="body2">All Completed</Typography>
                </Box>
                <Box
                  onClick={() => {
                    setCompletedFilter('today');
                    setShowFilterMenu(false);
                  }}
                  sx={{
                    p: 1,
                    cursor: 'pointer',
                    bgcolor: completedFilter === 'today' ? 'action.selected' : 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Typography variant="body2">Today Only</Typography>
                </Box>

                <Box
                  onClick={() => {
                    setCompletedFilter('byDate');
                    setShowFilterMenu(false);
                  }}
                  sx={{
                    p: 1,
                    cursor: 'pointer',
                    bgcolor: completedFilter === 'byDate' ? 'action.selected' : 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                    borderTop: 1,
                    borderColor: 'divider',
                  }}
                >
                  <Typography variant="body2">Sort by Date</Typography>
                </Box>
              </Box>
            )}
          </Box>
        )}
      </Box>

      {showCompleted && completedTasks.length > 0 && (
        <Box>
          <Typography
            variant="subtitle2"
            sx={{ mb: 1.5, fontWeight: 600 }}
          >
            Completed
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: 2,
            }}
          >
            {completedTasks
              .filter(task => {
                if (completedFilter === 'today') {
                  const taskDate = new Date(task.startDate).toDateString();
                  const todayDate = new Date().toDateString();
                  return taskDate === todayDate;
                }
                return true;
              })
              .sort((a, b) => {
                if (completedFilter === 'byDate') {
                  const aLastMove = a.stockMovements && a.stockMovements.length > 0
                    ? Math.max(...a.stockMovements.map(m => new Date(m.createdAt).getTime()))
                    : 0;
                  const bLastMove = b.stockMovements && b.stockMovements.length > 0
                    ? Math.max(...b.stockMovements.map(m => new Date(m.createdAt).getTime()))
                    : 0;
                  return bLastMove - aLastMove;
                }
                return 0;
              })
              .map(renderTaskCard)}
          </Box>
        </Box>
      )}
    </Box>
  );
};