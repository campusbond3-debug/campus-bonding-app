import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, TextInput,
  Alert, ActivityIndicator, Platform, ScrollView, Modal, FlatList,
  KeyboardAvoidingView
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function CreateStudyRoomScreen({ navigation }) {
  const { theme } = useSettings();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [department, setDepartment] = useState('');
  const [maxMembers, setMaxMembers] = useState('50');
  const [loading, setLoading] = useState(false);

  const [universities, setUniversities] = useState([]);
  const [selectedUni, setSelectedUni] = useState(null);
  const [uniModal, setUniModal] = useState(false);
  const [uniSearch, setUniSearch] = useState('');

  useEffect(() => { fetchUniversities(); }, []);

  async function fetchUniversities() {
    const { data } = await supabase.from('universities').select('id, name, short_name').order('name');
    if (data) setUniversities(data);
  }

  async function handleCreate() {
    if (!name.trim()) return Alert.alert('Required', 'Room name is required.');
    const max = parseInt(maxMembers, 10);
    if (isNaN(max) || max < 2 || max > 200) {
      return Alert.alert('Invalid Capacity', 'Max members must be between 2 and 200.');
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('create_study_room', {
        p_name: name.trim(),
        p_description: description.trim() || null,
        p_course_code: courseCode.trim() || null,
        p_department: department.trim() || null,
        p_university_id: selectedUni?.id || null,
        p_max_members: max,
      });
      if (error) throw error;

      Alert.alert('Created ✅', 'Study room is live now!', [
        { text: 'Open', onPress: () => navigation.replace('StudyRoomChat', { roomId: data.room_id, roomName: name.trim() }) },
      ]);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredUnis = universities.filter(u => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || (u.short_name && u.short_name.toLowerCase().includes(q));
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Create Study Room</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
          <Text style={[styles.label, { color: theme.subText }]}>Room Name *</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="e.g. CSE 101 – Data Structures"
            placeholderTextColor="#94a3b8"
            value={name}
            onChangeText={setName}
          />

          <Text style={[styles.label, { color: theme.subText }]}>Course Code (Optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="e.g. CSE 101"
            placeholderTextColor="#94a3b8"
            value={courseCode}
            onChangeText={setCourseCode}
          />

          <Text style={[styles.label, { color: theme.subText }]}>Department (Optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="e.g. Computer Science"
            placeholderTextColor="#94a3b8"
            value={department}
            onChangeText={setDepartment}
          />

          <Text style={[styles.label, { color: theme.subText }]}>Description (Optional)</Text>
          <TextInput
            style={[styles.input, { height: 90, textAlignVertical: 'top', backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="What will this room focus on?"
            placeholderTextColor="#94a3b8"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <Text style={[styles.label, { color: theme.subText }]}>University (Optional — leave blank for global)</Text>
          <TouchableOpacity
            style={[styles.input, { justifyContent: 'center', backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => setUniModal(true)}
          >
            <Text style={{ color: theme.text }}>
              {selectedUni ? selectedUni.name : '🌍 Global (All Universities)'}
            </Text>
          </TouchableOpacity>
          {selectedUni && (
            <TouchableOpacity onPress={() => setSelectedUni(null)} style={{ marginTop: 6 }}>
              <Text style={{ color: '#8b5cf6', fontSize: 12, fontWeight: 'bold' }}>Clear University (make Global)</Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.label, { color: theme.subText }]}>Max Members (2–200)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="50"
            placeholderTextColor="#94a3b8"
            value={maxMembers}
            onChangeText={setMaxMembers}
            keyboardType="number-pad"
          />

          <TouchableOpacity style={styles.submitBtn} onPress={handleCreate} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create Room</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={uniModal} animationType="slide" onRequestClose={() => setUniModal(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.background, paddingTop: Platform.OS === 'android' ? 30 : 0 }}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Select University</Text>
            <TouchableOpacity onPress={() => setUniModal(false)}>
              <Text style={{ fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={[styles.input, { margin: 15, backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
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
                style={[styles.uniItem, { borderBottomColor: theme.border }]}
                onPress={() => { setSelectedUni(item); setUniModal(false); setUniSearch(''); }}
              >
                <Text style={{ color: theme.text, fontSize: 15, fontWeight: 'bold' }}>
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
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  label: { fontSize: 13, fontWeight: 'bold', marginTop: 15, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14 },
  submitBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 12, alignItems: 'center', marginTop: 30 },
  submitBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  uniItem: { padding: 15, borderBottomWidth: 1 },
});