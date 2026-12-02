'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Hash,
  Info,
  Layers,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';

import { Header, PageContainer } from '@/components/global';
import { KpiCard } from '@/components/ui/kpi-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import {
  notificationApi,
  type Notification,
  type NotificationFilters,
  type NotificationFilterOptions,
  type NotificationStats,
} from './services/notification.api';

type ReadTab = 'all' | 'unread' | 'read';

const DEFAULT_FILTERS: NotificationFilters = {
  isRead: undefined,
  type: '',
  module: '',
  severity: '',
  search: '',
  fromDate: '',
  toDate: '',
  sort: 'desc',
  page: 1,
  limit: 20,
};

const TYPE_LABELS: Record<string, string> = {
  QC_INSPECTION_COMPLETED: 'QC Inspection Completed',
  QC_INSPECTION_FAILED: 'QC Inspection Failed',
  QC_RETEST_COMPLETED: 'QC Retest Completed',
  PRODUCTION_EXECUTION_COMPLETED: 'Production Execution Completed',
  REQUISITION_CREATED: 'Requisition Created',
  REQUISITION_APPROVED: 'Requisition Approved',
  REQUISITION_REJECTED: 'Requisition Rejected',
  INWARD_ENTRY_CREATED: 'Inward Entry Created',
  OUTWARD_ENTRY_CREATED: 'Outward Entry Created',
  SYSTEM_ALERT: 'System Alert',
  INFO: 'Information',
};

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

function toTitleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function formatTypeLabel(type: string): string {
  if (TYPE_LABELS[type]) return TYPE_LABELS[type];

  return type
    .split('_')
    .map((word) => toTitleCase(word))
    .join(' ');
}

function hashCode(value: string): number {
  let hash = 0;

  for (let i = 0; i < value.length; i++) {
    hash = value.charCodeAt(i) + ((hash << 5) - hash);
  }

  return Math.abs(hash);
}

function typeChipColors(type: string): { bg: string; text: string; border: string } {
  const hue = hashCode(type) % 360;
  const saturation = 65;

  return {
    bg: `hsl(${hue}, ${saturation}%, 95%)`,
    text: `hsl(${hue}, ${saturation}%, 32%)`,
    border: `hsl(${hue}, ${saturation}%, 85%)`,
  };
}

interface SeverityStyle {
  label: string;
  chip: string;
  iconWrap: string;
  accent: string;
  icon: typeof Info;
}

function severityStyle(severity?: string | null): SeverityStyle {
  switch ((severity || 'INFO').toUpperCase()) {
    case 'CRITICAL':
      return {
        label: 'Critical',
        chip: 'bg-red-100 text-red-800 border-red-200',
        iconWrap: 'bg-red-50 text-red-600 ring-red-100',
        accent: 'bg-red-500',
        icon: ShieldAlert,
      };
    case 'ERROR':
      return {
        label: 'Error',
        chip: 'bg-red-50 text-red-700 border-red-200',
        iconWrap: 'bg-red-50 text-red-600 ring-red-100',
        accent: 'bg-red-400',
        icon: AlertOctagon,
      };
    case 'WARNING':
      return {
        label: 'Warning',
        chip: 'bg-amber-50 text-amber-700 border-amber-200',
        iconWrap: 'bg-amber-50 text-amber-600 ring-amber-100',
        accent: 'bg-amber-400',
        icon: AlertTriangle,
      };
    default:
      return {
        label: 'Info',
        chip: 'bg-blue-50 text-blue-700 border-blue-200',
        iconWrap: 'bg-blue-50 text-blue-600 ring-blue-100',
        accent: 'bg-blue-400',
        icon: Info,
      };
  }
}

function relativeTime(value: string): string {
  const date = new Date(value);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(undefined, {
    numeric: 'auto',
  });

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ];

  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }

  return formatter.format(diffSeconds, 'second');
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';

  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function dayKey(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(value: string): string {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (dayKey(date.toISOString()) === dayKey(today.toISOString())) return 'Today';
  if (dayKey(date.toISOString()) === dayKey(yesterday.toISOString())) {
    return 'Yesterday';
  }

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

function pageNumbers(current: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | 'gap'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('gap');
  for (let page = start; page <= end; page++) pages.push(page);
  if (end < totalPages - 1) pages.push('gap');
  pages.push(totalPages);

  return pages;
}

function PaginationBar({
  page,
  limit,
  total,
  totalPages,
  onChange,
}: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-gray-600">
        Showing <span className="font-semibold text-gray-900">{from}</span>–
        <span className="font-semibold text-gray-900">{to}</span> of{' '}
        <span className="font-semibold text-gray-900">{total}</span> notifications
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Previous</span>
        </Button>

        {pageNumbers(page, totalPages).map((item, index) =>
          item === 'gap' ? (
            <span key={`gap-${index}`} className="px-1 text-sm text-gray-400">
              …
            </span>
          ) : (
            <Button
              key={item}
              size="sm"
              variant={item === page ? 'default' : 'outline'}
              className="min-w-9"
              onClick={() => onChange(item)}
            >
              {item}
            </Button>
          )
        )}

        <Button
          size="sm"
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function NotificationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState<NotificationFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Notification | null>(null);

  const readTab: ReadTab =
    filters.isRead === false ? 'unread' : filters.isRead === true ? 'read' : 'all';

  /* ------------------------------ queries ----------------------------- */

  const {
    data: response,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications', filters],
    queryFn: async () => (await notificationApi.getAll(filters)).data,
    placeholderData: (previous) => previous,
  });

  const { data: stats } = useQuery<NotificationStats>({
    queryKey: ['notification-stats'],
    queryFn: async () => (await notificationApi.getStats()).data,
    refetchInterval: 60000,
  });

  const { data: filterOptions } = useQuery<NotificationFilterOptions>({
    queryKey: ['notification-filter-options'],
    queryFn: async () => (await notificationApi.getFilterOptions()).data,
  });

  /* ----------------------------- mutations ---------------------------- */

  const refreshAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
    queryClient.invalidateQueries({ queryKey: ['notification-count'] });
    queryClient.invalidateQueries({ queryKey: ['notification-filter-options'] });
  }, [queryClient]);

  const markAsRead = useMutation({
    mutationFn: (id: number) => notificationApi.markAsRead(id),
    onSuccess: refreshAll,
    onError: () =>
      toast({ title: 'Failed to mark as read', variant: 'destructive' }),
  });

  const markAsUnread = useMutation({
    mutationFn: (id: number) => notificationApi.markAsUnread(id),
    onSuccess: refreshAll,
    onError: () =>
      toast({ title: 'Failed to mark as unread', variant: 'destructive' }),
  });

  const markAllAsRead = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: (result) => {
      refreshAll();
      toast({
        title: 'All caught up',
        description: `${result.data?.count ?? 0} notification(s) marked as read`,
      });
    },
    onError: () =>
      toast({ title: 'Failed to mark all as read', variant: 'destructive' }),
  });

  const removeOne = useMutation({
    mutationFn: (id: number) => notificationApi.remove(id),
    onSuccess: () => {
      refreshAll();
      setSelected(null);
      toast({ title: 'Notification dismissed' });
    },
    onError: () =>
      toast({ title: 'Failed to dismiss notification', variant: 'destructive' }),
  });

  const removeRead = useMutation({
    mutationFn: () => notificationApi.removeRead(),
    onSuccess: (result) => {
      refreshAll();
      toast({
        title: 'Read notifications cleared',
        description: `${result.data?.count ?? 0} notification(s) removed`,
      });
    },
    onError: () =>
      toast({ title: 'Failed to clear notifications', variant: 'destructive' }),
  });

  /* ----------------------------- behaviour ---------------------------- */

  const updateFilter = useCallback(
    (key: keyof NotificationFilters, value: NotificationFilters[keyof NotificationFilters]) => {
      setFilters((previous) => ({
        ...previous,
        [key]: value,
        ...(key === 'page' ? {} : { page: 1 }),
      }));
    },
    []
  );

  // Debounced search so typing does not fire a request per keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((previous) =>
        previous.search === searchInput
          ? previous
          : { ...previous, search: searchInput, page: 1 }
      );
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setFilters(DEFAULT_FILTERS);
  }, []);

  const setReadTab = useCallback((tab: ReadTab) => {
    setFilters((previous) => ({
      ...previous,
      isRead: tab === 'unread' ? false : tab === 'read' ? true : undefined,
      page: 1,
    }));
  }, []);

  const handleDismiss = useCallback(
    (notification: Notification) => {
      if (window.confirm(`Dismiss "${notification.title}"? This cannot be undone.`)) {
        removeOne.mutate(notification.id);
      }
    },
    [removeOne]
  );

  const handleClearRead = useCallback(() => {
    if (window.confirm('Delete all read notifications? This cannot be undone.')) {
      removeRead.mutate();
    }
  }, [removeRead]);

  const handleOpen = useCallback(
    (notification: Notification) => {
      setSelected(notification);

      if (!notification.isRead) {
        markAsRead.mutate(notification.id);
      }
    },
    [markAsRead]
  );

  const openTarget = useCallback(
    (notification: Notification) => {
      if (!notification.navigationRoute) return;

      setSelected(null);
      router.push(notification.navigationRoute);
    },
    [router]
  );

  const notifications = response?.notifications ?? [];
  const total = response?.total ?? 0;
  const totalPages = response?.totalPages ?? 0;
  const currentPage = response?.page ?? 1;
  const pageLimit = response?.limit ?? filters.limit ?? 20;

  const grouped = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: Notification[] }> = [];

    for (const notification of notifications) {
      const key = dayKey(notification.createdAt);
      let group = groups.find((entry) => entry.key === key);

      if (!group) {
        group = { key, label: dayLabel(notification.createdAt), items: [] };
        groups.push(group);
      }

      group.items.push(notification);
    }

    return groups;
  }, [notifications]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.module) count++;
    if (filters.type) count++;
    if (filters.severity) count++;
    if (filters.fromDate) count++;
    if (filters.toDate) count++;
    if (filters.sort && filters.sort !== 'desc') count++;
    if (filters.search) count++;
    return count;
  }, [filters]);

  const uniqueModules = filterOptions?.modules ?? [];
  const uniqueTypes = filterOptions?.types ?? [];
  const uniqueSeverities = filterOptions?.severities ?? [];

  const unreadTotal = stats?.unread ?? 0;
  const hasActiveSelection = activeFilterCount > 0;

  /* ------------------------------- render ----------------------------- */

  const readTabs: Array<{ value: ReadTab; label: string; count?: number }> = [
    { value: 'all', label: 'All', count: stats?.total },
    { value: 'unread', label: 'Unread', count: stats?.unread },
    { value: 'read', label: 'Read', count: stats?.read },
  ];

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <Header
          title="Notifications"
          description="Track every system event, review details and keep your inbox tidy."
          icon={<Bell className="h-8 w-8 text-blue-600" />}
        />
        <div className="flex items-center gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetch();
              queryClient.invalidateQueries({ queryKey: ['notification-stats'] });
              toast({ title: 'Notifications refreshed' });
            }}
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            className="bg-blue-600 text-white hover:bg-blue-700"
            disabled={unreadTotal === 0 || markAllAsRead.isPending}
            onClick={() => markAllAsRead.mutate()}
          >
            {markAllAsRead.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCheck className="h-4 w-4" />
            )}
            Mark all read
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Notifications"
          value={stats?.total ?? 0}
          gradient="blue"
          icon={<Layers className="h-7 w-7" />}
        />
        <KpiCard
          title="Unread"
          value={stats?.unread ?? 0}
          gradient="cyan"
          icon={<BellRing className="h-7 w-7" />}
        />
        <KpiCard
          title="Received Today"
          value={stats?.today ?? 0}
          gradient="green"
          icon={<CalendarDays className="h-7 w-7" />}
        />
        <KpiCard
          title="Needs Attention"
          value={stats?.critical ?? 0}
          gradient="red"
          icon={<ShieldAlert className="h-7 w-7" />}
        />
      </div>

      {/* Toolbar + list */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                type="search"
                placeholder="Search title, message, module or reference…"
                className="pl-9"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>

            <div className="flex rounded-lg border border-gray-200 bg-gray-50 p-1">
              {readTabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setReadTab(tab.value)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    readTab === tab.value
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.label}
                  {typeof tab.count === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        readTab === tab.value
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <Button
              variant={showFilters ? 'default' : 'outline'}
              size="sm"
              className={showFilters ? 'bg-blue-600 text-white hover:bg-blue-700' : ''}
              onClick={() => setShowFilters((previous) => !previous)}
            >
              <Filter className="h-4 w-4" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-white/25 px-1.5 text-[10px] font-semibold">
                  {activeFilterCount}
                </span>
              )}
            </Button>

            {hasActiveSelection && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw className="h-4 w-4" />
                Reset
              </Button>
            )}
          </div>

          {showFilters && (
            <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Module
                  </label>
                  <Select
                    value={filters.module || 'all'}
                    onValueChange={(value) =>
                      updateFilter('module', value === 'all' ? '' : value)
                    }
                  >
                    <SelectTrigger className="h-9 bg-white">
                      <SelectValue placeholder="All modules" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All modules</SelectItem>
                      {uniqueModules.map((module) => (
                        <SelectItem key={module} value={module}>
                          {formatTypeLabel(module)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Type
                  </label>
                  <Select
                    value={filters.type || 'all'}
                    onValueChange={(value) =>
                      updateFilter('type', value === 'all' ? '' : value)
                    }
                  >
                    <SelectTrigger className="h-9 bg-white">
                      <SelectValue placeholder="All types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All types</SelectItem>
                      {uniqueTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {formatTypeLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Severity
                  </label>
                  <Select
                    value={filters.severity || 'all'}
                    onValueChange={(value) =>
                      updateFilter('severity', value === 'all' ? '' : value)
                    }
                  >
                    <SelectTrigger className="h-9 bg-white">
                      <SelectValue placeholder="All severities" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All severities</SelectItem>
                      {uniqueSeverities.map((severity) => (
                        <SelectItem key={severity} value={severity}>
                          {severityStyle(severity).label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Sort
                  </label>
                  <Select
                    value={filters.sort}
                    onValueChange={(value) =>
                      updateFilter('sort', value as 'asc' | 'desc')
                    }
                  >
                    <SelectTrigger className="h-9 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">Newest first</SelectItem>
                      <SelectItem value="asc">Oldest first</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    From date
                  </label>
                  <Input
                    type="date"
                    className="h-9 bg-white"
                    value={filters.fromDate}
                    max={filters.toDate || undefined}
                    onChange={(event) => updateFilter('fromDate', event.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    To date
                  </label>
                  <Input
                    type="date"
                    className="h-9 bg-white"
                    value={filters.toDate}
                    min={filters.fromDate || undefined}
                    onChange={(event) => updateFilter('toDate', event.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Page size
                  </label>
                  <Select
                    value={String(filters.limit)}
                    onValueChange={(value) => updateFilter('limit', Number(value))}
                  >
                    <SelectTrigger className="h-9 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[10, 20, 50, 100].map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size} per page
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end">
                  <Button
                    variant="outline"
                    className="h-9 w-full"
                    onClick={clearFilters}
                    disabled={!hasActiveSelection}
                  >
                    <X className="h-4 w-4" />
                    Clear filters
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Active filter chips */}
          {hasActiveSelection && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {filters.search && (
                <FilterChip
                  label={`Search: ${filters.search}`}
                  onRemove={() => {
                    setSearchInput('');
                    updateFilter('search', '');
                  }}
                />
              )}
              {filters.module && (
                <FilterChip
                  label={`Module: ${formatTypeLabel(filters.module)}`}
                  onRemove={() => updateFilter('module', '')}
                />
              )}
              {filters.type && (
                <FilterChip
                  label={`Type: ${formatTypeLabel(filters.type)}`}
                  onRemove={() => updateFilter('type', '')}
                />
              )}
              {filters.severity && (
                <FilterChip
                  label={`Severity: ${severityStyle(filters.severity).label}`}
                  onRemove={() => updateFilter('severity', '')}
                />
              )}
              {filters.fromDate && (
                <FilterChip
                  label={`From: ${filters.fromDate}`}
                  onRemove={() => updateFilter('fromDate', '')}
                />
              )}
              {filters.toDate && (
                <FilterChip
                  label={`To: ${filters.toDate}`}
                  onRemove={() => updateFilter('toDate', '')}
                />
              )}
            </div>
          )}
        </div>

        {/* Bulk bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50/70 px-5 py-2.5">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            {unreadTotal > 0 ? (
              <>
                <span className="inline-flex h-2 w-2 rounded-full bg-blue-600" />
                <span>
                  <span className="font-semibold text-gray-900">{unreadTotal}</span>{' '}
                  unread
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span>You are all caught up</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={(stats?.read ?? 0) === 0 || removeRead.isPending}
              onClick={handleClearRead}
            >
              {removeRead.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Clear read
            </Button>
          </div>
        </div>

        {/* List */}
        {isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="animate-pulse rounded-xl border border-gray-100 p-4"
              >
                <div className="flex gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 rounded bg-gray-100" />
                    <div className="h-3 w-2/3 rounded bg-gray-100" />
                    <div className="h-3 w-1/4 rounded bg-gray-100" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <AlertOctagon className="mx-auto mb-3 h-10 w-10 text-red-500" />
            <h3 className="text-base font-semibold text-gray-900">
              Could not load notifications
            </h3>
            <p className="mt-1 text-sm text-gray-600">
              Please check your connection and try again.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100">
              <Bell className="h-7 w-7 text-gray-400" />
            </div>
            <h3 className="text-base font-semibold text-gray-900">
              No notifications found
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-gray-600">
              {hasActiveSelection || readTab !== 'all'
                ? 'No notifications match the current filters. Try widening your search.'
                : 'New system events will show up here as soon as they happen.'}
            </p>
            {(hasActiveSelection || readTab !== 'all') && (
              <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                <RotateCcw className="h-4 w-4" />
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <div className={`divide-y divide-gray-100 ${isFetching ? 'opacity-60' : ''}`}>
            {grouped.map((group) => (
              <section key={group.key}>
                <div className="sticky top-0 z-10 flex items-center gap-2 bg-white/95 px-5 py-2 backdrop-blur">
                  <CalendarDays className="h-3.5 w-3.5 text-gray-400" />
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {group.label}
                  </h2>
                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                    {group.items.length}
                  </span>
                </div>

                <div className="space-y-2 px-4 pb-4">
                  {group.items.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onOpen={handleOpen}
                      onToggleRead={(item) =>
                        item.isRead
                          ? markAsUnread.mutate(item.id)
                          : markAsRead.mutate(item.id)
                      }
                      onDismiss={handleDismiss}
                      onNavigate={openTarget}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {!isLoading && !error && total > 0 && (
          <PaginationBar
            page={currentPage}
            limit={pageLimit}
            total={total}
            totalPages={Math.max(totalPages, 1)}
            onChange={(page) => updateFilter('page', page)}
          />
        )}
      </div>

      {/* Detail dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto bg-white sm:max-w-2xl">
          {selected && (
            <NotificationDetail
              notification={selected}
              onMarkRead={() => markAsRead.mutate(selected.id)}
              onMarkUnread={() => markAsUnread.mutate(selected.id)}
              onDismiss={() => handleDismiss(selected)}
              onNavigate={() => openTarget(selected)}
            />
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                      */
/* ------------------------------------------------------------------ */

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-blue-100"
        aria-label={`Remove filter ${label}`}
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function Chip({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  );
}

function NotificationRow({
  notification,
  onOpen,
  onToggleRead,
  onDismiss,
  onNavigate,
}: {
  notification: Notification;
  onOpen: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  onDismiss: (notification: Notification) => void;
  onNavigate: (notification: Notification) => void;
}) {
  const severity = severityStyle(notification.severity);
  const SeverityIcon = severity.icon;
  const typeColor = typeChipColors(notification.type);
  const unread = !notification.isRead;

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpen(notification)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(notification);
        }
      }}
      className={`group relative flex cursor-pointer gap-3 overflow-hidden rounded-xl border p-4 transition-all ${
        unread
          ? 'border-blue-100 bg-blue-50/40 hover:border-blue-200 hover:shadow-sm'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
      }`}
    >
      {unread && (
        <span className={`absolute left-0 top-0 h-full w-1 ${severity.accent}`} />
      )}

      <div
        className={`mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ring-1 ${severity.iconWrap}`}
      >
        <SeverityIcon className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3
            className={`truncate text-sm ${
              unread ? 'font-semibold text-gray-900' : 'font-medium text-gray-800'
            }`}
          >
            {notification.title}
          </h3>
          <span
            className="flex flex-shrink-0 items-center gap-1 text-[11px] text-gray-500"
            title={formatDateTime(notification.createdAt)}
          >
            <Clock className="h-3 w-3" />
            {relativeTime(notification.createdAt)}
          </span>
        </div>

        <p className="mt-1 line-clamp-2 text-sm text-gray-600">
          {notification.message}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: typeColor.bg,
              color: typeColor.text,
              borderColor: typeColor.border,
            }}
          >
            {formatTypeLabel(notification.type)}
          </span>
          {notification.module && (
            <Chip className="border-gray-200 bg-gray-50 text-gray-600">
              <Layers className="h-3 w-3" />
              {formatTypeLabel(notification.module)}
            </Chip>
          )}
          <Chip className={severity.chip}>{severity.label}</Chip>
          {notification.referenceId && (
            <Chip className="border-gray-200 bg-gray-50 text-gray-600">
              <Hash className="h-3 w-3" />
              {notification.referenceId}
            </Chip>
          )}
          {unread && (
            <Chip className="border-blue-200 bg-blue-600 text-white">New</Chip>
          )}
        </div>
      </div>

      <div className="flex flex-shrink-0 flex-col items-end justify-between gap-2">
        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {notification.navigationRoute && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onNavigate(notification);
              }}
              className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-blue-600"
              title="Open related page"
            >
              <ArrowUpRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleRead(notification);
            }}
            className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-green-600"
            title={unread ? 'Mark as read' : 'Mark as unread'}
          >
            {unread ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Mail className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDismiss(notification);
            }}
            className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
            title="Dismiss"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {notification.user && (
          <span className="flex items-center gap-1 text-[11px] text-gray-400">
            <UserIcon className="h-3 w-3" />
            {notification.user.name}
          </span>
        )}
      </div>
    </article>
  );
}

function MetaRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 text-gray-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
          {label}
        </p>
        <p className="break-words text-sm text-gray-800">{value}</p>
      </div>
    </div>
  );
}

function NotificationDetail({
  notification,
  onMarkRead,
  onMarkUnread,
  onDismiss,
  onNavigate,
}: {
  notification: Notification;
  onMarkRead: () => void;
  onMarkUnread: () => void;
  onDismiss: () => void;
  onNavigate: () => void;
}) {
  const severity = severityStyle(notification.severity);
  const SeverityIcon = severity.icon;

  return (
    <>
      <DialogHeader>
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ring-1 ${severity.iconWrap}`}
          >
            <SeverityIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-lg leading-snug text-gray-900">
              {notification.title}
            </DialogTitle>
            <p className="mt-1 text-xs text-gray-500">
              {formatDateTime(notification.createdAt)} · {relativeTime(notification.createdAt)}
            </p>
          </div>
        </div>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-1.5">
        <Chip className={severity.chip}>{severity.label}</Chip>
        <Chip className="border-gray-200 bg-gray-50 text-gray-700">
          <Tag className="h-3 w-3" />
          {formatTypeLabel(notification.type)}
        </Chip>
        {notification.module && (
          <Chip className="border-gray-200 bg-gray-50 text-gray-700">
            <Layers className="h-3 w-3" />
            {formatTypeLabel(notification.module)}
          </Chip>
        )}
        <Chip
          className={
            notification.isRead
              ? 'border-gray-200 bg-gray-50 text-gray-600'
              : 'border-blue-200 bg-blue-50 text-blue-700'
          }
        >
          {notification.isRead ? 'Read' : 'Unread'}
        </Chip>
      </div>

      <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
        {notification.message}
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetaRow
          icon={<Layers className="h-3.5 w-3.5" />}
          label="Module"
          value={notification.module ? formatTypeLabel(notification.module) : '—'}
        />
        <MetaRow
          icon={<Tag className="h-3.5 w-3.5" />}
          label="Action"
          value={notification.action || '—'}
        />
        <MetaRow
          icon={<Hash className="h-3.5 w-3.5" />}
          label="Reference"
          value={notification.referenceId || '—'}
        />
        <MetaRow
          icon={<UserIcon className="h-3.5 w-3.5" />}
          label="Recipient"
          value={
            notification.user
              ? `${notification.user.name} (@${notification.user.username})`
              : 'All users'
          }
        />
        <MetaRow
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          label="Read at"
          value={formatDateTime(notification.readAt)}
        />
        <MetaRow
          icon={<Clock className="h-3.5 w-3.5" />}
          label="Notification ID"
          value={`#${notification.id}`}
        />
      </div>

      {notification.metadata && (
        <details className="rounded-lg border border-gray-200 bg-white p-3">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-gray-500">
            Metadata
          </summary>
          <pre className="mt-2 max-h-56 overflow-auto rounded bg-gray-50 p-2 text-xs text-gray-700">
            {JSON.stringify(notification.metadata, null, 2)}
          </pre>
        </details>
      )}

      <DialogFooter className="flex-wrap gap-2 border-t border-gray-100 pt-4">
        <Button variant="outline" size="sm" onClick={onDismiss}>
          <Trash2 className="h-4 w-4" />
          Dismiss
        </Button>
        {notification.isRead ? (
          <Button variant="outline" size="sm" onClick={onMarkUnread}>
            <Mail className="h-4 w-4" />
            Mark unread
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={onMarkRead}>
            <CheckCircle2 className="h-4 w-4" />
            Mark read
          </Button>
        )}
        {notification.navigationRoute && (
          <Button
            size="sm"
            className="bg-blue-600 text-white hover:bg-blue-700"
            onClick={onNavigate}
          >
            <ArrowUpRight className="h-4 w-4" />
            Open
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
