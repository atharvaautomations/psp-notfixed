'use client';

import { Header, PageContainer } from '@/components/global';
import { WeighingTabs } from './components/WeighingTabs';

export default function WeighingPage() {
  return (
    <PageContainer>
      <Header
        title="Execution"
        description="Create, schedule and start production executions"
        icon="🔄"
      />

      <div className="mt-8">
        <WeighingTabs />
      </div>
    </PageContainer>
  );
}
