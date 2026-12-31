import * as Linking from 'expo-linking';
import { useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { colors, useAppearance } from '../appearance';
import { SITE, tabUrl, type Tab } from '../site';

const origin = new URL(SITE).origin;
const resume = 'window.getawayResume?.();true;';

/** One tab of the web app. Loads on first visit, then stays alive so scroll position is kept. */
export function WebTab({ tab }: { tab: Tab }) {
  const web = useRef<WebView<object>>(null);
  const loaded = useRef(false);
  const canGoBack = useRef(false);
  const [visited, setVisited] = useState(false);
  const [lightStatus, setLightStatus] = useState(true);
  const focused = useIsFocused();
  const navigation = useNavigation();
  const { dark, setDark } = useAppearance();
  const c = dark ? colors.dark : colors.light;

  useFocusEffect(
    useCallback(() => {
      setVisited(true);
      // Another tab may have signed in or changed a trip since this one was last on screen.
      if (loaded.current) web.current?.injectJavaScript(resume);
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canGoBack.current) return false;
        web.current?.goBack();
        return true;
      });
      return () => back.remove();
    }, []),
  );

  // Tapping the tab you are already on returns to its first page.
  useEffect(
    () =>
      navigation.addListener('tabPress' as never, () => {
        if (navigation.isFocused() && loaded.current)
          web.current?.injectJavaScript(`document.getElementById('miami-${tab}')?.click();true;`);
      }),
    [navigation, tab],
  );

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type !== 'theme') return;
      setDark(!!message.dark);
      setLightStatus(!!message.lightStatus);
    } catch {}
  };

  if (!visited) return <View style={[styles.fill, { backgroundColor: c.background }]} />;

  return (
    <View style={[styles.fill, { backgroundColor: c.background }]}>
      {focused && <StatusBar style={lightStatus ? 'light' : 'dark'} />}
      <WebView<object>
        ref={web}
        source={{ uri: tabUrl(tab) }}
        style={{ backgroundColor: c.background }}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustsScrollIndicatorInsets={false}
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled
        sharedCookiesEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.background }]}>
            <ActivityIndicator color={c.tint} />
          </View>
        )}
        renderError={() => (
          <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.background }]}>
            <Text style={[styles.title, { color: c.text }]}>Can’t reach Getaway Crew</Text>
            <Text style={[styles.body, { color: c.soft }]}>Check your connection, then try again.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => web.current?.reload()}
              style={({ pressed }) => [styles.button, { backgroundColor: c.tint }, pressed && styles.pressed]}>
              <Text style={[styles.buttonText, { color: c.onTint }]}>Try again</Text>
            </Pressable>
          </View>
        )}
        onLoadEnd={() => (loaded.current = true)}
        onNavigationStateChange={(state) => (canGoBack.current = state.canGoBack)}
        onMessage={onMessage}
        // iOS stops the page in the background to save memory; bring it back when that happens.
        onContentProcessDidTerminate={() => web.current?.reload()}
        onShouldStartLoadWithRequest={(request) => {
          if (request.isTopFrame === false || request.url === 'about:blank' || new URL(request.url).origin === origin) return true;
          Linking.openURL(request.url);
          return false;
        }}
        onOpenWindow={(event) => Linking.openURL(event.nativeEvent.targetUrl)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 17, marginTop: 8, textAlign: 'center' },
  button: { marginTop: 20, minHeight: 48, justifyContent: 'center', borderRadius: 24, paddingHorizontal: 24 },
  buttonText: { fontSize: 17, fontWeight: '600' },
  pressed: { transform: [{ scale: 0.97 }] },
});
