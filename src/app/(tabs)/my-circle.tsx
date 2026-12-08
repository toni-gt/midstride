import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { TabScreen } from '@/components/TabScreen';
import { circleTabTitle, CircleSummary, myCircles } from '@/lib/engagement';
import { colors } from '@/theme';
import { CircleDetail } from '../circle/[id]';
import { CirclesHome } from '../circle/index';

/** My Circle tab: straight into her circle, or her circles and the ways to start or join one. */
export default function MyCircleTab() {
  const navigation = useNavigation();
  const [list, setList] = useState<CircleSummary[] | null>(null);
  const [invite, setInvite] = useState(false);

  const load = useCallback(() => {
    myCircles()
      .then(setList)
      .catch(() => setList([]));
  }, []);

  useFocusEffect(load);

  const title = circleTabTitle(list);
  useLayoutEffect(() => {
    if (list) navigation.setOptions({ title });
  }, [navigation, title, list]);

  const only = list?.length === 1 ? list[0] : null;

  return (
    <TabScreen title={title} subtitle={only ? 'Your circle' : 'Friends who keep each other going'} onRefresh={load} refreshing={false}>
      {list === null ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : only ? (
        <CircleDetail
          key={only.id}
          id={only.id}
          invite={invite}
          embedded
          onLeft={() => {
            setInvite(false);
            load();
          }}
        />
      ) : (
        <CirclesHome
          embedded
          onChanged={(_, isNew) => {
            setInvite(!!isNew);
            load();
          }}
        />
      )}
    </TabScreen>
  );
}
