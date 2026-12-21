import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Image 
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function ProfileScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  async function fetchProfile() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          university:university_id (name, short_name)
        `)
        .eq('id', user.id)
        .single();

      if (error) throw error;
      setProfile({ ...data, email: user.email });
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function pickAndUploadImage(type) {
    // type: 'avatar' বা 'cover'
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      return Alert.alert('Permission Required', 'Gallery access is needed.');
    }

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: type === 'avatar' ? [1, 1] : [16, 9],
      quality: 0.5,
      base64: true,
    });

    if (pickerResult.canceled) return;

    const base64File = pickerResult.assets[0].base64;
    if (!base64File) return;

    if (type === 'avatar') setUploadingAvatar(true);
    else setUploadingCover(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const fileName = `${user.id}-${type}-${Date.now()}.jpeg`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, decode(base64File), { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      const column = type === 'avatar' ? 'avatar_url' : 'cover_url';
      const { error: dbError } = await supabase
        .from('profiles')
        .update({ [column]: publicUrl })
        .eq('id', user.id);

      if (dbError) throw dbError;

      setProfile((prev) => ({ ...prev, [column]: publicUrl }));
      Alert.alert('Success', `${type === 'avatar' ? 'Profile photo' : 'Cover photo'} updated!`);
    } catch (error) {
      Alert.alert('Upload Error', error.message);
    } finally {
      if (type === 'avatar') setUploadingAvatar(false);
      else setUploadingCover(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  const status = calculateAcademicStatus(profile);
  const displayName = profile?.full_name || profile?.username || 'User';
  const firstLetter = displayName.charAt(0).toUpperCase();
  const uniName = profile?.university?.name || 'N/A';
  const uniShort = profile?.university?.short_name || '';
  const dept = profile?.department || profile?.faculty || 'N/A';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Profile</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Cover Photo */}
        <View style={styles.coverContainer}>
          {profile?.cover_url ? (
            <Image source={{ uri: profile.cover_url }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Text style={styles.coverPlaceholderText}>Campus Bonding</Text>
            </View>
          )}
          <TouchableOpacity 
            style={styles.editCoverBtn} 
            onPress={() => pickAndUploadImage('cover')}
            disabled={uploadingCover}
          >
            {uploadingCover ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.editCoverText}>📷 Edit Cover</Text>}
          </TouchableOpacity>
        </View>

        {/* Avatar */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarWrapper}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarPlaceholderText}>{firstLetter}</Text>
              </View>
            )}
            <TouchableOpacity 
              style={styles.editAvatarBtn} 
              onPress={() => pickAndUploadImage('avatar')}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontSize: 16 }}>📷</Text>}
            </TouchableOpacity>
          </View>

          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.username}>@{profile?.username || 'user'}</Text>

          <View style={[styles.badge, { backgroundColor: status.badgeBg }]}>
            <Text style={[styles.badgeText, { color: status.badgeColor }]}>{status.badgeLabel}</Text>
          </View>
        </View>

        {/* Info Cards */}
        <View style={styles.infoCard}>
          <Text style={styles.infoLabel}>🏛️ University</Text>
          <Text style={styles.infoValue}>{uniName} {uniShort ? `(${uniShort})` : ''}</Text>

          <Text style={styles.infoLabel}>📚 Faculty / Department</Text>
          <Text style={styles.infoValue}>{dept}</Text>

          <Text style={styles.infoLabel}>📧 Official Email</Text>
          <Text style={styles.infoValue}>{profile?.email}</Text>

          {profile?.account_type === 'student' && (
            <>
              <Text style={styles.infoLabel}>🎓 Admission Year</Text>
              <Text style={styles.infoValue}>{profile?.admission_year || 'N/A'}</Text>
            </>
          )}

          {profile?.designation && (
            <>
              <Text style={styles.infoLabel}>👨‍🏫 Designation</Text>
              <Text style={styles.infoValue}>{profile.designation}</Text>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },

  coverContainer: { height: 160, backgroundColor: '#ede9fe', position: 'relative' },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#8b5cf6' },
  coverPlaceholderText: { color: '#ffffff', fontSize: 22, fontWeight: 'bold', opacity: 0.8 },
  editCoverBtn: { 
    position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)', 
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 
  },
  editCoverText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },

  avatarSection: { alignItems: 'center', marginTop: -45 },
  avatarWrapper: { position: 'relative' },
  avatarImage: { 
    width: 100, height: 100, borderRadius: 50, 
    borderWidth: 3, borderColor: '#ffffff', backgroundColor: '#8b5cf6' 
  },
  avatarPlaceholder: { 
    width: 100, height: 100, borderRadius: 50, backgroundColor: '#8b5cf6', 
    justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#ffffff' 
  },
  avatarPlaceholderText: { color: '#ffffff', fontSize: 40, fontWeight: 'bold' },
  editAvatarBtn: { 
    position: 'absolute', bottom: 0, right: 0, backgroundColor: '#8b5cf6', 
    width: 32, height: 32, borderRadius: 16, justifyContent: 'center', 
    alignItems: 'center', borderWidth: 2, borderColor: '#ffffff' 
  },
  name: { fontSize: 22, fontWeight: 'bold', color: '#1e293b', marginTop: 10 },
  username: { fontSize: 14, color: '#64748b', marginTop: 2 },
  badge: { marginTop: 8, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12 },
  badgeText: { fontSize: 13, fontWeight: 'bold' },

  infoCard: { 
    backgroundColor: '#ffffff', marginHorizontal: 20, marginTop: 25, 
    padding: 20, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0' 
  },
  infoLabel: { fontSize: 12, color: '#64748b', marginTop: 12 },
  infoValue: { fontSize: 15, fontWeight: 'bold', color: '#1e293b', marginTop: 2 },
});