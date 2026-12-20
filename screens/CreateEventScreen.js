import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Modal, FlatList, KeyboardAvoidingView 
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function CreateEventScreen({ navigation }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);

  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [myUniId, setMyUniId] = useState(null);
  const [myUniName, setMyUniName] = useState('');
  const [myFaculty, setMyFaculty] = useState(null);

  const [universities, setUniversities] = useState([]);
  const [selectedUniId, setSelectedUniId] = useState(null);
  const [uniModalVisible, setUniModalVisible] = useState(false);
  const [uniSearch, setUniSearch] = useState('');
  const [targetFaculty, setTargetFaculty] = useState('');

  useEffect(() => {
    loadInfo();
    fetchUniversities();
  }, []);

  async function loadInfo() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: profile } = await supabase
      .from('profiles')
      .select(`
        is_admin, is_super_admin, moderator_university_id, moderator_faculty, university_id,
        university:university_id (name, short_name)
      `)
      .eq('id', user.id)
      .single();

    if (!profile || (!profile.is_admin && !profile.is_super_admin)) {
      Alert.alert('Access Denied', 'Only moderators can create events.');
      navigation.goBack();
      return;
    }

    setIsSuperAdmin(!!profile.is_super_admin);

    if (profile.is_super_admin) {
      setMyUniId(null);
      setMyUniName('');
    } else {
      setMyUniId(profile.moderator_university_id);
      setSelectedUniId(profile.moderator_university_id);
      setMyUniName(profile.university?.short_name || profile.university?.name || '');
    }

    setMyFaculty(profile.moderator_faculty || null);
    if (profile.moderator_faculty) setTargetFaculty(profile.moderator_faculty);
  }

  async function fetchUniversities() {
    const { data } = await supabase.from('universities').select('id, name, short_name').order('name');
    if (data) setUniversities(data);
  }

  async function handleCreateEvent() {
    if (title.trim() === '' || eventDate.trim() === '') {
      return Alert.alert('Error', 'Title and Date are required.');
    }

    const uniToUse = isSuperAdmin ? selectedUniId : myUniId;
    if (!uniToUse) return Alert.alert('Error', 'Please select a university.');

    if (!isSuperAdmin && myFaculty && targetFaculty.trim() !== myFaculty) {
      return Alert.alert('Error', `You can only post events for your faculty (${myFaculty}).`);
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const payload = {
        creator_id: user.id,
        title: title.trim(),
        description: description.trim(),
        event_date: eventDate.trim(),
        event_time: eventTime.trim(),
        location: location.trim(),
        target_university_id: uniToUse,
        target_faculty: targetFaculty.trim() || null,
      };

      const { error } = await supabase.from('events').insert([payload]);
      if (error) throw error;

      Alert.alert('Success', 'Event created successfully!');
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredUnis = universities.filter((u) => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || (u.short_name && u.short_name.toLowerCase().includes(q));
  });

  const selectedUniDisplay = isSuperAdmin
    ? (universities.find((u) => u.id === selectedUniId)?.short_name ||
       universities.find((u) => u.id === selectedUniId)?.name || 'Select university...')
    : (myUniName || 'N/A');

  const facultyLocked = !isSuperAdmin && !!myFaculty;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create Event</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          style={styles.formContainer}
          contentContainerStyle={{ paddingBottom: 160 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {isSuperAdmin && (
            <View style={styles.superBanner}>
              <Text style={styles.superBannerText}>👑 Super Admin Mode: choose any university</Text>
            </View>
          )}

          <Text style={styles.label}>Target University *</Text>
          {isSuperAdmin ? (
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setUniModalVisible(true)}>
              <Text style={styles.pickerText}>{selectedUniDisplay}</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.lockedBox}>
              <Text style={styles.lockedText}>🏛️ {selectedUniDisplay} (locked)</Text>
            </View>
          )}

          <Text style={styles.label}>Target Faculty</Text>
          {facultyLocked ? (
            <View style={styles.lockedBox}>
              <Text style={styles.lockedText}>📚 {myFaculty} (locked)</Text>
            </View>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Leave empty for all faculties of this university"
                placeholderTextColor="#94a3b8"
                value={targetFaculty}
                onChangeText={setTargetFaculty}
              />
              <Text style={styles.hintText}>
                💡 খালি রাখলে এই বিশ্ববিদ্যালয়ের সব ফ্যাকাল্টির শিক্ষার্থীরা ইভেন্টটি দেখতে পাবে।
              </Text>
            </>
          )}

          <Text style={styles.label}>Event Title *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Career Talk 2026"
            placeholderTextColor="#94a3b8"
            value={title}
            onChangeText={setTitle}
          />

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.label}>Date *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 25 Oct 2026"
                placeholderTextColor="#94a3b8"
                value={eventDate}
                onChangeText={setEventDate}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Time</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 10:00 AM"
                placeholderTextColor="#94a3b8"
                value={eventTime}
                onChangeText={setEventTime}
              />
            </View>
          </View>

          <Text style={styles.label}>Location</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Central Auditorium"
            placeholderTextColor="#94a3b8"
            value={location}
            onChangeText={setLocation}
          />

          <Text style={styles.label}>Description (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Write details about the event..."
            placeholderTextColor="#94a3b8"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

          <TouchableOpacity style={styles.submitBtn} onPress={handleCreateEvent} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Publish Event</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={uniModalVisible} animationType="slide" onRequestClose={() => setUniModalVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 30 : 0 }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Target University</Text>
            <TouchableOpacity onPress={() => setUniModalVisible(false)}>
              <Text style={{ fontSize: 18, color: '#8b5cf6', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={[styles.input, { margin: 15 }]}
            placeholder="Search university..."
            placeholderTextColor="#94a3b8"
            value={uniSearch}
            onChangeText={setUniSearch}
            autoCapitalize="none"
          />
          <FlatList
            data={filteredUnis}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.uniItem}
                onPress={() => { setSelectedUniId(item.id); setUniModalVisible(false); }}
              >
                <Text style={styles.uniName}>
                  {item.name}{item.short_name ? ` (${item.short_name})` : ''}
                </Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  formContainer: { padding: 20 },
  superBanner: { backgroundColor: '#ede9fe', padding: 10, borderRadius: 8, marginBottom: 12 },
  superBannerText: { fontSize: 12, fontWeight: 'bold', color: '#6d28d9' },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  input: { 
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', 
    borderRadius: 10, padding: 15, fontSize: 15, color: '#1e293b' 
  },
  textArea: { height: 120, textAlignVertical: 'top' },
  pickerBtn: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 15 },
  pickerText: { fontSize: 15, color: '#1e293b' },
  lockedBox: { backgroundColor: '#ede9fe', borderRadius: 10, padding: 15, borderWidth: 1, borderColor: '#c4b5fd' },
  lockedText: { fontSize: 15, color: '#5b21b6', fontWeight: 'bold' },
  hintText: { fontSize: 11, color: '#64748b', marginTop: 6, lineHeight: 16 },
  submitBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30, marginBottom: 30 },
  submitBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  uniItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  uniName: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
});