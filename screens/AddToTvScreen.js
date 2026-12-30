import React, { useState } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, TextInput,
  Alert, ActivityIndicator, Platform, Image, ScrollView, KeyboardAvoidingView
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';
import { usePressAnimation } from '../lib/AnimatedCard';

export default function AddToTvScreen({ navigation }) {
  const { theme } = useSettings();
  const [image, setImage] = useState(null);
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const backPress = usePressAnimation(0.92);
  const submitPress = usePressAnimation(0.95);

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission Required', 'Gallery access needed.');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.6,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setImage({ uri: asset.uri, base64: asset.base64 });
  }

  async function handleSubmit() {
    if (!image) return Alert.alert('Image Required', 'Please select an image.');
    if (!caption.trim()) return Alert.alert('Caption Required', 'Please write a short caption.');
    if (caption.length > 150) return Alert.alert('Too Long', 'Caption max 150 characters.');

    setSubmitting(true);
    let uploadedPath = null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not logged in');

      const fileName = `${user.id}-${Date.now()}.jpeg`;
      const { error: upErr } = await supabase.storage
        .from('campus-tv')
        .upload(fileName, decode(image.base64), { contentType: 'image/jpeg' });
      if (upErr) throw upErr;
      uploadedPath = fileName;

      const { error } = await supabase.rpc('submit_tv_post', {
        p_image_path: fileName,
        p_caption: caption.trim(),
      });
      if (error) throw error;

      Alert.alert(
        'Submitted ✅',
        'Your post has been sent for approval. It will appear on Campus TV once approved.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (e) {
      if (uploadedPath) {
        try { await supabase.storage.from('campus-tv').remove([uploadedPath]); } catch (_) {}
      }
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          onPressIn={backPress.onPressIn}
          onPressOut={backPress.onPressOut}
          style={[styles.backBtn, { transform: [{ scale: backPress.scale }] }]}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>📺 Submit to Campus TV</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
          <Text style={[styles.instructions, { color: theme.subText }]}>
            Share a photo from your campus life. Your post will be reviewed by the moderation team before appearing on Campus TV.
          </Text>

          <TouchableOpacity
            style={[styles.pickBox, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={pickImage}
            disabled={submitting}
          >
            {image ? (
              <Image source={{ uri: image.uri }} style={styles.preview} resizeMode="cover" />
            ) : (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 42 }}>📺</Text>
                <Text style={{ fontSize: 15, color: theme.text, fontWeight: 'bold', marginTop: 8 }}>
                  Tap to pick a photo
                </Text>
                <Text style={{ fontSize: 12, color: theme.subText, marginTop: 4 }}>
                  16:9 works best on TV
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {image && (
            <TouchableOpacity onPress={pickImage} style={{ marginTop: 10, alignItems: 'center' }}>
              <Text style={{ color: '#8b5cf6', fontWeight: 'bold', fontSize: 13 }}>🔄 Change Photo</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.label, { color: theme.subText }]}>Caption (max 150 chars)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="Say something about your campus..."
            placeholderTextColor="#94a3b8"
            value={caption}
            onChangeText={setCaption}
            multiline
            maxLength={150}
          />
          <Text style={[styles.charCount, { color: theme.subText }]}>{caption.length}/150</Text>

          <View style={[styles.rulesBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.rulesTitle, { color: theme.text }]}>📋 Submission Guidelines</Text>
            <Text style={[styles.rulesText, { color: theme.subText }]}>
              • Only one pending submission at a time{'\n'}
              • Max 3 approved posts per month{'\n'}
              • No NSFW, personal info, or political content{'\n'}
              • Posts are reviewed before appearing on TV
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, { transform: [{ scale: submitPress.scale }] }]}
            onPress={handleSubmit}
            onPressIn={submitPress.onPressIn}
            onPressOut={submitPress.onPressOut}
            disabled={submitting}
          >
            {submitting
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.submitBtnText}>🚀 Submit for Approval</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 15, fontWeight: 'bold' },
  instructions: { fontSize: 13, lineHeight: 19, marginBottom: 16 },
  pickBox: {
    width: '100%', aspectRatio: 16 / 9, borderRadius: 14, borderWidth: 2,
    borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', overflow: 'hidden',
  },
  preview: { width: '100%', height: '100%' },
  label: { fontSize: 13, fontWeight: 'bold', marginTop: 18, marginBottom: 6 },
  input: {
    borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15,
    minHeight: 80, textAlignVertical: 'top',
  },
  charCount: { fontSize: 11, textAlign: 'right', marginTop: 4 },
  rulesBox: { marginTop: 16, padding: 14, borderRadius: 12, borderWidth: 1 },
  rulesTitle: { fontSize: 13, fontWeight: 'bold', marginBottom: 8 },
  rulesText: { fontSize: 12, lineHeight: 20 },
  submitBtn: {
    backgroundColor: '#8b5cf6', paddingVertical: 15, borderRadius: 12,
    alignItems: 'center', marginTop: 22,
  },
  submitBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});