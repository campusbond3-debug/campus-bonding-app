import React, { useState } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform, ScrollView } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '../lib/supabase';

export default function UploadResourceScreen({ navigation }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  
  const [category, setCategory] = useState('note'); 
  const [faculty, setFaculty] = useState(''); // এখন ইউজার নিজে লিখবে

  async function pickDocument() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*', 
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      setFile(result.assets[0]);
      
      if (title.trim() === '') {
        const fileNameWithoutExt = result.assets[0].name.split('.').slice(0, -1).join('.');
        setTitle(fileNameWithoutExt);
      }
    } catch (err) {
      Alert.alert('Error picking document', err.message);
    }
  }

  async function handleUpload() {
    if (!file) return Alert.alert("Error", "Please select a file first.");
    if (title.trim() === '') return Alert.alert("Error", "Please enter a title.");
    if (faculty.trim() === '') return Alert.alert("Error", "Please enter your faculty/department.");

    setUploading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("User not found");

      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;

      const response = await fetch(file.uri);
      const blob = await response.blob();

      const { error: uploadError } = await supabase.storage
        .from('resources-bucket')
        .upload(fileName, blob, { contentType: file.mimeType });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('resources-bucket')
        .getPublicUrl(fileName);

      const { error: dbError } = await supabase.from('resources').insert([{
        uploader_id: user.id,
        title: title.trim(),
        description: description.trim(),
        file_url: publicUrl,
        file_name: file.name,
        file_type: fileExt.toLowerCase(),
        category: category, 
        faculty: faculty.trim() // ইউজারের লেখা ফ্যাকাল্টি সেভ হবে
      }]);

      if (dbError) throw dbError;

      Alert.alert("Success", "Resource uploaded successfully!");
      navigation.goBack();

    } catch (error) {
      Alert.alert("Upload Error", error.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upload Resource</Text>
        <View style={styles.headerRightSpace} />
      </View>

      <ScrollView style={styles.formContainer} showsVerticalScrollIndicator={false}>
        
        {/* Category Selection */}
        <Text style={styles.label}>Category *</Text>
        <View style={styles.row}>
          <TouchableOpacity 
            style={[styles.toggleBtn, category === 'note' && styles.toggleBtnActive]}
            onPress={() => setCategory('note')}
          >
            <Text style={[styles.toggleText, category === 'note' && styles.toggleTextActive]}>📝 Notes</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.toggleBtn, category === 'question' && styles.toggleBtnActive]}
            onPress={() => setCategory('question')}
          >
            <Text style={[styles.toggleText, category === 'question' && styles.toggleTextActive]}>❓ Questions</Text>
          </TouchableOpacity>
        </View>

        {/* Faculty Input */}
        <Text style={styles.label}>Faculty / Department *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. CSE, BBA, Law, Pharmacy..."
          value={faculty}
          onChangeText={setFaculty}
        />

        <Text style={styles.label}>Resource Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Data Structure Final Notes"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Description (Optional)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="Write a short description..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
        />

        <Text style={styles.label}>Attach File *</Text>
        <TouchableOpacity style={styles.filePickerBtn} onPress={pickDocument}>
          <Text style={styles.filePickerText}>
            {file ? `📄 ${file.name}` : "📁 Select a File (PDF, DOCX, etc.)"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.uploadBtn} 
          onPress={handleUpload}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.uploadBtnText}>Upload Resource</Text>
          )}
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
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  toggleBtn: { flex: 1, padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', alignItems: 'center', marginHorizontal: 5 },
  toggleBtnActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  toggleText: { fontSize: 16, fontWeight: 'bold', color: '#475569' },
  toggleTextActive: { color: '#ffffff' },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 15, fontSize: 15, color: '#1e293b' },
  textArea: { height: 100, textAlignVertical: 'top' },
  filePickerBtn: { backgroundColor: '#e2e8f0', padding: 15, borderRadius: 10, alignItems: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#94a3b8' },
  filePickerText: { color: '#475569', fontSize: 15, fontWeight: '500' },
  uploadBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30, marginBottom: 30 },
  uploadBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
});