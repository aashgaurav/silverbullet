import { useAuth } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import {
  getGetCurrentAccountQueryKey,
  getListBodyPhotosQueryKey,
  useCompleteBodyPhotoUpload,
  useGetCurrentAccount,
  useListBodyPhotos,
  useRequestBodyPhotoUpload,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";

function localDateTime() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

function isSupportedImageType(value: string): value is "image/jpeg" | "image/png" | "image/webp" {
  return value === "image/jpeg" || value === "image/png" || value === "image/webp";
}

function fullImageUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (!domain) return path;
  return `https://${domain.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}${path}`;
}

export function BodyProgressPhotos() {
  const colors = useColors();
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  const account = useGetCurrentAccount({ query: { queryKey: getGetCurrentAccountQueryKey() } });
  const isPhotoOwner = account.data?.allowed === true && account.data.role === "user";
  const photosQuery = useListBodyPhotos({ query: { enabled: isPhotoOwner, queryKey: getListBodyPhotosQueryKey() } });
  const requestUpload = useRequestBodyPhotoUpload();
  const completeUpload = useCompleteBodyPhotoUpload();
  const [expanded, setExpanded] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [date, setDate] = useState(localDateTime().date);
  const [time, setTime] = useState(localDateTime().time);
  const [place, setPlace] = useState("");
  const [comments, setComments] = useState("");
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const [imageToken, setImageToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const photos = useMemo(() => photosQuery.data ?? [], [photosQuery.data]);
  const galleryPhoto = galleryIndex == null ? null : photos[galleryIndex] ?? null;

  useEffect(() => {
    let active = true;
    void getToken().then((token) => {
      if (active) setImageToken(token);
    });
    return () => { active = false; };
  }, [getToken]);

  useEffect(() => {
    if (Platform.OS !== "web" || galleryIndex == null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setGalleryIndex((current) => current == null ? null : Math.max(0, current - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setGalleryIndex((current) => current == null ? null : Math.min(photos.length - 1, current + 1));
      } else if (event.key === "Escape") {
        setGalleryIndex(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [galleryIndex, photos.length]);

  const selectPhoto = async () => {
    setError("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Allow photo-library access to add a progress photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: false,
      quality: 0.9,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const current = localDateTime();
    setSelectedAsset(asset);
    setDate(current.date);
    setTime(current.time);
    setPlace("");
    setComments("");
    setFormOpen(true);
  };

  const savePhoto = async () => {
    if (!selectedAsset) return;
    setError("");
    const imageFile = new File(selectedAsset.uri);
    const rawContentType = selectedAsset.mimeType ?? "image/jpeg";
    if (!isSupportedImageType(rawContentType)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    const contentType = rawContentType;
    const sizeBytes = selectedAsset.fileSize ?? imageFile.size;
    if (!sizeBytes || sizeBytes > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    const takenAt = new Date(`${date}T${time}:00`);
    if (!Number.isFinite(takenAt.getTime())) {
      setError("Enter a valid date and time.");
      return;
    }

    try {
      const reservation = await requestUpload.mutateAsync({ data: { contentType, sizeBytes } });
      const uploaded = await expoFetch(reservation.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: imageFile,
      });
      if (!uploaded.ok) throw new Error("The image could not be uploaded.");
      await completeUpload.mutateAsync({
        uploadId: reservation.uploadId,
        data: { takenAt: takenAt.toISOString(), place: place.trim() || null, comments: comments.trim() || null },
      });
      await queryClient.invalidateQueries({ queryKey: getListBodyPhotosQueryKey() });
      setFormOpen(false);
      setSelectedAsset(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this photo. Try again.");
    }
  };

  const imageHeaders = imageToken ? { Authorization: `Bearer ${imageToken}` } : undefined;
  const busy = requestUpload.isPending || completeUpload.isPending;

  if (!account.isLoading && !isPhotoOwner) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]}>Body progress photos</Text>
          <Text style={[styles.description, { color: colors.mutedForeground }]}>Private to your account. Photos are not available to administrators.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
          style={[styles.iconButton, { borderColor: colors.border }]}
        >
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.foreground} />
        </Pressable>
      </View>

      {expanded && (
        <>
          <Pressable onPress={selectPhoto} disabled={busy} style={[styles.addButton, { backgroundColor: colors.primary }]}>
            <Feather name="camera" size={17} color="#fff" />
            <Text style={styles.addButtonText}>Add progress photo</Text>
          </Pressable>
          {photosQuery.isLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} />
          ) : photosQuery.isError ? (
            <View style={styles.empty}>
              <Text style={[styles.description, { color: colors.mutedForeground }]}>Could not load your photo gallery.</Text>
              <Pressable onPress={() => photosQuery.refetch()}><Text style={[styles.link, { color: colors.primary }]}>Try again</Text></Pressable>
            </View>
          ) : photos.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="image" size={24} color={colors.mutedForeground} />
              <Text style={[styles.description, { color: colors.mutedForeground }]}>Your first progress photo will appear here.</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbnails}>
              {photos.map((photo, index) => (
                <Pressable key={photo.id} accessibilityRole="button" accessibilityLabel={`Open photo from ${new Date(photo.takenAt).toLocaleDateString()}`} onPress={() => setGalleryIndex(index)} style={styles.thumbWrap}>
                  <Image source={{ uri: fullImageUrl(photo.imageUrl), headers: imageHeaders }} style={styles.thumbnail} />
                  <Text style={[styles.thumbDate, { color: colors.mutedForeground }]}>{new Date(photo.takenAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>{error}</Text> : null}
        </>
      )}

      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={() => setFormOpen(false)}>
        <View style={styles.modalBackdrop}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
            <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.headingRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: colors.foreground }]}>Save body progress</Text>
                  <Text style={[styles.description, { color: colors.mutedForeground }]}>Add when and where you took this photo.</Text>
                </View>
                <Pressable accessibilityLabel="Close upload form" onPress={() => setFormOpen(false)} style={styles.closeButton}><Feather name="x" size={21} color={colors.foreground}/></Pressable>
              </View>
              {selectedAsset && <Image source={{ uri: selectedAsset.uri }} style={styles.preview} resizeMode="cover" />}
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Date · YYYY-MM-DD</Text>
              <TextInput value={date} onChangeText={setDate} placeholder="2026-12-18" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Time · 24-hour clock</Text>
              <TextInput value={time} onChangeText={setTime} placeholder="08:30" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Place</Text>
              <TextInput value={place} onChangeText={setPlace} maxLength={160} placeholder="Optional" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]} />
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Comments</Text>
              <TextInput value={comments} onChangeText={setComments} maxLength={2000} multiline placeholder="Optional notes" placeholderTextColor={colors.mutedForeground} style={[styles.input, styles.multiline, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]} />
              {(error || requestUpload.isError || completeUpload.isError) && <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>{error || "Could not save this photo. Try again."}</Text>}
              <Pressable onPress={savePhoto} disabled={busy} style={[styles.addButton, { backgroundColor: colors.primary, opacity: busy ? 0.65 : 1 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.addButtonText}>Save photo</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={galleryPhoto != null} transparent animationType="fade" onRequestClose={() => setGalleryIndex(null)}>
        <View style={[styles.gallery, { backgroundColor: "#08090bf5" }]}>
          <View style={styles.galleryHeader}>
            <Text style={styles.galleryCounter}>{galleryIndex == null ? "" : `${galleryIndex + 1} / ${photos.length}`}</Text>
            <Pressable accessibilityLabel="Close photo gallery" onPress={() => setGalleryIndex(null)} style={styles.galleryClose}><Feather name="x" size={25} color="#fff" /></Pressable>
          </View>
          {galleryPhoto && (
            <>
              <View style={styles.imageStage}>
                {galleryIndex! > 0 && <Pressable accessibilityLabel="Previous photo" onPress={() => setGalleryIndex(galleryIndex! - 1)} style={[styles.galleryArrow, styles.leftArrow]}><Feather name="chevron-left" size={28} color="#fff"/></Pressable>}
                <Image source={{ uri: fullImageUrl(galleryPhoto.imageUrl), headers: imageHeaders }} style={styles.galleryImage} resizeMode="contain" />
                {galleryIndex! < photos.length - 1 && <Pressable accessibilityLabel="Next photo" onPress={() => setGalleryIndex(galleryIndex! + 1)} style={[styles.galleryArrow, styles.rightArrow]}><Feather name="chevron-right" size={28} color="#fff"/></Pressable>}
              </View>
              <View style={styles.galleryDetails}>
                <Text style={styles.galleryDate}>{new Date(galleryPhoto.takenAt).toLocaleString()}</Text>
                {galleryPhoto.place ? <Text style={styles.galleryMeta}>{galleryPhoto.place}</Text> : null}
                {galleryPhoto.comments ? <Text style={styles.galleryMeta}>{galleryPhoto.comments}</Text> : null}
              </View>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 16, fontFamily: "Inter_700Bold" },
  description: { fontSize: 12, lineHeight: 18, fontFamily: "Inter_400Regular", marginTop: 4 },
  iconButton: { width: 38, height: 38, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  addButton: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 14 },
  addButtonText: { color: "#fff", fontSize: 13, fontFamily: "Inter_700Bold" },
  empty: { minHeight: 110, alignItems: "center", justifyContent: "center", gap: 8, padding: 16 },
  link: { fontSize: 12, fontFamily: "Inter_700Bold" },
  thumbnails: { gap: 10, paddingTop: 15 },
  thumbWrap: { width: 92, alignItems: "center" },
  thumbnail: { width: 86, height: 112, borderRadius: 10, backgroundColor: "#222" },
  thumbDate: { fontSize: 10, marginTop: 5, fontFamily: "Inter_500Medium" },
  error: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  modalBackdrop: { flex: 1, justifyContent: "center", backgroundColor: "#0009", padding: 18 },
  modalScroll: { flexGrow: 1, justifyContent: "center" },
  formCard: { borderWidth: 1, borderRadius: 20, padding: 18, maxWidth: 540, width: "100%", alignSelf: "center" },
  closeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  preview: { width: "100%", height: 190, borderRadius: 12, marginTop: 14, backgroundColor: "#222" },
  label: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 0.6, marginTop: 12, marginBottom: 5 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, fontSize: 14, fontFamily: "Inter_400Regular" },
  multiline: { minHeight: 78, paddingTop: 10, textAlignVertical: "top" },
  gallery: { flex: 1, justifyContent: "space-between", paddingTop: Platform.OS === "web" ? 16 : 48, paddingBottom: 24 },
  galleryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  galleryCounter: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  galleryClose: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#ffffff20", alignItems: "center", justifyContent: "center" },
  imageStage: { flex: 1, alignItems: "center", justifyContent: "center", position: "relative" },
  galleryImage: { width: "100%", height: "100%" },
  galleryArrow: { position: "absolute", zIndex: 2, top: "50%", width: 44, height: 44, marginTop: -22, borderRadius: 22, backgroundColor: "#ffffff25", alignItems: "center", justifyContent: "center" },
  leftArrow: { left: 12 },
  rightArrow: { right: 12 },
  galleryDetails: { alignItems: "center", paddingHorizontal: 24, paddingTop: 10 },
  galleryDate: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  galleryMeta: { color: "#ffffffc5", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 4 },
});
