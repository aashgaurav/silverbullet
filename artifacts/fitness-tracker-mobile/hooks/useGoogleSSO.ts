import { useSSO } from "@clerk/expo/experimental";
import Constants, { AppOwnership } from "expo-constants";
import * as AuthSession from "expo-auth-session";
import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";

export function useGoogleSSO() {
  const { startSSOFlow } = useSSO();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  const startGoogleSSO = async () => {
    setError("");
    if (Constants.appOwnership === AppOwnership.Expo) {
      setError(
        "Google sign-in cannot return to Expo Go. Use an installed development build to complete sign-in.",
      );
      return;
    }

    setIsLoading(true);

    try {
      const result = await startSSOFlow({
        strategy: "oauth_google",
        redirectUrl: AuthSession.makeRedirectUri({
          scheme: "fitness-tracker-mobile",
          path: "sign-in",
        }),
      });
      if (
        result.createdSessionId ||
        result.signIn?.status === "complete" ||
        result.signUp?.status === "complete"
      ) {
        return;
      }

      if (
        result.authSessionResult?.type === "cancel" ||
        result.authSessionResult?.type === "dismiss"
      ) {
        return;
      }

      if (result.signUp?.status === "missing_requirements") {
        setError(
          "Google sign-in needs more account details. Complete setup on the web, then try again.",
        );
      } else if (result.signIn?.status === "needs_client_trust") {
        setError(
          "This account needs additional verification. Sign in with email and password to finish.",
        );
      } else {
        setError(
          "Google sign-in did not complete. Try again or use email and password.",
        );
      }
    } catch {
      setError(
        "Google sign-in could not start. Try again or use email and password.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return { startGoogleSSO, clearGoogleSSOError: () => setError(""), isLoading, error };
}
