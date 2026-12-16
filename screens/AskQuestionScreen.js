import React, { useState } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform, ScrollView } from 'react-native';
import { supabase } from '../lib/supabase';

export default function AskQuestionScreen({ navigation }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);

  async function handlePostQuestion() {
    if (title.trim() === '' || body.trim() === '') {
      return Alert.alert("Error", "Please fill in both title and description.");
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase.from('questions').insert([{
        user_id: user.id,
        title: title.trim(),
        body: body.trim()
      }]);

      if (error) throw error;
      
      Alert.alert("Success", "Question posted successfully!");
      navigation.goBack();
    } catch (error) {
      Alert.alert("Error", error.message);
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
        <Text style={styles.headerTitle}>Ask a Question</Text>
        <View style={styles.headerRightSpace} />
      </View>

      <ScrollView style={styles.formContainer}>
        <Text style={styles.label}>Question Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. How to prepare for Data Structure finals?"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Details *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="Explain your question in detail..."
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={6}
        />

        <TouchableOpacity style={styles.postBtn} onPress={handlePostQuestion} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.postBtnText}>Post Question</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingTop: Platform.OS === 'android' ? 40 : 15 },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  headerRightSpace: { width: 50 },
  formContainer: { padding: 20 },
  label: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 15, fontSize: 15, color: '#1e293b' },
  textArea: { height: 150, textAlignVertical: 'top' },
  postBtn: { backgroundColor: '#b29fdf', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30 },
  postBtnText: { color: '#b49797', fontSize: 16, fontWeight: 'bold' },
});