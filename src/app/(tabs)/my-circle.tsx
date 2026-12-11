import { useFocusEffect, useNavigation } from 'expo-router';
import { fetchFresh, peek } from '@/lib/appData';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { TabScreen } from '@/components/TabScreen';
import { circleTabTitle, CircleSummary } from '@/lib/engagement';
import { colors } from '@/theme';
import { CircleDetail, InviteFab } from '../circle/[id]';
import { CirclesHome } from '../circle/index';

/** My Circle tab: straight into her circle, or her circles and the ways to start or join one. */
export default function MyCircleTab() {
  const navigation = useNavigation();
  const [list, setList] = useState<CircleSummary[] | null>(() => peek('circles') ?? null);
  const [invite, setInvite] = useState(false);
  // The + floats bottom right above the menu; it opens the invite pop-up inside the circle.
  const [inviteOpen, setInviteOpen] = useState(false);
  const [hasRoom, setHasRoom] = useState(false);

  const load = useCallback(() => {
    fetchFresh('circles')
      .then(setList)
      .catch(() => setList((cur) => cur ?? []));
  }, []);

  useFocusEffect(load);

  const title = circleTabTitle(list);
  useLayoutEffect(() => {
    if (list) navigation.setOptions({ title });
  }, [navigation, title, list]);

  const only = list?.length === 1 ? list[0] : null;

  return (
    <TabScreen
      title={title}
      subtitle={only ? 'Your circle' : 'Friends who keep each other going'}
      onRefresh={load}
      refreshing={false}
      floating={
        only && hasRoom ? (
          <View style={{ alignSelf: 'flex-end' }}>
            <InviteFab onPress={() => setInviteOpen(true)} />
          </View>
        ) : undefined
      }
    >
      {list === null ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : only ? (
        <CircleDetail
          key={only.id}
          id={only.id}
          invite={invite}
          inviteOpen={inviteOpen || invite}
          onInviteOpenChange={(open) => {
            setInviteOpen(open);
            if (!open) setInvite(false);
          }}
          onHasRoom={setHasRoom}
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
