import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { AppearanceProvider, colors, useAppearance } from '../appearance';

/** The system tab bar: Liquid Glass on iOS 26 and later, Material on Android. */
function Tabs() {
  const { dark } = useAppearance();
  const c = dark ? colors.dark : colors.light;
  return (
    <NativeTabs
      tintColor={c.tint}
      minimizeBehavior="onScrollDown"
      // iOS draws its own glass. Setting a background there would switch the effect off.
      {...(Platform.OS === 'android' && {
        backgroundColor: c.bar,
        indicatorColor: c.pill,
        iconColor: { default: c.soft, selected: c.tint },
        labelStyle: { default: { color: c.soft }, selected: { color: c.text } },
        tabBarRespectsIMEInsets: false,
      })}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="trips" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'suitcase', selected: 'suitcase.fill' }} md="luggage" />
        <NativeTabs.Trigger.Label>Trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="crew" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />
        <NativeTabs.Trigger.Label>Crew</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

export default function RootLayout() {
  return (
    <AppearanceProvider>
      <Tabs />
    </AppearanceProvider>
  );
}
