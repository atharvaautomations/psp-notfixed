'use client';

import { Users, ChevronRight, Settings } from 'lucide-react';
import { useState } from 'react';
import Link from 'next/link';

import { Header, PageContainer, Card, CardContent } from '@/components/global';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/use-toast';

import { useAuth } from '@/contexts/auth-context';
import SystemStatusCard from '@/components/settings/SystemStatusCard';
import { useSystemSettings, useUpdateSystemSetting } from '@/hooks/useSystemConfig';

export default function SettingsPage() {
  const { user } = useAuth();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = user?.role === 'ADMIN';
  const canManageSettings = isSuperAdmin || isAdmin;

  const { data: settings = [], isLoading: settingsLoading } =
    useSystemSettings(canManageSettings);
  const updateSetting = useUpdateSystemSetting();

  const retestLimitSetting = settings.find((s) => s.key === 'QC_RETEST_LIMIT');
  const [retestLimitValue, setRetestLimitValue] = useState(
    retestLimitSetting?.value ?? '1'
  );
  const [savingRetestLimit, setSavingRetestLimit] = useState(false);

  const handleSaveRetestLimit = async () => {
    const numValue = parseInt(retestLimitValue, 10);
    if (isNaN(numValue) || numValue < 1) {
      toast({
        title: 'Invalid value',
        description: 'Retest limit must be a positive integer.',
        variant: 'destructive',
      });
      return;
    }

    setSavingRetestLimit(true);
    try {
      await updateSetting.mutateAsync({
        key: 'QC_RETEST_LIMIT',
        data: { value: String(numValue) },
      });
      toast({
        title: 'Retest limit updated',
        description: `Maximum retest attempts set to ${numValue}.`,
      });
    } catch (err) {
      toast({
        title: 'Failed to update retest limit',
        description: 'Something went wrong.',
        variant: 'destructive',
      });
    } finally {
      setSavingRetestLimit(false);
    }
  };

  return (
    <PageContainer>
      <Header
        title="Settings"
        description="System status and application settings"
        icon="⚙️"
      />

      <div className="space-y-6">
        {/* Available to every user */}
        <SystemStatusCard />

        {/* User Management: Super Admin + Admin */}
        {(isSuperAdmin || isAdmin) && (
          <Link href="/settings/users" className="block">
            <Card className="cursor-pointer transition hover:border-blue-200 hover:shadow-md">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-50">
                      <Users className="h-6 w-6 text-blue-600" />
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        User Management
                      </h3>

                      <p className="mt-1 text-sm text-gray-600">
                        Create users, manage roles, and activate or deactivate
                        user accounts
                      </p>
                    </div>
                  </div>

                  <ChevronRight className="h-5 w-5 text-gray-400" />
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {/* Retest limit: Super Admin + Admin */}
        {canManageSettings && (
            <Card className="border border-gray-200 p-6 bg-white shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50">
                    <Settings className="h-5 w-5 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">
                      Retest limit
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      Maximum number of retest attempts allowed per batch.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label className="text-gray-900 font-medium">
                    Max Retest Attempts
                  </Label>
                  <div className="mt-2 flex items-center gap-3">
                    <Input
                      type="number"
                      min="1"
                      value={retestLimitValue}
                      onChange={(e) => setRetestLimitValue(e.target.value)}
                      className="w-24 bg-white border-gray-200"
                      disabled={savingRetestLimit || settingsLoading}
                    />
                    <span className="text-sm text-gray-500">
                      Current: {retestLimitSetting?.value ?? '1'}
                    </span>
                  </div>
                </div>

                <Button
                  onClick={handleSaveRetestLimit}
                  disabled={savingRetestLimit || settingsLoading}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-medium px-6 py-2 shadow-sm gap-2"
                >
                  {savingRetestLimit ? (
                    <span>Saving...</span>
                  ) : (
                    <>
                      <Settings className="h-4 w-4" />
                      <span>Save Retest Limit</span>
                    </>
                  )}
                </Button>

                {retestLimitSetting && (
                  <p className="text-xs text-gray-400 mt-2">
                    Stored as system setting: QC_RETEST_LIMIT
                  </p>
                )}
              </div>
            </Card>
        )}
      </div>
    </PageContainer>
  );
}
