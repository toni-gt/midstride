import { ProgramsPanel } from '@/components/ProgramsPanel';
import { TabScreen } from '@/components/TabScreen';

/** Ready-made programs she can switch her plan to. */
export default function ProgramsTab() {
  return (
    <TabScreen title="Programs" subtitle="Ready-made plans, tailored to you">
      <ProgramsPanel />
    </TabScreen>
  );
}
