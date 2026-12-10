import { ProgramsPanel } from '@/components/ProgramsPanel';
import { TabScreen } from '@/components/TabScreen';

/** Challenges: the ready-made programs, named by how long they run. */
export default function ProgramsTab() {
  return (
    <TabScreen title="Challenges" subtitle="Pick a challenge, tailored to you">
      <ProgramsPanel />
    </TabScreen>
  );
}
