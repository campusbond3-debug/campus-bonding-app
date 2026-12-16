import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, KeyboardAvoidingView 
} from 'react-native';
import { supabase } from '../lib/supabase';

const CATEGORIES = [
  { key: 'ragging', label: '🚫 Ragging / Bullying' },
  { key: 'harassment', label: '😠 Harassment' },
  { key: 'fake_account', label: '🎭 Fake Account' },
  { key: 'abusive_content', label: '🤬 Abusive Content' },
  { key: 'other', label: '📌 Other' },
];

export default function ReportUserScreen({ route, navigation }) {
  const { reportedUserId, reportedUserName } = route.params;
  const [category, setCategory] = useState('ragging');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  async function submitReport() {
    if (description.trim().length < 10) {
      return Alert.alert(
        'Details Required',
        'অনুগ্রহ করে কমপক্ষে ১০ অক্ষরে ঘটনাটি বিস্তারিত লিখুন।'
      );
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('You must be logged in to report.');

      if (user.id === reportedUserId) {
        throw new Error('You cannot report yourself.');
      }

      const { error } = await supabase.from('reports').insert([{
        reporter_id: user.id,
        reported_user_id: reportedUserId,
        category,
        description: description.trim(),
      }]);

      if (error) throw error;

      Alert.alert(
        'Report Submitted ✅',
        'আপনার রিপোর্টটি গৃহীত হয়েছে। আমাদের মডারেশন টিম শীঘ্রই এটি পর্যালোচনা করবে।',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      Alert.alert('Report Error', error.message);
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
        <Text style={styles.headerTitle}>Report User</Text>
        <View style={{ width: 50 }} />
      </View>

      {/* কিবোর্ড ওপেন হলে কনটেন্ট উপরে উঠবে */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          style={styles.form}
          contentContainerStyle={{ paddingBottom: 140 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>🛡️ Safety First</Text>
            <Text style={styles.warningText}>
              র‍্যাগিং ও হয়রানি একটি আইনত দণ্ডনীয় অপরাধ। রিপোর্ট গোপন রাখা হবে এবং পদক্ষেপ নেওয়া হবে।
            </Text>
          </View>

          <Text style={styles.label}>Reporting User</Text>
          <View style={styles.targetBox}>
            <Text style={styles.targetName}>{reportedUserName}</Text>
          </View>

          <Text style={styles.label}>Reason / Category *</Text>
          <View style={styles.categoryGrid}>
            {CATEGORIES.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.categoryBtn, category === item.key && styles.categoryBtnActive]}
                onPress={() => setCategory(item.key)}
              >
                <Text
                  style={[
                    styles.categoryText,
                    category === item.key && styles.categoryTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Describe what happened *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="কী ঘটেছে বিস্তারিত লিখুন (তারিখ, সময়, মেসেজ ইত্যাদি)..."
            placeholderTextColor="#94a3b8"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />

          <TouchableOpacity style={styles.submitBtn} onPress={submitReport} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Submit Report</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  form: { flex: 1, padding: 20 },
  warningBox: {
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    padding: 15,
    borderWidth: 1,
    borderColor: '#fecaca',
    marginBottom: 20,
  },
  warningTitle: { fontSize: 16, fontWeight: 'bold', color: '#b91c1c', marginBottom: 5 },
  warningText: { fontSize: 13, color: '#7f1d1d', lineHeight: 20 },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 12 },
  targetBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 15,
  },
  targetName: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  categoryBtn: {
    width: '48%',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
    alignItems: 'center',
    marginBottom: 10,
  },
  categoryBtnActive: { backgroundColor: '#ef4444', borderColor: '#ef4444' },
  categoryText: { fontSize: 13, fontWeight: 'bold', color: '#475569' },
  categoryTextActive: { color: '#ffffff' },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 15,
    fontSize: 15,
    color: '#1e293b',
  },
  textArea: { height: 130, textAlignVertical: 'top' },
  submitBtn: {
    backgroundColor: '#ef4444',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 25,
    marginBottom: 40,
  },
  submitBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
});