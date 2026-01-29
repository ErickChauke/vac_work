import React, { useMemo, useCallback, useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Stack,
  Chip,
  Alert,
  CardActionArea,
  TextField,
  InputAdornment,
} from '@mui/material';

import {
  Assignment as AssignmentIcon,
  LocalShipping as LocalShippingIcon,
  Inventory2 as InventoryIcon,
  Replay as ReplayIcon,
  CheckCircle as CheckCircleIcon,
  Search as SearchIcon,
  Loop as LoopIcon,
  ArrowDropDown as ArrowDropDownIcon,
  FactCheck as FactCheckIcon,
} from '@mui/icons-material';

import { useNavigate } from 'react-router-dom';

import type { Task, TaskPriorityName } from '../../utils/types';
import {
  parseSearchDate,
  doesTaskMatchDate,
  isTaskScheduledForToday,
  formatDate,
  isTaskCompleted // Using shared helper
} from '../../utils/taskHelpers';

interface TasksViewProps {
  events: Task[];
  onOpenTask: (task: Task) => void;
}

const getPriorityChipColor = (
  priority?: TaskPriorityName,
): 'default' | 'success' | 'error' => {
  if (priority === 'URGENT') return 'error';
  if (priority === 'NORMAL') return 'success';
  return 'default';
};

export const TasksView: React.FC<TasksViewProps> = ({
  events,
  onOpenTask,
}) => {
  const navigate = useNavigate();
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

  // [FIX] Removed navigation logic interception. 
  // We now delegate ALL routing decisions for existing tasks to the parent (PackerPortal).
  const handleOpen = useCallback(
    (task: Task) => () => {
      onOpenTask(task);
    },
    [onOpenTask],
  );

  const { todayTasks, upcomingTasks, completedTasks } = useMemo<{
    todayTasks: Task[];
    upcomingTasks: Task[];
    completedTasks: Task[];
  }>(() => {
    let baseList = events.filter(task => {
      // --- search filter ---
      const q = searchTerm.trim().toLowerCase();
      if (q) {
        const searchDate = parseSearchDate(searchTerm);
        if (searchDate) {
          return doesTaskMatchDate(task, searchDate);
        }

        const taskName = task.name ?? '';
        const taskDesc = task.description ?? '';
        const matchesSearch =
          taskName.toLowerCase().includes(q) ||
          taskDesc.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      return true;
    });

    baseList = baseList.sort((a, b) => {
      const priorityA = a.priority?.name ?? 'NORMAL';
      const priorityB = b.priority?.name ?? 'NORMAL';

      if (priorityA === 'URGENT' && priorityB !== 'URGENT') return -1;
      if (priorityB === 'URGENT' && priorityA !== 'URGENT') return 1;

      const aTime = a.startDate
        ? new Date(a.startDate).getTime()
        : 0;
      const bTime = b.startDate
        ? new Date(b.startDate).getTime()
        : 0;

      return aTime - bTime;
    });

    const todayTasks: Task[] = [];
    const upcomingTasks: Task[] = [];
    const completedTasks: Task[] = [];

    baseList.forEach(task => {
      // [FIX] Use shared completion logic
      if (isTaskCompleted(task)) {
        completedTasks.push(task);
        return;
      }

      if (isTaskScheduledForToday(task)) {
        todayTasks.push(task);
        return;
      }

      upcomingTasks.push(task);
    });

    return { todayTasks, upcomingTasks, completedTasks };
  }, [events, searchTerm]);

  const totalCount = todayTasks.length + upcomingTasks.length + (showCompleted ? completedTasks.length : 0);
  const hasActiveTasks = (todayTasks.length + upcomingTasks.length) > 0;
  const isSearching = searchTerm.trim() !== '';

  const renderTaskCard = (task: Task, section: 'today' | 'upcoming') => {
    const taskName = task.name ?? 'Untitled Task';
    const isDelivery = task.type?.name === 'DELIVERY';
    const priorityName: TaskPriorityName = task.priority?.name ?? 'NORMAL';
    const whenLabel =
      section === 'today' ? 'Today' : formatDate(task.startDate);

    // Helper to determine if we should show "Completed" chip
    const isTaskDone = completedTasks.includes(task);

    return (
      <Card
        key={task.id}
        variant="outlined"
        sx={{
          borderRadius: 3,
          boxShadow: 'none',
          borderColor:
            priorityName === 'URGENT' ? 'error.light' : 'divider',
        }}
      >
        <CardActionArea onClick={handleOpen(task)}>
          <CardContent>
            <Stack direction="row" spacing={2}>
              {/* left icon */}
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'primary.light',
                  flexShrink: 0,
                }}
              >
                {isDelivery ? (
                  <LocalShippingIcon fontSize="small" color="primary" />
                ) : (
                  <AssignmentIcon fontSize="small" color="primary" />
                )}
              </Box>

              <Box flex={1}>
                {/* title + date */}
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="flex-start"
                  spacing={1}
                >
                  <Typography
                    variant="subtitle1"
                    fontWeight={600}
                  >
                    {taskName}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                  >
                    {whenLabel}
                  </Typography>
                </Stack>

                {/* chips row */}
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  flexWrap="wrap"
                  rowGap={1}
                  sx={{ mt: 0.75 }}
                >
                  {isDelivery && (
                    <Chip
                      size="small"
                      icon={
                        <LocalShippingIcon sx={{ fontSize: 16 }} />
                      }
                      label="Delivery"
                      color="info"
                      variant="outlined"
                    />
                  )}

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
                      icon={<LoopIcon sx={{ fontSize: 14 }} />}
                      label={task.rrule.replace('FREQ=', '')}
                      sx={{ bgcolor: 'action.hover' }}
                    />
                  )}

                  {/* Show Completed Chip based on calculation */}
                  {(isSearching || showCompleted) && isTaskDone && (
                    <Chip
                      size="small"
                      icon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                      label="Completed"
                      color="success"
                    />
                  )}

                  {isSearching && !isTaskDone && (
                    <Chip
                      size="small"
                      label="Pending"
                      color="default"
                      variant="outlined"
                    />
                  )}
                </Stack>

                {/* description */}
                {task.description && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 0.75 }}
                  >
                    {task.description}
                  </Typography>
                )}
              </Box>
            </Stack>
          </CardContent>
        </CardActionArea>
      </Card>
    );
  };

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        pb: { xs: 6, md: 0 },
      }}
    >
      {/* header */}
      <Box>
        <Typography variant="h5" fontWeight={700}>
          Your Tasks{hasActiveTasks ? ` (${totalCount})` : ''}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Tasks assigned to this office
        </Typography>
      </Box>

      {/* quick actions */}
      <Box>
        <Typography
          variant="overline"
          sx={{
            display: 'block',
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: 'text.secondary',
            mb: 1,
          }}
        >
          QUICK ACTIONS
        </Typography>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: 'repeat(4, minmax(0, 1fr))',
              md: 'repeat(4, minmax(0, 1fr))',
            },
            gap: 2,
          }}
        >
          {/* Log Delivery */}
          <Card
            variant="outlined"
            sx={{ borderRadius: 3, boxShadow: 'none' }}
          >
            <CardActionArea
              onClick={() => navigate('/log-delivery')} 
            >
              <Box
                sx={{
                  p: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    bgcolor: 'background.paper',
                    border: 1,
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LocalShippingIcon fontSize="small" color="action" />
                </Box>
                <Typography
                  variant="subtitle2"
                  fontWeight={600}
                  sx={{ textAlign: 'center' }}>
                  Log Delivery
                </Typography>

              </Box>
            </CardActionArea>
          </Card>

          {/* Use Items */}
          <Card
            variant="outlined"
            sx={{ borderRadius: 3, boxShadow: 'none' }}
          >
            <CardActionArea
              onClick={() => navigate('/inventory/use')}
            >
              <Box
                sx={{
                  p: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    bgcolor: 'background.paper',
                    border: 1,
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <InventoryIcon fontSize="small" color="action" />
                </Box>
                <Typography
                  variant="subtitle2"
                  fontWeight={600}
                  sx={{ textAlign: 'center' }}>
                  Use Items
                </Typography>

              </Box>
            </CardActionArea>
          </Card>

          {/* Return Items */}
          <Card
            variant="outlined"
            sx={{ borderRadius: 3, boxShadow: 'none' }}
          >
            <CardActionArea
              onClick={() => navigate('/inventory/return')}
            >
              <Box
                sx={{
                  p: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    bgcolor: 'background.paper',
                    border: 1,
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ReplayIcon fontSize="small" color="action" />
                </Box>
                <Typography
                  variant="subtitle2"
                  fontWeight={600}
                  sx={{ textAlign: 'center' }}>
                  Return Items
                </Typography>
              </Box>
            </CardActionArea>
          </Card>

          {/* Stock Take */}
          <Card
            variant="outlined"
            sx={{ borderRadius: 3, boxShadow: 'none' }}
          >
            <CardActionArea
              onClick={() => navigate('/inventory/stock-take')}
            >
              <Box
                sx={{
                  p: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    bgcolor: 'background.paper',
                    border: 1,
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FactCheckIcon fontSize="small" color="action" />
                </Box>
                <Typography
                  variant="subtitle2"
                  fontWeight={600}
                  sx={{ textAlign: 'center' }}>
                  Stock Take
                </Typography>
              </Box>
            </CardActionArea>
          </Card>
        </Box>
      </Box>

      {/* search bar and toggle */}
      <Stack direction="row" spacing={2} alignItems="center">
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

      {/* tasks list */}
      {!hasActiveTasks ? (
        <Alert
          severity="success"
          icon={<CheckCircleIcon fontSize="inherit" />}
        >
          {searchTerm.trim()
            ? 'No tasks match your search.'
            : 'All caught up. There are no pending tasks.'}
        </Alert>
      ) : (
        <>
          {todayTasks.length > 0 && (
            <Box>
              <Typography
                variant="subtitle2"
                sx={{ mb: 1.5, fontWeight: 600 }}
              >
                Today
              </Typography>
              <Stack spacing={2}>
                {todayTasks.map(task =>
                  renderTaskCard(task, 'today'),
                )}
              </Stack>
            </Box>
          )}

          {upcomingTasks.length > 0 && (
            <Box>
              {!isSearching && (
                <Typography
                  variant="subtitle2"
                  sx={{ mb: 1.5, fontWeight: 600 }}
                >
                  Upcomings
                </Typography>
              )}
              <Stack spacing={2}>
                {upcomingTasks.map(task =>
                  renderTaskCard(task, 'upcoming'),
                )}
              </Stack>
            </Box>
          )}
        </>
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
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 600 }}
          >
            {showCompleted ? "Hide" : "Show"} Completed
          </Typography>
        </Stack>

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
                  return isTaskScheduledForToday(task);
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
              .map(task => renderTaskCard(task, 'today'))}
          </Box>
        </Box>
      )}
    </Box>
  );
};