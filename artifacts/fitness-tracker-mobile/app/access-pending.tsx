import { useAuth, useClerk } from "@clerk/expo";
import { useQueryClient } from "@tanstack/react-query";
import { getGetCurrentAccountQueryKey, useGetCurrentAccount } from "@workspace/api-client-react";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

export default function AccessPendingScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();
  const { signOut } = useClerk();
  const { userId } = useAuth();
  const access = useGetCurrentAccount({ query: { retry: false, queryKey: getGetCurrentAccountQueryKey() } });
  const isError = access.isError;

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      {access.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      <Text style={[styles.title, { color: colors.foreground }]}>
        {isError ? "Could not check access" : "Access is pending"}
      </Text>
      <Text style={[styles.message, { color: colors.mutedForeground }]}>
        {isError
          ? "Your account access could not be checked. Try again when your connection is available."
          : "An administrator must approve this account before its private tracker data is available."}
      </Text>
      {userId ? (
        <View style={[styles.accountId, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.accountIdLabel, { color: colors.mutedForeground }]}>Share this account ID with your administrator</Text>
          <Text selectable style={[styles.accountIdValue, { color: colors.foreground }]}>{userId}</Text>
        </View>
      ) : null}
      {isError && (
        <Pressable onPress={() => access.refetch()} style={[styles.button, { backgroundColor: colors.primary }]}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      )}
      <Pressable onPress={async () => { queryClient.clear(); await signOut(); }} style={[styles.button, { backgroundColor: colors.muted }]}>
        <Text style={[styles.buttonText, { color: colors.foreground }]}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  title: { fontSize: 25, fontFamily: "Inter_700Bold", textAlign: "center", marginTop: 14 },
  message: { fontSize: 14, lineHeight: 21, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 8, maxWidth: 360 },
  accountId: { width: "100%", maxWidth: 360, borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 18 },
  accountIdLabel: { fontSize: 10, fontFamily: "Inter_700Bold", textTransform: "uppercase", letterSpacing: 0.6 },
  accountIdValue: { fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 8 },
  button: { minHeight: 46, minWidth: 160, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, borderRadius: 12, marginTop: 18 },
  buttonText: { color: "#fff", fontSize: 14, fontFamily: "Inter_700Bold" },
});
