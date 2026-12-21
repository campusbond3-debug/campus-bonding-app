import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Modal, FlatList, KeyboardAvoidingView 
} from 'react-native';
import { supabase } from '../lib/supabase';

const CATEGORIES = ['Programming', 'Debate', 'Cultural', 'Sports', 'Photography', 'Social Service', 'Business', 'Language', 'Other'];

export default function CreateClubScreen({ navigation }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Programming');
  const [description, setDescription] = useState('');
  const [advisorName, setAdvisorName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [myUniId, setMyUniId] = useState(null);
  const [myUniName, setMyUniName] = useState('');
  const [universities, setUniversities] = useState([]);
  const [selectedUniId, setSelectedUniId] = useState(null);
  const [uniModalVisible, setUniModalVisible] = useState(false);
  const [uniSearch, setUniSearch] = useState('');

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
        is_admin, is_super_admin, university_id, moderator_university_id,
        university:university_id (name, short_name)
      `)
      .eq('id', user.id)
      .single();

    if (!profile || (!profile.is_admin && !profile.is_super_admin)) {
      Alert.alert('Access Denied', 'Only moderators or super admin can create clubs.');
      navigation.goBack();
      return;
    }

    setIsSuperAdmin(!!profile.is_super_admin);

    if (profile.is_super_admin) {
      setMyUniId(null);
    } else {
      const uniId = profile.moderator_university_id || profile.university_id;
      setMyUniId(uniId);
      setSelectedUniId(uniId);
      setMyUniName(profile.university?.short_name || profile.university?.name || '');
    }
  }

  async function fetchUniversities() {
    const { data } = await supabase.from('universities').select('id, name, short_name').order('name');
    if (data) setUniversities(data);
  }

  async function handleCreateClub() {
    if (name.trim() === '') return Alert.alert('Error', 'Club name is required.');

    const uniToUse = isSuperAdmin ? selectedUniId : myUniId;
    if (!uniToUse) return Alert.alert('Error', 'Please select a university.');

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const defaultSchema = [
        { key: 'student_id', label: 'Student ID', required: true, type: 'text' },
        { key: 'phone', label: 'Mobile Number', required: true, type: 'phone' },
        { key: 'blood_group', label: 'Blood Group (Optional)', required: false, type: 'text' },
        { key: 'why_join', label: 'Why do you want to join?', required: false, type: 'textarea' },
      ];

      const { error } = await supabase.from('clubs').insert([{
        university_id: uniToUse,
        name: name.trim(),
        category,
        description: description.trim(),
        advisor_name: advisorName.trim() || null,
        contact_email: contactEmail.trim() || null,
        created_by: user.id,
        status: isSuperAdmin ? 'approved' : 'pending_approval',
        form_schema: defaultSchema,
        approved_by: isSuperAdmin ? user.id : null,
        approved_at: isSuperAdmin ? new Date().toISOString() : null,
      }]);

      if (error) throw error;

      Alert.alert(
        'Success 🎉',
        isSuperAdmin
          ? 'Club created and approved successfully!'
          : 'Club proposal submitted! It will be visible after Super Admin approval.'
      );
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredUnis = universities.filter(u => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || (u.short_name && u.short_name.toLowerCase().includes(q));
  });

  const selectedUniDisplay = isSuperAdmin
    ? (universities.find(u => u.id === selectedUniId)?.name || 'Select university...')
    : (myUniName || 'N/A');

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Create Club</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView 
          style={styles.formContainer} 
          contentContainerStyle={{ paddingBottom: 130 }} 
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {isSuperAdmin ? (
            <View style={styles.superBanner}>
              <Text style={styles.superBannerText}>👑 Super Admin Mode: Club will be approved instantly</Text>
            </View>
          ) : (
            <View style={styles.warnBanner}>
              <Text style={styles.warnBannerText}>⚠️ Your club proposal will require Super Admin approval.</Text>
            </View>
          )}

          <Text style={styles.label}>University *</Text>
          {isSuperAdmin ? (
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setUniModalVisible(true)}>
              <Text style={styles.pickerText}>{selectedUniDisplay}</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.lockedBox}>
              <Text style={styles.lockedText}>🏛️ {myUniName} (locked)</Text>
            </View>
          )}

          <Text style={styles.label}>Club Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Kurigram Agricultural University Language Club"
            placeholderTextColor="#94a3b8"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.label}>Category *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 5 }}>
            {CATEGORIES.map(cat => (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, category === cat && styles.chipActive]}
                onPress={() => setCategory(cat)}
              >
                <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="What does this club do?..."
            placeholderTextColor="#94a3b8"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
          />

          <Text style={styles.label}>Advisor Name (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Dr. Rahman"
            placeholderTextColor="#94a3b8"
            value={advisorName}
            onChangeText={setAdvisorName}
          />

          <Text style={styles.label}>Contact Email (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="club@university.edu.bd"
            placeholderTextColor="#94a3b8"
            value={contactEmail}
            onChangeText={setContactEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <TouchableOpacity style={styles.submitBtn} onPress={handleCreateClub} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : (
              <Text style={styles.submitBtnText}>
                {isSuperAdmin ? 'Create & Approve Club' : 'Submit for Approval'}
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={uniModalVisible} animationType="slide" onRequestClose={() => setUniModalVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'android' ? 30 : 0 }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select University</Text>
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
  warnBanner: { backgroundColor: '#fef3c7', padding: 10, borderRadius: 8, marginBottom: 12 },
  warnBannerText: { fontSize: 12, fontWeight: 'bold', color: '#92400e' },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 15, fontSize: 15, color: '#1e293b' },
  textArea: { height: 110 },
  pickerBtn: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 15 },
  pickerText: { fontSize: 15, color: '#1e293b' },
  lockedBox: { backgroundColor: '#ede9fe', borderRadius: 10, padding: 15, borderWidth: 1, borderColor: '#c4b5fd' },
  lockedText: { fontSize: 15, color: '#5b21b6', fontWeight: 'bold' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f1f5f9', marginRight: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  chipActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  chipText: { color: '#475569', fontWeight: '500', fontSize: 13 },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },
  submitBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30, marginBottom: 30 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  uniItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  uniName: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
});