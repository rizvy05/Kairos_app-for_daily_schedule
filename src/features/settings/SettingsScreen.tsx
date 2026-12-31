import React from 'react';
import { useRouter } from 'expo-router';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { AppText } from '@/components/AppText';
import { useSettings } from '@/providers/SettingsProvider';
export function SettingsScreen() {
 const router=useRouter(); const {profile}=useSettings();
 return <StackScreen title="Settings" subtitle="Make KAIROS work the way you do" hideBack>
  <Card><AppText variant="heading">{profile.displayName||'Your KAIROS profile'}</AppText><AppText variant="caption" color="secondary">{profile.bio||'Own your moment. Build your rhythm.'}</AppText><ListRow title="Profile" subtitle="Name, photo and daily goals" icon="person-outline" showChevron onPress={()=>router.push('/settings/profile')}/></Card>
  <Card><ListRow title="Appearance Studio" subtitle="Themes, mode, typography and home layout" icon="color-palette-outline" showChevron onPress={()=>router.push('/appearance')}/><ListRow title="Notifications" subtitle="Permissions and reminder preferences" icon="notifications-outline" showChevron onPress={()=>router.push('/settings/notifications')}/><ListRow title="Focus preferences" subtitle="Pomodoro length, breaks, sound and vibration" icon="timer-outline" showChevron onPress={()=>router.push('/settings/focus')}/><ListRow title="Privacy & backup" subtitle="Lock-screen privacy, export, restore and reset" icon="shield-checkmark-outline" showChevron onPress={()=>router.push('/settings/privacy')}/><ListRow title="About KAIROS" subtitle="Version and app information" icon="information-circle-outline" showChevron onPress={()=>router.push('/settings/about')}/></Card>
  <AppText variant="caption" color="secondary" style={{textAlign:'center'}}>Offline-first · Your data stays on this device</AppText>
 </StackScreen>;
}
