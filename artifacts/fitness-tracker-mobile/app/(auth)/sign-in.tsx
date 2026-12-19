import { useSignIn } from "@clerk/expo";
import { type Href, Link, router } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useGoogleSSO } from "@/hooks/useGoogleSSO";

export default function SignInScreen() {
  const colors = useColors();
  const { signIn, errors, fetchStatus } = useSignIn();
  const {
    startGoogleSSO,
    clearGoogleSSOError,
    isLoading: isGoogleLoading,
    error: googleError,
  } = useGoogleSSO();
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [message, setMessage] = useState("");
  const busy = fetchStatus === "fetching";

  const finishSignIn = async () => {
    await signIn.finalize({
      navigate: ({ session, decorateUrl }) => {
        if (session?.currentTask) {
          setMessage("Complete the remaining account verification in Clerk to continue.");
          return;
        }
        router.replace(decorateUrl("/(tabs)") as never);
      },
    });
  };

  const handleSignIn = async () => {
    setMessage("");
    clearGoogleSSOError();
    const { error } = await signIn.password({ emailAddress: emailAddress.trim(), password });
    if (error) {
      setMessage(error.message || "We could not sign you in. Check your details and try again.");
      return;
    }
    if (signIn.status === "complete") {
      await finishSignIn();
      return;
    }
    if (signIn.status === "needs_client_trust") {
      const emailFactor = signIn.supportedSecondFactors.find((factor) => factor.strategy === "email_code");
      if (emailFactor) {
        await signIn.mfa.sendEmailCode();
        setNeedsCode(true);
        return;
      }
    }
    setMessage("This account needs an additional verification method that is not available here.");
  };

  const verifyCode = async () => {
    setMessage("");
    clearGoogleSSOError();
    const { error } = await signIn.mfa.verifyEmailCode({ code });
    if (error) {
      setMessage(error.message || "That verification code did not work.");
      return;
    }
    if (signIn.status === "complete") await finishSignIn();
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: colors.background }]}>
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.brand, { color: colors.primary }]}>SILVERBULLET</Text>
        <Text style={[styles.title, { color: colors.foreground }]}>{needsCode ? "Verify this sign-in" : "Welcome back"}</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {needsCode ? "Enter the email code to finish signing in." : "Sign in to continue your private training log."}
        </Text>

        {needsCode ? (
          <>
            <Text style={[styles.label, { color: colors.foreground }]}>Email verification code</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              placeholder="Enter code"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
            />
            <Pressable onPress={() => signIn.mfa.sendEmailCode()} style={styles.linkButton}>
              <Text style={[styles.linkText, { color: colors.primary }]}>Send a new code</Text>
            </Pressable>
            <Pressable onPress={verifyCode} disabled={!code || busy} style={[styles.submit, { backgroundColor: colors.primary, opacity: busy ? 0.65 : 1 }]}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Verify and continue</Text>}
            </Pressable>
            <Pressable onPress={() => { setNeedsCode(false); setCode(""); signIn.reset(); }} style={styles.linkButton}>
              <Text style={[styles.linkText, { color: colors.mutedForeground }]}>Use another account</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              testID="google-sign-in"
              onPress={startGoogleSSO}
              disabled={busy || isGoogleLoading}
              style={[
                styles.oauthButton,
                { borderColor: colors.border, opacity: busy || isGoogleLoading ? 0.65 : 1 },
              ]}
            >
              {isGoogleLoading ? (
                <ActivityIndicator color={colors.foreground} />
              ) : (
                <Text style={[styles.oauthButtonText, { color: colors.foreground }]}>
                  Continue with Google
                </Text>
              )}
            </Pressable>
            <Text style={[styles.divider, { color: colors.mutedForeground }]}>
              or sign in with email
            </Text>
            <Text style={[styles.label, { color: colors.foreground }]}>Email address</Text>
            <TextInput
              value={emailAddress}
              onChangeText={setEmailAddress}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
            />
            <Text style={[styles.label, { color: colors.foreground }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              placeholder="Your password"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
            />
            <Pressable onPress={handleSignIn} disabled={!emailAddress || !password || busy || isGoogleLoading} style={[styles.submit, { backgroundColor: colors.primary, opacity: busy || isGoogleLoading ? 0.65 : 1 }]}>
              {busy || isGoogleLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Sign in</Text>}
            </Pressable>
            <View style={styles.footer}>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>New to SilverBullet? </Text>
              <Link href={"/sign-up" as Href} asChild><Pressable><Text style={[styles.linkText, { color: colors.primary }]}>Create an account</Text></Pressable></Link>
            </View>
          </>
        )}

        {(message || googleError || errors.fields.identifier || errors.fields.password || errors.fields.code) && (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
            {message || googleError || errors.fields.identifier?.message || errors.fields.password?.message || errors.fields.code?.message}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  panel: { width: "100%", maxWidth: 430, borderWidth: 1, borderRadius: 24, padding: 24 },
  brand: { fontSize: 11, fontWeight: "800", letterSpacing: 2, marginBottom: 24 },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { fontSize: 14, lineHeight: 21, marginTop: 7, marginBottom: 22 },
  label: { fontSize: 12, fontWeight: "700", marginBottom: 7, marginTop: 12 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, fontSize: 15 },
  submit: { minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 20 },
  submitText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  oauthButton: { minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, marginTop: 4 },
  oauthButtonText: { fontSize: 14, fontWeight: "700" },
  divider: { alignSelf: "center", fontSize: 12, marginTop: 16 },
  linkButton: { alignSelf: "flex-start", marginTop: 12 },
  linkText: { fontSize: 13, fontWeight: "700" },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 24 },
  error: { fontSize: 12, lineHeight: 18, marginTop: 16 },
});
