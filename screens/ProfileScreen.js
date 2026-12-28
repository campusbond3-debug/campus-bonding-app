import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Image, Modal, Switch 
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { getLevelInfo, getUserBadges } from '../lib/gamification';
import { useSettings } from '../lib/SettingsContext';
import { INTERESTS } from '../lib/interests';

export default function ProfileScreen({ navigation }) {
  const { theme } = useSettings();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [interestsModalVisible, setInterestsModalVisible] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [savingInterests, setSavingInterests] = useState(false);

  useFocusEffect(useCallback(() => { fetchProfile(); }, []));

  async function fetchProfile() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select(`*, university:university_id (name, short_name)`)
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

      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(fileName);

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

  function openInterestsModal() {
    setSelectedInterests(profile?.interests || []);
    setInterestsModalVisible(true);
  }

  function toggleInterest(interest) {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter((i) => i !== interest));
    } else {
      if (selectedInterests.length >= 8) {
        Alert.alert('Limit Reached', 'You can select up to 8 interests.');
        return;
      }
      setSelectedInterests([...selectedInterests, interest]);
    }
  }

  async function saveInterests() {
    setSavingInterests(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('profiles')
        .update({ interests: selectedInterests })
        .eq('id', user.id);
      if (error) throw error;
      setProfile({ ...profile, interests: selectedInterests });
      setInterestsModalVisible(false);
      Alert.alert('Saved ✅', 'Your interests have been updated.');
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setSavingInterests(false);
    }
  }

  async function handleToggleAnonymous(value) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('profiles')
        .update({ allow_anonymous: value })
        .eq('id', user.id);
      if (error) throw error;
      setProfile({ ...profile, allow_anonymous: value });
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  if (loading) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  const status = calculateAcademicStatus(profile);
  const levelInfo = getLevelInfo(profile?.points);
  const earnedBadges = getUserBadges(profile);
  const displayName = profile?.full_name || profile?.username || 'User';
  const firstLetter = displayName.charAt(0).toUpperCase();
  const uniName = profile?.university?.name || 'N/A';
  const uniShort = profile?.university?.short_name || '';
  const dept = profile?.department || profile?.faculty || 'N/A';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>My Profile</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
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

          <Text style={[styles.name, { color: theme.text }]}>{displayName}</Text>
          <Text style={[styles.username, { color: theme.subText }]}>@{profile?.username || 'user'}</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
            {profile?.is_super_admin && (
              <View style={[styles.roleBadge, { backgroundColor: '#ede9fe', marginRight: 6 }]}>
                <Text style={[styles.roleBadgeText, { color: '#6d28d9' }]}>👑 Super Admin</Text>
              </View>
            )}
            {!profile?.is_super_admin && profile?.is_admin && (
              <View style={[styles.roleBadge, { backgroundColor: '#e0f2fe', marginRight: 6 }]}>
                <Text style={[styles.roleBadgeText, { color: '#0369a1' }]}>🛡️ Moderator</Text>
              </View>
            )}
            <View style={[styles.roleBadge, { backgroundColor: status.badgeBg }]}>
              <Text style={[styles.roleBadgeText, { color: status.badgeColor }]}>{status.badgeLabel}</Text>
            </View>
          </View>

          <View style={styles.pointsBanner}>
            <Text style={styles.pointsBig}>🏆 {profile?.points || 0} Points</Text>
            <Text style={styles.pointsLevel}>{levelInfo.title}</Text>
          </View>

          {earnedBadges.length > 0 && (
            <View style={styles.badgesWrap}>
              {earnedBadges.map((b) => (
                <View key={b.key} style={[styles.earnedBadge, { backgroundColor: b.bg }]}>
                  <Text style={[styles.earnedBadgeText, { color: b.color }]}>{b.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Interests Section */}
        <View style={[styles.interestsBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.interestsHeader}>
            <Text style={[styles.interestsTitle, { color: theme.text }]}>💡 Interests</Text>
            <TouchableOpacity onPress={openInterestsModal}>
              <Text style={styles.editInterestsText}>✏️ Edit</Text>
            </TouchableOpacity>
          </View>
          {profile?.interests && profile.interests.length > 0 ? (
            <View style={styles.interestsWrap}>
              {profile.interests.map((i) => (
                <View key={i} style={styles.interestChip}>
                  <Text style={styles.interestChipText}>{i}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.interestsEmpty, { color: theme.subText }]}>
              Add your interests to get smart mentor matches.
            </Text>
          )}
        </View>

        {/* Anonymous Messages Toggle */}
        <View style={[styles.interestsBox, { backgroundColor: theme.card, borderColor: theme.border, marginTop: 15 }]}>
          <View style={styles.interestsHeader}>
            <Text style={[styles.interestsTitle, { color: theme.text }]}>🕵️ Anonymous Messages</Text>
            <Switch
              value={!!profile?.allow_anonymous}
              onValueChange={handleToggleAnonymous}
              trackColor={{ false: '#cbd5e1', true: '#8b5cf6' }}
              thumbColor={profile?.allow_anonymous ? '#ffffff' : '#f8fafc'}
            />
          </View>
          <Text style={[styles.interestsEmpty, { color: theme.subText }]}>
            When ON, other students can send you anonymous messages. They won't see your name — only the text will appear in their Fun Zone → Anonymous tab.
          </Text>
        </View>

        {/* Info Card */}
        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.infoLabel, { color: theme.subText }]}>🏛️ University</Text>
          <Text style={[styles.infoValue, { color: theme.text }]}>{uniName} {uniShort ? `(${uniShort})` : ''}</Text>

          <Text style={[styles.infoLabel, { color: theme.subText }]}>📚 Faculty / Department</Text>
          <Text style={[styles.infoValue, { color: theme.text }]}>{dept}</Text>

          <Text style={[styles.infoLabel, { color: theme.subText }]}>📧 Official Email</Text>
          <Text style={[styles.infoValue, { color: theme.text }]}>{profile?.email}</Text>

          {profile?.account_type === 'student' && (
            <>
              <Text style={[styles.infoLabel, { color: theme.subText }]}>🎓 Admission Year</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{profile?.admission_year || 'N/A'}</Text>
            </>
          )}

          {profile?.designation && (
            <>
              <Text style={[styles.infoLabel, { color: theme.subText }]}>👨‍🏫 Designation</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{profile.designation}</Text>
            </>
          )}
        </View>
      </ScrollView>

      {/* Interests Modal */}
      <Modal visible={interestsModalVisible} animationType="slide" transparent onRequestClose={() => setInterestsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Select Your Interests</Text>
            <Text style={[styles.modalSub, { color: theme.subText }]}>
              Pick up to 8. These help match you with compatible mentors.
            </Text>

            <ScrollView style={{ maxHeight: 380, marginTop: 10 }}>
              <View style={styles.interestsGrid}>
                {INTERESTS.map((int) => {
                  const isSelected = selectedInterests.includes(int);
                  return (
                    <TouchableOpacity
                      key={int}
                      style={[styles.interestOption, isSelected && styles.interestOptionActive]}
                      onPress={() => toggleInterest(int)}
                    >
                      <Text style={[styles.interestOptionText, isSelected && { color: '#fff' }]}>
                        {int}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setInterestsModalVisible(false)}
                disabled={savingInterests}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={saveInterests}
                disabled={savingInterests}
              >
                {savingInterests ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save ({selectedInterests.length}/8)</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },

  coverContainer: { height: 160, backgroundColor: '#ede9fe', position: 'relative' },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#8b5cf6' },
  coverPlaceholderText: { color: '#ffffff', fontSize: 22, fontWeight: 'bold', opacity: 0.8 },
  editCoverBtn: {
    position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15,
  },
  editCoverText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },

  avatarSection: { alignItems: 'center', marginTop: -45 },
  avatarWrapper: { position: 'relative' },
  avatarImage: { width: 100, height: 100, borderRadius: 50, borderWidth: 3, borderColor: '#ffffff', backgroundColor: '#8b5cf6' },
  avatarPlaceholder: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: '#8b5cf6',
    justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#ffffff',
  },
  avatarPlaceholderText: { color: '#ffffff', fontSize: 40, fontWeight: 'bold' },
  editAvatarBtn: {
    position: 'absolute', bottom: 0, right: 0, backgroundColor: '#8b5cf6',
    width: 32, height: 32, borderRadius: 16, justifyContent: 'center',
    alignItems: 'center', borderWidth: 2, borderColor: '#ffffff',
  },
  name: { fontSize: 22, fontWeight: 'bold', marginTop: 10, textTransform: 'capitalize' },
  username: { fontSize: 14, marginTop: 2 },
  roleBadge: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12 },
  roleBadgeText: { fontSize: 12, fontWeight: 'bold' },

  pointsBanner: { marginTop: 15, backgroundColor: '#ede9fe', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 14, alignItems: 'center' },
  pointsBig: { fontSize: 16, fontWeight: 'bold', color: '#5b21b6' },
  pointsLevel: { fontSize: 13, color: '#6d28d9', marginTop: 2, fontWeight: '600' },

  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 12, paddingHorizontal: 15 },
  earnedBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, margin: 4 },
  earnedBadgeText: { fontSize: 11, fontWeight: 'bold' },

  interestsBox: { marginHorizontal: 20, marginTop: 20, padding: 15, borderRadius: 15, borderWidth: 1 },
  interestsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  interestsTitle: { fontSize: 15, fontWeight: 'bold' },
  editInterestsText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 13 },
  interestsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  interestChip: { backgroundColor: '#ede9fe', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, margin: 3 },
  interestChipText: { fontSize: 11, color: '#6d28d9', fontWeight: 'bold' },
  interestsEmpty: { fontSize: 13, fontStyle: 'italic' },

  infoCard: { marginHorizontal: 20, marginTop: 20, padding: 20, borderRadius: 15, borderWidth: 1 },
  infoLabel: { fontSize: 12, marginTop: 12 },
  infoValue: { fontSize: 15, fontWeight: 'bold', marginTop: 2 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '92%', borderRadius: 15, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  modalSub: { fontSize: 12, marginBottom: 8 },
  interestsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  interestOption: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: '#f1f5f9', margin: 4 },
  interestOptionActive: { backgroundColor: '#8b5cf6' },
  interestOptionText: { fontSize: 12, fontWeight: 'bold', color: '#475569' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 8 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
  saveBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  saveBtnText: { color: '#fff', fontWeight: 'bold' },
});