import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, KeyboardAvoidingView 
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function ApplyClubScreen({ route, navigation }) {
  const { club } = route.params;

  const [studentId, setStudentId] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [address, setAddress] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [whyJoin, setWhyJoin] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (studentId.trim() === '') return Alert.alert('Required', 'Student ID is required.');
    if (phone.trim() === '') return Alert.alert('Required', 'Mobile number is required.');
    if (!declaration) return Alert.alert('Declaration Required', 'Please accept the declaration before submitting.');

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not logged in');

      // সংবেদনশীল সব PII শুধু club_applications.form_data-তে যাবে
      const formData = {
        student_id: studentId.trim(),
        phone: phone.trim(),
        blood_group: bloodGroup.trim() || null,
        present_address: address.trim() || null,
        father_name: fatherName.trim() || null, // ঐচ্ছিক
        why_join: whyJoin.trim() || null,
        declaration_accepted: true,
        submitted_at: new Date().toISOString(),
      };

      const { error } = await supabase.from('club_applications').insert([{
        club_id: club.id,
        user_id: user.id,
        status: 'pending',
        form_data: formData,
      }]);

      if (error) {
        if (error.code === '23505') {
          Alert.alert('Already Applied', 'You have already submitted an application for this club.');
        } else {
          throw error;
        }
      } else {
        Alert.alert('Submitted ✅', 'আপনার আবেদন সফলভাবে জমা হয়েছে। ক্লাব কমিটি পর্যালোচনা করে অনুমোদন দেবে।');
        navigation.goBack();
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Membership Form</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={styles.formContainer}
          contentContainerStyle={{ paddingBottom: 140 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.clubBanner}>
            <Text style={styles.clubBannerTitle}>🏛️ {club.name}</Text>
            <Text style={styles.clubBannerSub}>📌 {club.category}</Text>
          </View>

          <View style={styles.privacyNote}>
            <Text style={styles.privacyNoteText}>
              🔒 আপনার এই ফর্মের তথ্য শুধুমাত্র ক্লাব কমিটি ও অনুমোদিত মডারেটররাই দেখতে পারবেন। অন্যান্য সাধারণ সদস্যরা দেখতে পাবেন না।
            </Text>
          </View>

          <Text style={styles.label}>Student ID *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2502036"
            placeholderTextColor="#94a3b8"
            value={studentId}
            onChangeText={setStudentId}
          />

          <Text style={styles.label}>Mobile Number *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 01XXXXXXXXX"
            placeholderTextColor="#94a3b8"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Blood Group (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. B+"
            placeholderTextColor="#94a3b8"
            value={bloodGroup}
            onChangeText={setBloodGroup}
          />

          <Text style={styles.label}>Present Address (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Village / Area / District"
            placeholderTextColor="#94a3b8"
            value={address}
            onChangeText={setAddress}
          />

          <Text style={styles.label}>Father's Name (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Father's full name"
            placeholderTextColor="#94a3b8"
            value={fatherName}
            onChangeText={setFatherName}
          />

          <Text style={styles.label}>Why do you want to join? (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Write a short motivation..."
            placeholderTextColor="#94a3b8"
            value={whyJoin}
            onChangeText={setWhyJoin}
            multiline
            textAlignVertical="top"
          />

          <TouchableOpacity
            style={styles.declarationRow}
            onPress={() => setDeclaration(!declaration)}
          >
            <Text style={styles.checkIcon}>{declaration ? '☑️' : '⬜'}</Text>
            <Text style={styles.declarationText}>
              I declare that the above information is correct and I agree to follow the club's rules and regulations.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Submit Application</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  formContainer: { padding: 20 },
  clubBanner: { backgroundColor: '#ede9fe', padding: 15, borderRadius: 12, marginBottom: 12 },
  clubBannerTitle: { fontSize: 16, fontWeight: 'bold', color: '#5b21b6' },
  clubBannerSub: { fontSize: 12, color: '#6d28d9', marginTop: 3 },
  privacyNote: { backgroundColor: '#fef3c7', padding: 12, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#fde68a' },
  privacyNoteText: { fontSize: 12, color: '#92400e', lineHeight: 18 },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 12 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 14, fontSize: 15, color: '#1e293b' },
  textArea: { height: 100 },
  declarationRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 20, marginBottom: 10 },
  checkIcon: { fontSize: 20, marginRight: 8 },
  declarationText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 19 },
  submitBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 15, marginBottom: 30 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});