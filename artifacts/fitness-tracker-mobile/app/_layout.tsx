import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClerkProvider, ClerkLoaded, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { getGetCurrentAccountQueryKey, setAuthTokenGetter, setBaseUrl, useGetCurrentAccount } from "@workspace/api-client-react";
import * as WebBrowser from "expo-web-browser";
import { type Href, Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useColors } from "@/hooks/useColors";

const domain = process.env.EXPO_PUBLIC_DOMAIN;
if (domain) setBaseUrl(`https://${domain}`);

SplashScreen.preventAutoHideAsync();
WebBrowser.maybeCompleteAuthSession();

const queryClient = new QueryClient();

function AppStack() {
  return (
    <Stack screenOptions={{ headerBackTitle: "Back" }}>
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="access-pending" options={{ headerShown: false }} />
      <Stack.Screen
        name="exercises"
        options={{ title: "Exercise Library", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="programs"
        options={{ title: "Programs", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="gym-equipment"
        options={{ title: "Gym Equipment", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="workout-new"
        options={{
          title: "New Workout",
          headerBackTitle: "Back",
          presentation: "modal",
        }}
      />
      <Stack.Screen
        name="workout/[id]"
        options={{ headerShown: false }}
      />
    </Stack>
  );
}

function AccessGate() {
  const colors = useColors();
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const accessQuery = useGetCurrentAccount({
    query: {
      enabled: isLoaded && Boolean(isSignedIn),
      refetchInterval: 30_000,
      retry: false,
      queryKey: getGetCurrentAccountQueryKey(),
    },
  });
  const routeSegments = segments as string[];
  const onAuthRoute = routeSegments[0] === "(auth)";
  const onPendingRoute = routeSegments[0] === "access-pending";
  const previousUserId = useRef<string | null>(null);

  setAuthTokenGetter(() => getToken());

  useEffect(() => {
    if (previousUserId.current && previousUserId.current !== userId) {
      queryClient.clear();
    }
    previousUserId.current = userId ?? null;
  }, [userId]);

  useEffect(() => {
    if (!isSignedIn || accessQuery.data?.allowed !== false) return;
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== "/api/auth/me",
    });
  }, [accessQuery.data?.allowed, isSignedIn]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      if (!onAuthRoute) router.replace("/sign-in" as Href);
      return;
    }
    if (accessQuery.isLoading) return;
    if (accessQuery.data?.allowed) {
      if (onAuthRoute || onPendingRoute) router.replace("/(tabs)");
    } else if (!onPendingRoute) {
      router.replace("/access-pending" as Href);
    }
  }, [accessQuery.data?.allowed, accessQuery.isLoading, isLoaded, isSignedIn, onAuthRoute, onPendingRoute, router]);

  if (!isLoaded) {
    return <View style={[styles.gate, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary}/></View>;
  }
  const gateActive = (!isSignedIn && !onAuthRoute) ||
    (isSignedIn && accessQuery.data?.allowed !== true && !onPendingRoute);
  return (
    <View style={{ flex: 1 }}>
      <AppStack />
      {gateActive && (
        <View style={[styles.gateCover, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.primary}/>
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ClerkProvider
            publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
            tokenCache={tokenCache}
            proxyUrl={process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined}
          >
            <ClerkLoaded>
              <GestureHandlerRootView>
                <KeyboardProvider>
                  <AccessGate />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </ClerkLoaded>
          </ClerkProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 14 },
  gateCover: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", zIndex: 999 },
});
