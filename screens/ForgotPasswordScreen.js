import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TextInput, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, KeyboardAvoidingView, ScrollView 
} from 'react-native';
import * as Linking from 'expo-linking';
import { supabase } from '../lib/supabase';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleResetRequest() {
    if (!email.includes('@')) {
      return Alert.alert('Invalid Email', 'Please enter a valid email address.');
    }

    setLoading(true);
    try {
      const redirectUrl = Linking.createURL('reset-password');
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: redirectUrl }
      );

      if (error) throw error;

      Alert.alert(
        'Email Sent 📧',
        'পাসওয়ার্ড রিসেট করার জন্য একটি লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইমেইলটি খুলে লিংকে ক্লিক করুন।',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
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
        <Text style={styles.headerTitle}>Forgot Password</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.icon}>🔐</Text>
          <Text style={styles.title}>Reset Your Password</Text>
          <Text style={styles.subtitle}>
            আপনার অফিসিয়াল ইমেইল দিন। আমরা একটি রিসেট লিংক পাঠাবো।
          </Text>

          <TextInput
            style={styles.input}
            placeholder="yourname@university.edu.bd"
            placeholderTextColor="#94a3b8"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <TouchableOpacity style={styles.sendBtn} onPress={handleResetRequest} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.sendBtnText}>Send Reset Link</Text>}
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
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  content: { padding: 25, alignItems: 'center' },
  icon: { fontSize: 50, marginBottom: 15 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#1e293b', marginBottom: 10 },
  subtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 20, marginBottom: 25 },
  input: { 
    width: '100%', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', 
    borderRadius: 10, padding: 15, fontSize: 15, color: '#1e293b', marginBottom: 20 
  },
  sendBtn: { width: '100%', backgroundColor: '#8b5cf6', padding: 15, borderRadius: 10, alignItems: 'center' },
  sendBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});