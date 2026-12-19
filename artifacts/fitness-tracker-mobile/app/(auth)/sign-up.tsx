import { useSignUp } from "@clerk/expo";
import { type Href, Link, router } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import { useGoogleSSO } from "@/hooks/useGoogleSSO";

export default function SignUpScreen() {
  const colors = useColors();
  const { signUp, errors, fetchStatus } = useSignUp();
  const {
    startGoogleSSO,
    clearGoogleSSOError,
    isLoading: isGoogleLoading,
    error: googleError,
  } = useGoogleSSO();
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [message, setMessage] = useState("");
  const busy = fetchStatus === "fetching";

  const startSignUp = async () => {
    setMessage("");
    clearGoogleSSOError();
    const { error } = await signUp.password({ emailAddress: emailAddress.trim(), password });
    if (error) {
      setMessage(error.message || "We could not create this account. Check the details and try again.");
      return;
    }
    const result = await signUp.verifications.sendEmailCode();
    if (result.error) {
      setMessage(result.error.message || "Could not send the verification code.");
      return;
    }
    setCodeSent(true);
  };

  const verifyEmail = async () => {
    setMessage("");
    clearGoogleSSOError();
    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (error) {
      setMessage(error.message || "That verification code did not work.");
      return;
    }
    if (signUp.status === "complete") {
      await signUp.finalize({
        navigate: ({ session, decorateUrl }) => {
          if (session?.currentTask) {
            setMessage("Complete the remaining account verification in Clerk to continue.");
            return;
          }
          router.replace(decorateUrl("/(tabs)") as never);
        },
      });
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: colors.background }]}>
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.brand, { color: colors.primary }]}>SILVERBULLET</Text>
        <Text style={[styles.title, { color: colors.foreground }]}>{codeSent ? "Verify your email" : "Create your account"}</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {codeSent ? "Enter the one-time code sent to your email." : "Your training and body progress stay private to your account."}
        </Text>

        {codeSent ? (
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
            <Pressable onPress={verifyEmail} disabled={!code || busy} style={[styles.submit, { backgroundColor: colors.primary, opacity: busy ? 0.65 : 1 }]}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Verify and continue</Text>}
            </Pressable>
            <Pressable onPress={() => signUp.verifications.sendEmailCode()} style={styles.linkButton}>
              <Text style={[styles.linkText, { color: colors.primary }]}>Send a new code</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              testID="google-sign-up"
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
              or sign up with email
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
              autoComplete="new-password"
              placeholder="Create a password"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
            />
            <Pressable onPress={startSignUp} disabled={!emailAddress || !password || busy || isGoogleLoading} style={[styles.submit, { backgroundColor: colors.primary, opacity: busy || isGoogleLoading ? 0.65 : 1 }]}>
              {busy || isGoogleLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Create account</Text>}
            </Pressable>
            <View style={styles.footer}>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>Already have an account? </Text>
              <Link href={"/sign-in" as Href} asChild><Pressable><Text style={[styles.linkText, { color: colors.primary }]}>Sign in</Text></Pressable></Link>
            </View>
          </>
        )}

        {(message || googleError || errors.fields.emailAddress || errors.fields.password || errors.fields.code) && (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
            {message || googleError || errors.fields.emailAddress?.message || errors.fields.password?.message || errors.fields.code?.message}
          </Text>
        )}
        <View nativeID="clerk-captcha" />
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
