import React, { useState } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, TextInput,
  Alert, ActivityIndicator, Platform, Image, ScrollView, KeyboardAvoidingView
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function CreateMemeScreen({ navigation }) {
  const { theme } = useSettings();
  const [image, setImage] = useState(null); // { uri, base64 }
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission Required', 'Gallery access needed.');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setImage({ uri: asset.uri, base64: asset.base64 });
  }

  async function handlePost() {
    if (!image) return Alert.alert('Image Required', 'Please select a meme image.');
    setUploading(true);
    let uploadedPath = null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not logged in');

      const fileName = `${user.id}-${Date.now()}.jpeg`;
      const { error: upErr } = await supabase.storage
        .from('fun-media')
        .upload(fileName, decode(image.base64), { contentType: 'image/jpeg' });
      if (upErr) throw upErr;
      uploadedPath = fileName;

      const { error: dbErr } = await supabase.from('fun_posts').insert({
        user_id: user.id,
        image_path: fileName,
        caption: caption.trim() || null,
      });
      if (dbErr) throw dbErr;

      Alert.alert('Posted ✅', 'Your meme is now live!', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      if (uploadedPath) {
        try { await supabase.storage.from('fun-media').remove([uploadedPath]); } catch (_) {}
      }
      Alert.alert('Upload Error', e.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>😂 New Meme</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            style={[styles.pickBox, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={pickImage}
            disabled={uploading}
          >
            {image ? (
              <Image source={{ uri: image.uri }} style={styles.preview} resizeMode="cover" />
            ) : (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 42 }}>📸</Text>
                <Text style={{ fontSize: 15, color: theme.text, fontWeight: 'bold', marginTop: 8 }}>
                  Tap to pick an image
                </Text>
                <Text style={{ fontSize: 12, color: theme.subText, marginTop: 4 }}>
                  Square format works best
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {image && (
            <TouchableOpacity onPress={pickImage} style={{ marginTop: 10, alignItems: 'center' }}>
              <Text style={{ color: '#8b5cf6', fontWeight: 'bold', fontSize: 13 }}>🔄 Change Image</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.label, { color: theme.subText }]}>Caption (optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="Add a funny caption..."
            placeholderTextColor="#94a3b8"
            value={caption}
            onChangeText={setCaption}
            multiline
            maxLength={300}
          />

          <TouchableOpacity style={styles.submitBtn} onPress={handlePost} disabled={uploading}>
            {uploading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.submitBtnText}>🚀 Post Meme</Text>}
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
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  pickBox: {
    width: '100%', aspectRatio: 1, borderRadius: 16, borderWidth: 2,
    borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', overflow: 'hidden',
  },
  preview: { width: '100%', height: '100%' },
  label: { fontSize: 13, fontWeight: 'bold', marginTop: 18, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15, minHeight: 80, textAlignVertical: 'top' },
  submitBtn: { backgroundColor: '#8b5cf6', paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 25 },
  submitBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});